# Security headers

`vercel.json` ships the CSP as an enforced `Content-Security-Policy` header.
The Vite preview server reads the same header value from `vercel.json` and
applies it to every preview response, so local e2e runs and production cannot
drift. `e2e/csp.spec.ts` fails the build on any `securitypolicyviolation`.

A `Content-Security-Policy-Report-Only` twin ships alongside the enforced
policy. It is identical except for a stricter `style-src 'self'`, which lets us
measure remaining inline-style usage without blocking the UI while the policy is
still being tightened.

## Directives

- `default-src 'self'` — fallback for any fetch or resource directive not
  listed below. Nothing loads cross-origin by default.
- `script-src 'self'` — only same-origin scripts. The `public/theme-boot.js`
  bootstrap script and the Vite module bundle are same-origin. The Freighter
  wallet extension uses its extension API and messaging bridge, so it does not
  require an external script origin here. No `'unsafe-eval'` is allowed.
- `style-src 'self' 'unsafe-inline'` — same-origin stylesheets plus inline
  styles. The app uses inline `style` attributes in several components and
  `public/theme-boot.js` sets `colorScheme` before first paint. The Report-Only
  twin uses `style-src 'self'` to surface the remaining inline styles for a
  future tightening.
- `img-src 'self' data: blob:` — same-origin images, inline data-URL icons, and
  the `blob:` URLs created by the lazy PDF/analytics export path (`jspdf` /
  `html2canvas`) and object-URL downloads.
- `connect-src 'self' https://horizon-testnet.stellar.org https://horizon.stellar.org https://disciplr-api.vercel.app`
  — same-origin requests, Horizon testnet and public balance lookups, and the
  production API origin. The preview server also appends the origin from
  `VITE_API` (and `VITE_ERROR_ENDPOINT` when set) so local API stubs and error
  reporting work under the same policy.
- `worker-src 'self'` — same-origin workers only; no `blob:` or `data:`
  workers are allowed.
- `form-action 'self'` — forms may only submit to the same origin.
- `frame-ancestors 'none'` — the app cannot be embedded in a frame or iframe
  (clickjacking protection).
- `base-uri 'self'` — prevents injected `<base>` tags from changing relative
  URL resolution.

## Adding a new API origin to `connect-src`

1. Add the origin (scheme + host, no path) to the `connect-src` directive in
   `vercel.json`. Keep the existing origins and `'self'`.
2. If the origin should only apply to local previews, set it in `VITE_API`
   instead. The preview middleware appends `new URL(VITE_API).origin`
   automatically.
3. Run `pnpm run build` and `pnpm run test:e2e -- e2e/csp.spec.ts` on a preview
   and confirm no `securitypolicyviolation` events are reported.
4. Update this document if the directive list or rationale changes.

## Error reporting (`report-to`)

When `VITE_ERROR_ENDPOINT` is configured, the preview middleware adds the
endpoint origin to `connect-src`, appends `report-uri <endpoint>` and
`report-to csp-endpoint` to both CSP headers, and sets
`Reporting-Endpoints: csp-endpoint="<endpoint>"`. This mirrors the existing
opt-in error reporting sink. A production deployment must configure the same
reporting endpoint on its host if CSP reporting is required there.

## Verification

- `scripts/__tests__/csp.test.ts` parses `vercel.json` and checks the enforced
  header, the Report-Only twin, and the runtime origin/reporting builder.
- `e2e/csp.spec.ts` loads every route in `ROUTE_TITLES` under the preview
  server, exercises the PDF export, Freighter connect stub, theme boot, and
  Horizon fetch, and asserts no violations fire.
