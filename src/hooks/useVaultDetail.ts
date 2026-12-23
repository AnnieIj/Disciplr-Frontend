/**
 * useVaultDetail.ts
 *
 * Loads and validates a single vault through the Promise-based service seam.
 * Every value that crosses the trust boundary (the route id and the server
 * response) is validated here before the page renders vault state or offers
 * sensitive actions. Backed by `useCachedQuery` on the `vault:<id>` cache key,
 * so invalidations (`invalidateVaultCaches`) and focus revalidation refresh
 * mounted views automatically.
 *
 * Statuses:
 * - loading: fetch in flight
 * - invalid-id: the route parameter is not a usable vault id (hostile input)
 * - not-found: no vault exists for a well-formed id
 * - malformed: the fetched response failed structural validation — the UI
 *   refuses to render unverified vault data
 * - error: the service rejected while fetching
 * - ready: a fully validated vault
 */

import { useCallback } from "react";
import { getVault } from "../services/vaultService";
import {
  isValidVaultRouteId,
  validateVaultResponse,
} from "../utils/vaultState";
import type { Vault } from "../types/vault";
import { useCachedQuery } from "./useCachedQuery";

export type VaultDetailView =
  | { status: "loading" }
  | { status: "invalid-id"; id: string }
  | { status: "not-found"; id: string }
  | { status: "malformed"; id: string; issues: string[] }
  | { status: "error"; id: string }
  | { status: "ready"; id: string; vault: Vault };

export interface UseVaultDetailResult {
  view: VaultDetailView;
  retry: () => void;
}

type FetchedVault =
  | { kind: "found"; vault: Vault }
  | { kind: "not-found" }
  | { kind: "malformed"; issues: string[] };

export function useVaultDetail(id: string | undefined): UseVaultDetailResult {
  const valid = isValidVaultRouteId(id);

  const fetcher = useCallback(async (): Promise<FetchedVault> => {
    // Only called when enabled (valid id); guard keeps the narrowing honest.
    if (!id) return { kind: "not-found" };
    const raw = await getVault(id);
    if (raw === undefined) {
      return { kind: "not-found" };
    }
    const result = validateVaultResponse(raw);
    if (!result.ok) {
      return { kind: "malformed", issues: result.issues };
    }
    return { kind: "found", vault: result.vault };
  }, [id]);

  const { data, error, status, refetch } = useCachedQuery<FetchedVault>(
    valid ? `vault:${id}` : null,
    fetcher,
    { enabled: valid },
  );

  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  if (!valid) {
    return { view: { status: "invalid-id", id: id ?? "" }, retry };
  }

  const vaultId = id as string;
  if (data?.kind === "found") {
    return { view: { status: "ready", id: vaultId, vault: data.vault }, retry };
  }
  if (data?.kind === "not-found") {
    return { view: { status: "not-found", id: vaultId }, retry };
  }
  if (data?.kind === "malformed") {
    return { view: { status: "malformed", id: vaultId, issues: data.issues }, retry };
  }
  if (error && status === "error") {
    return { view: { status: "error", id: vaultId }, retry };
  }
  return { view: { status: "loading" }, retry };
}
