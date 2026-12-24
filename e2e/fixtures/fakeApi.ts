import type { Page, Route, Request } from '@playwright/test';

export interface ApiMilestone {
  id: string;
  title: string;
  amount: string;
  dueDate: string;
  status: 'pending' | 'completed' | 'failed';
}

export interface ApiActivity {
  id: string;
  type: 'create' | 'validate' | 'release' | 'redirect';
  vaultId: string;
  amount: string;
  status: 'confirmed' | 'pending' | 'failed';
  hash: string;
  memo: string;
  createdAt: string;
}

export interface ApiVault {
  id: string;
  name?: string;
  creator: string;
  amount: string;
  status: 'active' | 'pending_validation' | 'completed' | 'failed' | 'cancelled';
  startDate: string;
  endDate: string;
  verifier: string;
  successDestination: string;
  failureDestination: string;
  createdAt: string;
  updatedAt: string;
  milestones: ApiMilestone[];
  activity?: ApiActivity[];
  cancelledAt?: string;
}

export const DEMO_ADDRESS = 'GBVAQKGA5P4TIZSZJBS5AW3XNJOTYG6I3Y5CLIGCBBUZDHMVF7YE7XCQ';
// Valid checksummed SEP-23 Stellar public keys:
export const SUCCESS_DESTINATION = 'GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ';
export const FAILURE_DESTINATION = 'GABAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEJXA';
export const VERIFIER_ADDRESS = 'GABQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQGAYDAMBQHGPC';

export function createDefaultSeedVault(): ApiVault {
  return {
    id: 'seed-vault-1',
    name: 'Seed Active Vault',
    creator: DEMO_ADDRESS,
    verifier: DEMO_ADDRESS,
    amount: '2000',
    status: 'active',
    startDate: '2026-10-01T00:00:00.000Z',
    endDate: '2026-12-31T00:00:00.000Z',
    successDestination: SUCCESS_DESTINATION,
    failureDestination: FAILURE_DESTINATION,
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
    milestones: [
      {
        id: 'seed-m-1',
        title: 'Initial Alpha Milestone',
        amount: '1000',
        dueDate: '2026-11-15T00:00:00.000Z',
        status: 'pending',
      },
      {
        id: 'seed-m-2',
        title: 'Final Beta Milestone',
        amount: '1000',
        dueDate: '2026-12-31T00:00:00.000Z',
        status: 'pending',
      },
    ],
    activity: [
      {
        id: 'seed-act-1',
        type: 'create',
        vaultId: 'seed-vault-1',
        amount: '2000',
        status: 'confirmed',
        hash: '0xseedcreate00000000000000000000000000000001',
        memo: 'Seed vault created',
        createdAt: '2026-10-01T00:00:00.000Z',
      },
    ],
  };
}

export interface FailNextOptions {
  /** Optional path substring or RegExp (matched against the path without `/api`). */
  path?: string | RegExp;
  /** Number of matching requests to fail. Defaults to 1. */
  count?: number;
}

interface QueuedFailure {
  status: number;
  path?: string | RegExp;
}

export interface ApiNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  category: string;
  isUrgent: boolean;
  isRead: boolean;
  timestamp: string;
  activityId?: string;
}

export class FakeApi {
  private vaults: Map<string, ApiVault> = new Map();
  private transactions: ApiActivity[] = [];
  private notifications: ApiNotification[] = [];
  private approvals: Map<string, string[]> = new Map();
  private nextVaultIndex = 1;
  private failureQueue: QueuedFailure[] = [];
  private responseDelayMs = 0;
  /** True while a POST /verifications/bulk request is being processed. */
  private bulkInFlight = false;
  /** Number of bulk verification requests served (for e2e assertions). */
  private bulkCallCount = 0;
  /** Idempotency key → previously returned vault id (for replay). */
  private idempotencyCache: Map<string, string> = new Map();

  constructor(initialVaults: ApiVault[] = [createDefaultSeedVault()]) {
    this.reset(initialVaults);
  }

  public reset(initialVaults: ApiVault[] = [createDefaultSeedVault()]) {
    this.vaults.clear();
    this.transactions = [];
    this.notifications = [
      {
        id: 'srv-ntf-1',
        type: 'vault_created_successfully',
        title: 'Server Vault Created',
        message: 'Seed Active Vault was created on server.',
        category: 'vault',
        isUrgent: false,
        isRead: false,
        timestamp: '2026-10-02T10:00:00.000Z',
        activityId: 'seed-act-1',
      },
      {
        id: 'srv-ntf-2',
        type: 'system_announcement',
        title: 'Welcome to Disciplr',
        message: 'Your server notification inbox is active.',
        category: 'system',
        isUrgent: false,
        isRead: false,
        timestamp: '2026-10-01T08:00:00.000Z',
      },
    ];
    this.approvals.clear();
    this.idempotencyCache.clear();
    this.nextVaultIndex = 1;
    this.failureQueue = [];
    this.responseDelayMs = 0;
    this.bulkInFlight = false;
    this.bulkCallCount = 0;

    for (const v of initialVaults) {
      this.seedVault(v);
    }
  }

  /**
   * Queue one or more synthetic HTTP error responses for subsequent matching requests.
   */
  public failNext(status = 500, options: FailNextOptions = {}) {
    const count = options.count ?? 1;
    for (let i = 0; i < count; i++) {
      this.failureQueue.push({ status, path: options.path });
    }
  }

  /**
   * Set an artificial response delay (in ms) for all subsequent requests.
   * Pass 0 to disable.
   */
  public delay(ms: number) {
    this.responseDelayMs = Math.max(0, ms);
  }

  public seedVault(vault: ApiVault) {
    this.vaults.set(vault.id, JSON.parse(JSON.stringify(vault)));
    if (vault.activity) {
      for (const a of vault.activity) {
        if (!this.transactions.some((t) => t.id === a.id)) {
          this.transactions.push({ ...a });
        }
      }
    }
  }

  public getVault(id: string): ApiVault | undefined {
    const v = this.vaults.get(id);
    return v ? JSON.parse(JSON.stringify(v)) : undefined;
  }

  /** Number of POST /verifications/bulk requests served since reset. */
  public getBulkCallCount(): number {
    return this.bulkCallCount;
  }

  public async handleRoute(route: Route, request: Request) {
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = request.method();

    if (this.responseDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.responseDelayMs));
    }

    const failureIdx = this.failureQueue.findIndex((entry) => {
      if (!entry.path) return true;
      if (typeof entry.path === 'string') return path.includes(entry.path);
      return entry.path.test(path);
    });
    if (failureIdx !== -1) {
      const [failure] = this.failureQueue.splice(failureIdx, 1);
      return route.fulfill({
        status: failure.status,
        contentType: 'application/json',
        body: JSON.stringify({ error: `Simulated ${failure.status} error` }),
      });
    }

    // 0. GET /health (used by ConnectivityBanner / connectivity store)
    if (method === 'GET' && (path === '/health' || path === '/health/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ status: 'ok' }),
      });
    }

    // 1. GET /vaults
    if (method === 'GET' && (path === '/vaults' || path === '/vaults/')) {
      const allVaults = Array.from(this.vaults.values()).map((v) => ({
        ...v,
        activity: this.transactions.filter((t) => t.vaultId === v.id),
      }));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: allVaults }),
      });
    }

    // 2. POST /vaults
    if (method === 'POST' && (path === '/vaults' || path === '/vaults/')) {
      const body = request.postDataJSON();
      const idempotencyKey = request.headers()['idempotency-key'];

      // Replay: return the original vault for a repeated idempotency key.
      if (idempotencyKey) {
        const existingId = this.idempotencyCache.get(idempotencyKey);
        if (existingId) {
          const existing = this.vaults.get(existingId);
          if (existing) {
            return route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ data: existing }),
            });
          }
        }
      }

      const vaultId = `v-${Date.now()}-${this.nextVaultIndex++}`;
      const nowIso = new Date().toISOString();

      const milestones: ApiMilestone[] = (body.milestones || []).map((m: any, idx: number) => ({
        id: `m-${vaultId}-${idx + 1}`,
        title: m.title || `Milestone ${idx + 1}`,
        amount: String(m.amount ?? (Number(body.amount) / Math.max(1, body.milestones?.length || 1)).toFixed(7)),
        dueDate: m.dueDate || body.endDate || nowIso,
        status: 'pending',
      }));

      const createTx: ApiActivity = {
        id: `tx-create-${vaultId}`,
        type: 'create',
        vaultId,
        amount: String(body.amount),
        status: 'confirmed',
        hash: `0xcreated${vaultId.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
        memo: `Vault created: ${body.name || vaultId}`,
        createdAt: nowIso,
      };

      const newVault: ApiVault = {
        id: vaultId,
        name: body.name || `Vault ${vaultId}`,
        creator: body.creator || DEMO_ADDRESS,
        verifier: body.verifier || body.creator || DEMO_ADDRESS,
        amount: String(body.amount),
        status: 'active',
        startDate: nowIso,
        endDate: body.endDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        successDestination: body.successDestination || SUCCESS_DESTINATION,
        failureDestination: body.failureDestination || FAILURE_DESTINATION,
        createdAt: nowIso,
        updatedAt: nowIso,
        milestones,
        activity: [createTx],
      };

      this.vaults.set(vaultId, newVault);
      this.transactions.push(createTx);

      // Cache the idempotency key so a replay returns the same vault.
      if (idempotencyKey) {
        this.idempotencyCache.set(idempotencyKey, vaultId);
      }

      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ data: newVault }),
      });
    }

    // 2b. GET /vaults/:id/milestones/:mId/approval-status
    const approvalStatusMatch = path.match(/^\/vaults\/([^/]+)\/milestones\/([^/]+)\/approval-status$/);
    if (method === 'GET' && approvalStatusMatch) {
      const [, vaultIdRaw, milestoneIdRaw] = approvalStatusMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultIdRaw));
      if (!vault) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Vault not found' }) });
      }
      const milestone = vault.milestones.find((m) => m.id === decodeURIComponent(milestoneIdRaw));
      if (!milestone) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Milestone not found' }) });
      }
      const approvals = this.approvals.get(`${vault.id}:${milestone.id}`) ?? [];
      const threshold = (vault as ApiVault & { approvalThreshold?: number }).approvalThreshold ?? 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            milestone,
            approvalStatus: {
              approvedCount: approvals.length,
              approvalThreshold: threshold,
              isApproved: approvals.length >= threshold,
              approvals,
            },
          },
        }),
      });
    }

    // 2c. POST /vaults/:id/milestones/:mId/approve
    const approveMatch = path.match(/^\/vaults\/([^/]+)\/milestones\/([^/]+)\/approve$/);
    if (method === 'POST' && approveMatch) {
      const [, vaultIdRaw, milestoneIdRaw] = approveMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultIdRaw));
      if (!vault) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Vault not found' }) });
      }
      const milestone = vault.milestones.find((m) => m.id === decodeURIComponent(milestoneIdRaw));
      if (!milestone) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Milestone not found' }) });
      }
      const body = request.postDataJSON() as { verifier?: string };
      const verifier = body?.verifier || DEMO_ADDRESS;
      const key = `${vault.id}:${milestone.id}`;
      const approvals = this.approvals.get(key) ?? [];
      if (approvals.includes(verifier)) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Already approved by this verifier' }) });
      }
      approvals.push(verifier);
      this.approvals.set(key, approvals);
      const threshold = (vault as ApiVault & { approvalThreshold?: number }).approvalThreshold ?? 1;
      const isApproved = approvals.length >= threshold;
      if (isApproved) {
        milestone.status = 'completed';
        const nowIso = new Date().toISOString();
        vault.updatedAt = nowIso;
        const validateTx: ApiActivity = {
          id: `tx-approve-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          type: 'validate',
          vaultId: vault.id,
          amount: milestone.amount,
          status: 'confirmed',
          hash: `0xapprove${milestone.id.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
          memo: `Validated milestone: ${milestone.title}`,
          createdAt: nowIso,
        };
        this.transactions.push(validateTx);
        vault.activity = vault.activity ? [...vault.activity, validateTx] : [validateTx];
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            milestone,
            approvalStatus: {
              approvedCount: approvals.length,
              approvalThreshold: threshold,
              isApproved,
              approvals,
            },
          },
        }),
      });
    }

    // 3. POST /vaults/:id/milestones/:mId/validate
    const validateMatch = path.match(/^\/vaults\/([^/]+)\/milestones\/([^/]+)\/validate$/);
    if (method === 'POST' && validateMatch) {
      const [, vaultId, milestoneId] = validateMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultId));
      if (!vault) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Vault not found' }),
        });
      }

      const milestone = vault.milestones.find((m) => m.id === decodeURIComponent(milestoneId));
      if (!milestone) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Milestone not found' }),
        });
      }

      milestone.status = 'completed';
      const nowIso = new Date().toISOString();
      vault.updatedAt = nowIso;

      const validateTx: ApiActivity = {
        id: `tx-val-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'validate',
        vaultId: vault.id,
        amount: milestone.amount,
        status: 'confirmed',
        hash: `0xval${milestone.id.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
        memo: `Validated milestone: ${milestone.title}`,
        createdAt: nowIso,
      };
      this.transactions.push(validateTx);
      vault.activity = vault.activity ? [...vault.activity, validateTx] : [validateTx];

      // Check if all milestones are completed
      const allCompleted = vault.milestones.every((m) => m.status === 'completed');
      if (allCompleted) {
        vault.status = 'completed';
        const releaseTx: ApiActivity = {
          id: `tx-rel-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          type: 'release',
          vaultId: vault.id,
          amount: vault.amount,
          status: 'confirmed',
          hash: `0xrel${vault.id.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
          memo: `Funds released for vault: ${vault.name}`,
          createdAt: nowIso,
        };
        this.transactions.push(releaseTx);
        vault.activity.push(releaseTx);
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: vault }),
      });
    }

    // 4. POST /vaults/:id/fail
    const failMatch = path.match(/^\/vaults\/([^/]+)\/fail$/);
    if (method === 'POST' && failMatch) {
      const [, vaultId] = failMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultId));
      if (!vault) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Vault not found' }),
        });
      }

      const nowIso = new Date().toISOString();
      vault.status = 'failed';
      vault.updatedAt = nowIso;

      const redirectTx: ApiActivity = {
        id: `tx-redir-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'redirect',
        vaultId: vault.id,
        amount: vault.amount,
        status: 'confirmed',
        hash: `0xredir${vault.id.replace(/[^a-zA-Z0-9]/g, '')}0000000000000000`,
        memo: `Funds redirected for vault: ${vault.name}`,
        createdAt: nowIso,
      };
      this.transactions.push(redirectTx);
      vault.activity = vault.activity ? [...vault.activity, redirectTx] : [redirectTx];

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: vault }),
      });
    }

    // 4b. POST /vaults/:id/cancel (creator cancellation - funds return to the creator)
    const cancelMatch = path.match(/^\/vaults\/([^/]+)\/cancel$/);
    if (method === 'POST' && cancelMatch) {
      const [, vaultId] = cancelMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultId));
      if (!vault) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Vault not found' }),
        });
      }
      if (vault.status === 'cancelled') {
        return route.fulfill({
          status: 409,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'already_cancelled' }),
        });
      }

      const nowIso = new Date().toISOString();
      vault.status = 'cancelled';
      vault.cancelledAt = nowIso;
      vault.updatedAt = nowIso;

      const refundTx: ApiActivity = {
        id: `tx-cancel-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'redirect',
        vaultId: vault.id,
        amount: vault.amount,
        status: 'confirmed',
        hash: `0xcancel${vault.id.replace(/[^a-zA-Z0-9]/g, '')}0000000000000`,
        memo: `Funds returned to creator for vault: ${vault.name}`,
        createdAt: nowIso,
      };
      this.transactions.push(refundTx);
      vault.activity = vault.activity ? [...vault.activity, refundTx] : [refundTx];

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: vault }),
      });
    }

    // 5. GET /vaults/:id
    const singleVaultMatch = path.match(/^\/vaults\/([^/]+)$/);    if (method === 'GET' && singleVaultMatch) {
      const [, vaultId] = singleVaultMatch;
      const vault = this.vaults.get(decodeURIComponent(vaultId));
      if (!vault) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Vault not found' }),
        });
      }

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            ...vault,
            activity: this.transactions.filter((t) => t.vaultId === vault.id),
          },
        }),
      });
    }

    // 6. GET /transactions
    if (method === 'GET' && (path === '/transactions' || path === '/transactions/')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: this.transactions }),
      });
    }

    // 7. GET /stats
    if (method === 'GET' && (path === '/stats' || path === '/stats/')) {
      const vaultsList = Array.from(this.vaults.values());
      const active = vaultsList.filter((v) => v.status === 'active' || v.status === 'pending_validation').length;
      const completed = vaultsList.filter((v) => v.status === 'completed').length;
      const failed = vaultsList.filter((v) => v.status === 'failed' || v.status === 'cancelled').length;
      const totalLocked = vaultsList.reduce((sum, v) => sum + Number(v.amount), 0);

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            totalVaults: vaultsList.length,
            active,
            completed,
            failed,
            totalLocked,
            totalReleased: completed * 1000,
            totalRedirected: failed * 1000,
            successRate: vaultsList.length > 0 ? Math.round((completed / vaultsList.length) * 100) : null,
          },
        }),
      });
    }

    // 8. GET /account/preferences (used by CurrencyContext)
    if (path.includes('/account/preferences')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { displayCurrency: 'USD' } }),
      });
    }

    // 9. GET /notifications
    if (method === 'GET' && (path === '/notifications' || path === '/notifications/')) {
      const status = url.searchParams.get('status') ?? 'all';
      const cursor = url.searchParams.get('cursor');
      const limit = Number(url.searchParams.get('limit') ?? '50') || 50;

      let filtered = [...this.notifications];
      if (status === 'unread') filtered = filtered.filter((n) => !n.isRead);
      if (status === 'read') filtered = filtered.filter((n) => n.isRead);

      const startIdx = cursor ? Math.max(0, filtered.findIndex((n) => n.id === cursor) + 1) : 0;
      const items = filtered.slice(startIdx, startIdx + limit);
      const hasMore = startIdx + limit < filtered.length;
      const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { items, nextCursor } }),
      });
    }

    // 10. POST /notifications/read-all
    if (method === 'POST' && path === '/notifications/read-all') {
      this.notifications = this.notifications.map((n) => ({ ...n, isRead: true }));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { updated: this.notifications.length } }),
      });
    }

    // 11. PATCH /notifications/:id/read
    const readMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
    if (method === 'PATCH' && readMatch) {
      const id = decodeURIComponent(readMatch[1]);
      const target = this.notifications.find((n) => n.id === id);
      if (!target) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Notification not found' }),
        });
      }
      target.isRead = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: target }),
      });
    }

    // 12. API Keys: GET /api/api-keys, POST /api/api-keys, POST /api/api-keys/:id/rotate, POST /api/api-keys/:id/revoke
    if (method === 'GET' && path === '/api-keys') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiKeys: [
            {
              id: 'key-1',
              label: 'Analytics Reader',
              scopes: ['analytics:read'],
              createdAt: '2026-01-10T10:00:00.000Z',
              lastUsedAt: '2026-01-12T12:00:00.000Z',
              status: 'active',
            },
          ],
        }),
      });
    }

    if (method === 'POST' && path === '/api-keys') {
      const body = request.postDataJSON() as { label?: string; scopes?: string[] } | null;
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          apiKey: {
            id: 'key-2',
            label: body?.label ?? 'New Key',
            scopes: body?.scopes ?? ['analytics:read'],
            createdAt: new Date().toISOString(),
            lastUsedAt: null,
            status: 'active',
          },
          secret: 'dsk_live_fake_created_secret_12345',
        }),
      });
    }

    const rotateKeyMatch = path.match(/^\/api-keys\/([^/]+)\/rotate$/);
    if (method === 'POST' && rotateKeyMatch) {
      const id = decodeURIComponent(rotateKeyMatch[1]);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiKey: {
            id,
            label: 'Analytics Reader',
            scopes: ['analytics:read'],
            createdAt: '2026-01-10T10:00:00.000Z',
            lastUsedAt: new Date().toISOString(),
            status: 'active',
          },
          secret: 'dsk_live_fake_rotated_secret_67890',
        }),
      });
    }

    const revokeKeyMatch = path.match(/^\/api-keys\/([^/]+)\/revoke$/);
    if (method === 'POST' && revokeKeyMatch) {
      const id = decodeURIComponent(revokeKeyMatch[1]);
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          apiKey: {
            id,
            label: 'Analytics Reader',
            scopes: ['analytics:read'],
            createdAt: '2026-01-10T10:00:00.000Z',
            lastUsedAt: '2026-01-12T12:00:00.000Z',
            status: 'revoked',
          },
        }),
      });
    }

    // 12. POST /verifications/bulk (bulk approve/reject of milestones)
    if (method === 'POST' && (path === '/verifications/bulk' || path === '/verifications/bulk/')) {
      const body = request.postDataJSON() as {
        items?: Array<{ vaultId: string; milestoneId: string; decision: 'approve' | 'reject' }>;
      };
      const items = Array.isArray(body.items) ? body.items : [];

      // Backend contract: reject batches above MAX_BATCH_SIZE and reject a
      // concurrent bulk call from the same verifier.
      if (items.length > 100) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Bulk batch exceeds the maximum size of 100 items.' }),
        });
      }
      if (this.bulkInFlight) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'A bulk verification request is already in progress.' }),
        });
      }

      this.bulkInFlight = true;
      this.bulkCallCount += 1;
      const results = items.map((item) => {
        const vault = this.vaults.get(decodeURIComponent(item.vaultId));
        if (!vault) {
          return { milestoneId: item.milestoneId, ok: false, error: 'Vault not found' };
        }
        const milestone = vault.milestones.find(
          (m) => m.id === decodeURIComponent(item.milestoneId),
        );
        if (!milestone) {
          return { milestoneId: item.milestoneId, ok: false, error: 'Milestone not found' };
        }

        const nowIso = new Date().toISOString();
        if (item.decision === 'reject') {
          vault.status = 'failed';
          vault.updatedAt = nowIso;
        } else {
          milestone.status = 'completed';
          vault.updatedAt = nowIso;
          const validateTx: ApiActivity = {
            id: `tx-bulk-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
            type: 'validate',
            vaultId: vault.id,
            amount: milestone.amount,
            status: 'confirmed',
            hash: `0xbulk${milestone.id.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
            memo: `Bulk validated milestone: ${milestone.title}`,
            createdAt: nowIso,
          };
          this.transactions.push(validateTx);
          vault.activity = vault.activity ? [...vault.activity, validateTx] : [validateTx];
        }
        return { milestoneId: item.milestoneId, ok: true };
      });
      this.bulkInFlight = false;

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: results }),
      });
    }

    // 12. POST /verifications/bulk (bulk approve/reject of milestones)
    if (method === 'POST' && (path === '/verifications/bulk' || path === '/verifications/bulk/')) {
      const body = request.postDataJSON() as {
        items?: Array<{ vaultId: string; milestoneId: string; decision: 'approve' | 'reject' }>;
      };
      const items = Array.isArray(body.items) ? body.items : [];

      // Backend contract: reject batches above MAX_BATCH_SIZE and reject a
      // concurrent bulk call from the same verifier.
      if (items.length > 100) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Bulk batch exceeds the maximum size of 100 items.' }),
        });
      }
      if (this.bulkInFlight) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'A bulk verification request is already in progress.' }),
        });
      }

      this.bulkInFlight = true;
      this.bulkCallCount += 1;
      const results = items.map((item) => {
        const vault = this.vaults.get(decodeURIComponent(item.vaultId));
        if (!vault) {
          return { milestoneId: item.milestoneId, ok: false, error: 'Vault not found' };
        }
        const milestone = vault.milestones.find(
          (m) => m.id === decodeURIComponent(item.milestoneId),
        );
        if (!milestone) {
          return { milestoneId: item.milestoneId, ok: false, error: 'Milestone not found' };
        }

        const nowIso = new Date().toISOString();
        if (item.decision === 'reject') {
          vault.status = 'failed';
          vault.updatedAt = nowIso;
        } else {
          milestone.status = 'completed';
          vault.updatedAt = nowIso;
          const validateTx: ApiActivity = {
            id: `tx-bulk-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
            type: 'validate',
            vaultId: vault.id,
            amount: milestone.amount,
            status: 'confirmed',
            hash: `0xbulk${milestone.id.replace(/[^a-zA-Z0-9]/g, '')}000000000000000000`,
            memo: `Bulk validated milestone: ${milestone.title}`,
            createdAt: nowIso,
          };
          this.transactions.push(validateTx);
          vault.activity = vault.activity ? [...vault.activity, validateTx] : [validateTx];
        }
        return { milestoneId: item.milestoneId, ok: true };
      });
      this.bulkInFlight = false;

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: results }),
      });
    }

    // Fallback for any unknown /api endpoint
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: {} }),
    });
  }
}

export function setupFakeApi(page: Page, initialVaults?: ApiVault[]): FakeApi {
  const fakeApi = new FakeApi(initialVaults);
  page.route('**/api/**', (route, request) => fakeApi.handleRoute(route, request));
  return fakeApi;
}
