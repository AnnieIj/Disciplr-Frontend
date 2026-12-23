# API Contract — Endpoints Called by the Frontend

This document lists every HTTP request made by
[`src/services/api.ts`](../src/services/api.ts). It is the written form of the
contract between this frontend and
[Disciplr-backend](https://github.com/Disciplr-Org/Disciplr-backend).

The executable reference is the e2e fake in
[`e2e/fixtures/fakeApi.ts`](../e2e/fixtures/fakeApi.ts). Its responses show the
minimum shapes the frontend accepts.

## Base URL and envelope

- `VITE_API` is the base URL, including `/api`. Trailing slashes are removed.
- When `VITE_API` is unset, every `api*` function throws
  `ApiError("API not configured", 0)`. The app then uses the offline fixtures in
  [`src/services/vaultService.ts`](../src/services/vaultService.ts).
- Requests send `content-type: application/json`. No auth header is sent.
- Success responses use the envelope `{ "data": <payload> }`. `request()` returns
  `body.data`.
- Error responses may use `{ "error": "message", "details": ["..."] }`.
  Non-2xx responses throw `ApiError` with `status = HTTP status`,
  `serverError = body.error`, `details = body.details`, and `attempts`.
- A GET response that is not valid JSON is treated as `{}`.

## Retry and timeout policy

Constants are exported from `src/services/api.ts` and used by `fetchWithPolicy`:

| Constant | Value | Meaning |
| --- | --- | --- |
| `DEFAULT_REQUEST_TIMEOUT_MS` | `10000` ms | Per-attempt timeout. |
| `DEFAULT_MAX_RETRIES` | `2` | Extra attempts for **GET only**. |
| `DEFAULT_BASE_BACKOFF_MS` | `300` ms | Exponential backoff base. |
| `RETRYABLE_STATUSES` | `502`, `503`, `504` | Retried only for GET. |

- A GET request makes at most `DEFAULT_MAX_RETRIES + 1 = 3` attempts.
- Non-GET requests (all `POST` calls) have `maxRetries = 0` and are never
  retried.
- Retryable statuses (`502`, `503`, `504`) retry only for GET. Other non-2xx
  statuses are returned to the caller and become `ApiError` immediately.
- Backoff is `computeBackoffMs(retryIndex, baseMs)`: full-half jitter in
  `[0.5 * base * 2^retryIndex, base * 2^retryIndex]`.
- A timeout throws `ApiError("Request timed out after <ms>ms.", 0)` on the
  first timeout; timeouts are not retried.
- Network failures retry for GET, then throw
  `ApiError("Could not reach the Disciplr API.", 0)`.
- Caller abort signals reject with the abort error and are not retried.
- A caller can pass `timeoutMs` per request, but the current `api*` functions
  do not pass one, so all use the 10 s default.

## Endpoint table

Every exported `api*` function in `src/services/api.ts` has one row. Each row
cites the parser that validates its response.

| Function | Method and path | Request body / query | Response parsing and required fields | UI surface |
| --- | --- | --- | --- | --- |
| `apiListVaults(filter?, signal?)` | `GET /vaults` | Optional query from `buildVaultQuery(filter)`: `creator=<encoded>`, and repeated `status=<encoded>` (sorted, blank values omitted). `filter = { creator?: string; status?: string \| string[] }`. | Response must be an array, else `ApiError` (502). Each item goes through `parseApiVault`; invalid items are logged and **dropped**. Returns `Vault[]` via `toVault`. | `vaultService.listVaults`: Vaults page, Dashboard/`useDashboardData`, command palette (`useCommandPalette`), NotificationSettings, notification sync (`useNotificationSync`), Analytics (`useAnalyticsData`), and `findRecentVaultByCreator` in the create flow. |
| `apiListTransactions()` | `GET /transactions` | None. | Returned as raw `ApiActivity[]`; **`parseApiActivity` is not called** (known gap). Callers read `id`, `type`, `vaultId`, `amount`, `createdAt`. | `vaultService.listTransactionsForVaults`: Dashboard recent transactions (`useDashboardData`). |
| `apiGetVault(id)` | `GET /vaults/:id` | `id` is URI-encoded in the path. | Item goes through `parseApiVault`; an invalid item throws `ApiError` (502). Returns `Vault` via `toVault`. HTTP 404 returns `undefined`. | VaultDetail (`useVaultDetail`), VaultTransactions (`getVault`), and `submitVaultAction` (fresh read before validate/cancel). |
| `apiCreateVault(input)` | `POST /vaults` | Body: `name`, `creator`, `verifier`, `amount` (number), `endDate` (ISO from `input.deadline`), `successDestination`, `failureDestination`, `milestones: [{ title, amount, dueDate }]`. Each milestone gets `amount = input.amount / max(1, milestones.length)` rounded to 7 decimals, and evenly spaced `dueDate` values between now and `endDate`. | Response is cast to `ApiVault` and mapped by `toVault`; **`parseApiVault` is not invoked on the POST response** (known gap). `verifyCreateIntegrity` checks creator, verifier, amount, success and failure destinations against the input. Fields must match the `parseApiVault` shape (see below). | CreateVault page via `vaultService.createVault`. |
| `apiValidateNextMilestone(vault, actor)` | `POST /vaults/:id/milestones/:milestoneId/validate` | Uses the first milestone with `status === "pending"` from the passed `vault`. Throws `Error("No pending milestone to validate.")` if none exists. Body: `{ "verifier": actor }`. | Response `data` is ignored (returns `void`). No parser. | VaultDetail validate action via `vaultService.submitVaultAction` (`validate_milestone`). |
| `apiFailVault(vault, actor)` | `POST /vaults/:id/fail` | Body: `{ "verifier": actor }`. | Response `data` is ignored (returns `void`). No parser. | VaultDetail cancel action via `vaultService.submitVaultAction` (`cancel_vault`). |
| `apiListPendingValidations()` | `GET /vaults` | None. | Response must be an array. Each item goes through `parseApiVault`; invalid items are logged and dropped. Valid items go to `mapApiVaultsToValidationTasks` (`src/services/validationAdapter.ts`) and return `ValidationTask[]`. | VerifierDashboard, PendingValidations, ValidationDetail via the verifier store (`listPendingValidations`). |
| `apiSubmitValidation(input)` | `POST /vaults/:vaultId/milestones/:milestoneId/validate` for `decision = "approve"`; `POST /vaults/:vaultId/fail` for `decision = "reject"` | Throws `ApiError("Validation is missing API identifiers.", 0)` when `vaultId` or `milestoneId` is empty. Body: `verifier` (`input.verifier ?? ""`), `notes` when non-empty, and `reason` for reject (`input.notes ?? ""`, always sent for reject). | Response `data` is ignored (returns `void`). No parser. | Verifier approval/rejection flow via the verifier store (`submitValidation`). |
| `apiListActivity(options = {})` | `GET /transactions` (with `?vaultId=<encoded>` when `options.vaultId` is set) **and** `GET /vaults` in parallel | Optional query: `vaultId`. | Both responses must be arrays, else `ApiError` (502). Activities use `parseApiActivity`, vaults use `parseApiVault`; invalid items are logged and dropped. Returns `VaultActivityRecord[]`. Unknown `type` maps to `"unknown"`; unknown `status` maps to `"pending"`. `fee` and `block` are set to `0`; `from`/`to` come from the matching vault (or `""`). | Transactions page (`listAllActivity`), Analytics (`useAnalyticsData`), notification sync (`useNotificationSync`). |
| `apiStats(creator?)` | `GET /stats` | Optional query via `buildVaultQuery({ creator })`: `?creator=<encoded>`. | Response goes through `parseApiStats`; an invalid response throws `ApiError` (502). | Dashboard stats via `vaultService.getStats` (`useDashboardData`). |

`apiListVaults` and `apiListActivity` accept an optional `AbortSignal` only on
`apiListVaults`; abort rejects with the abort error, not `ApiError`.

## Parsers — required and optional response fields

The parser functions are exported from `src/services/api.ts`. A missing or
wrong-typed required field fails the parse. "Finite numeric" means a finite
`number`, or a non-empty string that `Number()` converts to a finite number.
Parsed numeric amounts are normalized to `string`.

### `parseApiMilestone(raw)` → `ApiMilestone`

`raw` must be a non-null, non-array object.

| Field | Requirement |
| --- | --- |
| `id` | Required; non-empty string (trimmed length > 0). |
| `title` | Required; string (empty string allowed). |
| `amount` | Required; finite numeric value. Returned as `string`. |
| `dueDate` | Required; string (empty string allowed). |
| `status` | Required; string (empty string allowed; normalized in `toVault`: `completed` → `validated`, `failed` → `failed`, anything else → `pending`). |

### `parseApiActivity(raw)` → `ApiActivity`

`raw` must be a non-null, non-array object.

| Field | Requirement |
| --- | --- |
| `id` | Required; non-empty string. |
| `type` | Required; non-empty string. Valid values for normalization: `create`, `validate`, `release`, `redirect`; any other value maps to `"unknown"` with a once-per-type warning. |
| `vaultId` | Optional; if present must be a string. Defaults to `""`. |
| `amount` | Required; finite numeric value. Returned as `string`. |
| `status` | Required; string. Valid values for normalization: `confirmed`, `pending`, `failed`; any other value maps to `"pending"`. |
| `hash` | Required; string (empty string allowed). |
| `memo` | Optional; if present must be a string. Defaults to `""`. |
| `createdAt` | Required; string (empty string allowed). |

`fee` exists on the `ApiActivity` TypeScript interface, but `parseApiActivity`
does not validate or copy it (known gap). Only the raw `apiListTransactions`
response preserves `fee`.

### `parseApiVault(raw)` → `ApiVault`

`raw` must be a non-null, non-array object.

| Field | Requirement |
| --- | --- |
| `id` | Required; non-empty string. |
| `name` | Optional; if present must be a string. Omitted when absent; `toVault` falls back to `Vault <id>`. |
| `creator` | Required; non-empty string. |
| `amount` | Required; finite numeric value. Returned as `string`; `toVault` defaults an invalid amount to `0` with a warning. |
| `status` | Required; string in `active`, `pending_validation`, `completed`, `failed`, `cancelled`. |
| `startDate` | Optional; if present must be a string. Defaults to `""`. |
| `endDate` | Required; non-empty string. |
| `verifier` | Optional; if present must be a string. Defaults to `""`. |
| `successDestination` | Required; string (empty string allowed). |
| `failureDestination` | Required; string (empty string allowed). |
| `createdAt` | Required; non-empty string. |
| `updatedAt` | Optional; if present must be a string. Defaults to `""`. |
| `milestones` | Optional array (or `null`, treated as absent). Each item must pass `parseApiMilestone`; one invalid item fails the whole vault parse. Defaults to `[]`. |
| `activity` | Optional array (or `null`, treated as absent). Each item must pass `parseApiActivity`; one invalid item fails the whole vault parse. Omitted when absent. |

A vault-level parse failure drops the item in list endpoints, or throws
`ApiError("Invalid API response from <endpoint>", 502, issues)` in
`apiGetVault`.

### `parseApiStats(raw)` → `ApiStats`

`raw` must be a non-null, non-array object.

| Field | Requirement |
| --- | --- |
| `totalVaults` | Required; finite number. |
| `active` | Required; finite number. |
| `completed` | Required; finite number. |
| `failed` | Required; finite number. |
| `totalLocked` | Required; finite number. |
| `totalReleased` | Required; finite number. |
| `totalRedirected` | Required; finite number. |
| `successRate` | Required; finite number or `null`. |

## Example response: `GET /vaults`

`GET /vaults` returns the `data` envelope with an array of raw API vaults, as
served by `e2e/fixtures/fakeApi.ts`:

```json
{
  "data": [
    {
      "id": "seed-vault-1",
      "name": "Seed Active Vault",
      "creator": "GBVAQKGA5P4TIZSZJBS5AW3XNJOTYG6I3Y5CLIGCBBUZDHMVF7YE7XCQ",
      "verifier": "GBVAQKGA5P4TIZSZJBS5AW3XNJOTYG6I3Y5CLIGCBBUZDHMVF7YE7XCQ",
      "amount": "2000",
      "status": "active",
      "startDate": "2026-10-01T00:00:00.000Z",
      "endDate": "2026-12-31T00:00:00.000Z",
      "successDestination": "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ",
      "failureDestination": "GABAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEJXA",
      "createdAt": "2026-10-01T00:00:00.000Z",
      "updatedAt": "2026-10-01T00:00:00.000Z",
      "milestones": [
        {
          "id": "seed-m-1",
          "title": "Initial Alpha Milestone",
          "amount": "1000",
          "dueDate": "2026-11-15T00:00:00.000Z",
          "status": "pending"
        },
        {
          "id": "seed-m-2",
          "title": "Final Beta Milestone",
          "amount": "1000",
          "dueDate": "2026-12-31T00:00:00.000Z",
          "status": "pending"
        }
      ],
      "activity": [
        {
          "id": "seed-act-1",
          "type": "create",
          "vaultId": "seed-vault-1",
          "amount": "2000",
          "status": "confirmed",
          "hash": "0xseedcreate00000000000000000000000000000001",
          "memo": "Seed vault created",
          "createdAt": "2026-10-01T00:00:00.000Z"
        }
      ]
    }
  ]
}
```

## Backend routes used

The frontend calls these backend routes:

- `GET /vaults` (list and verifier pending queue)
- `POST /vaults` (create)
- `GET /vaults/:id`
- `POST /vaults/:id/milestones/:milestoneId/validate`
- `POST /vaults/:id/fail`
- `GET /transactions` (optional `?vaultId=`)
- `GET /stats` (optional `?creator=`)

## Known gaps

These are current limitations, not planned features:

- `apiListTransactions` returns the raw response without `parseApiActivity`.
- `apiCreateVault` does not call `parseApiVault` on the create response; it
  maps the response with `toVault` and relies on `verifyCreateIntegrity`.
- `parseApiActivity` does not copy `fee`, so parsed activity loses it.
- Extending a deadline is not supported by the API; the demo path throws.
- The fake API in `e2e/fixtures/fakeApi.ts` does not filter by query parameters
  on `GET /vaults`, `GET /transactions` or `GET /stats`; it returns all records.
- `GET /health` is called by `src/services/connectivity.ts`, not by
  `src/services/api.ts`.
- `GET /account/preferences` (used by the currency context) is not part of
  `src/services/api.ts`.
- No request sends an auth header or wallet signature.

## How to update this document

1. Add or change an `api*` function in `src/services/api.ts`.
2. Update its row in the endpoint table and the parser section it uses.
3. Add or update the matching route in `e2e/fixtures/fakeApi.ts` so the fake
   stays the executable reference. Cross-check fields against the parser code,
   not against a backend guess.
4. Update the UI surface column if callers in `src/services/vaultService.ts` or
   a page changed.
5. Run `pnpm run lint` and
   `pnpm test -- src/services/__tests__/api.validation.test.ts`.
