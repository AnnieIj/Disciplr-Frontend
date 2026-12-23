import { useEffect, useState } from "react";
import { createSingleFlightRunner } from "../utils/singleFlight";

export type AuthSessionStatus = "anonymous" | "authenticated" | "refreshing";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

type Listener = (status: AuthSessionStatus) => void;

const listeners = new Set<Listener>();

let accessToken: string | null = null;
let refreshToken: string | null = null;
let boundWalletAddress: string | null = null;
let status: AuthSessionStatus = "anonymous";

function emit(next: AuthSessionStatus) {
  status = next;
  for (const l of listeners) l(status);
}

function refreshStorageKey(address: string): string {
  return `disciplr.refresh.${address}`;
}

function readStoredRefreshToken(address: string): string | null {
  try {
    return sessionStorage.getItem(refreshStorageKey(address));
  } catch {
    return null;
  }
}

function writeStoredRefreshToken(address: string, token: string): void {
  try {
    sessionStorage.setItem(refreshStorageKey(address), token);
  } catch {
    // sessionStorage may be unavailable; keep in-memory only.
  }
}

function removeStoredRefreshToken(address: string | null): void {
  if (!address) return;
  try {
    sessionStorage.removeItem(refreshStorageKey(address));
  } catch {
    // ignore
  }
}

export function getAuthSessionStatus(): AuthSessionStatus {
  return status;
}

export function subscribeAuthSession(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export function getBoundWalletAddress(): string | null {
  return boundWalletAddress;
}

export function setTokens(tokens: AuthTokens, walletAddress?: string | null): void {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;
  if (walletAddress) {
    boundWalletAddress = walletAddress;
    writeStoredRefreshToken(walletAddress, tokens.refreshToken);
  }
  emit("authenticated");
}

export function clearTokens(): void {
  removeStoredRefreshToken(boundWalletAddress);
  accessToken = null;
  refreshToken = null;
  boundWalletAddress = null;
  emit("anonymous");
}

export function hydrateForWallet(address: string | null): void {
  if (!address) {
    clearTokens();
    return;
  }
  const stored = readStoredRefreshToken(address);
  if (stored) {
    boundWalletAddress = address;
    refreshToken = stored;
    accessToken = null;
    emit("anonymous"); // needs sign-in/refresh to obtain access token
  } else {
    boundWalletAddress = address;
    accessToken = null;
    refreshToken = null;
    emit("anonymous");
  }
}

async function rawRefresh(): Promise<string> {
  const baseUrl = (import.meta.env?.VITE_API as string | undefined)?.trim()?.replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("API not configured");
  }
  if (!refreshToken) {
    throw new Error("No refresh token");
  }
  emit("refreshing");
  const res = await fetch(`${baseUrl}/api/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    clearTokens();
    const err = new Error("Refresh failed");
    (err as any).status = res.status;
    throw err;
  }
  const body = await res.json().catch(() => ({} as any));
  const data = (body && typeof body === "object" && "data" in body) ? (body as any).data : body;
  const nextAccess = data?.accessToken ?? data?.access_token;
  const nextRefresh = data?.refreshToken ?? data?.refresh_token ?? refreshToken;
  if (typeof nextAccess !== "string" || !nextAccess) {
    clearTokens();
    const err = new Error("Refresh response missing access token");
    (err as any).status = 401;
    throw err;
  }
  setTokens({ accessToken: nextAccess, refreshToken: nextRefresh }, boundWalletAddress);
  return nextAccess;
}

const refreshRunner = createSingleFlightRunner(rawRefresh);

export async function refreshOnce(): Promise<string> {
  return refreshRunner.run();
}

export function isRefreshPending(): boolean {
  return refreshRunner.isPending();
}

export async function signIn(walletAddress: string, proof?: unknown): Promise<void> {
  const baseUrl = (import.meta.env?.VITE_API as string | undefined)?.trim()?.replace(/\/+$/, "");
  if (!baseUrl) return; // API not configured; stay anonymous
  // In demo mode callers must not call signIn.
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ walletAddress, ...(proof ? { proof } : {}) }),
  });
  if (!res.ok) {
    const err = new Error(`Login failed (${res.status})`);
    (err as any).status = res.status;
    throw err;
  }
  const body = await res.json().catch(() => ({} as any));
  const data = (body && typeof body === "object" && "data" in body) ? (body as any).data : body;
  const access = data?.accessToken ?? data?.access_token;
  const refresh = data?.refreshToken ?? data?.refresh_token;
  if (typeof access !== "string" || typeof refresh !== "string") {
    throw new Error("Login response missing tokens");
  }
  setTokens({ accessToken: access, refreshToken: refresh }, walletAddress);
}

export async function signOut(): Promise<void> {
  const baseUrl = (import.meta.env?.VITE_API as string | undefined)?.trim()?.replace(/\/+$/, "");
  const rt = refreshToken;
  const at = accessToken;
  clearTokens();
  if (!baseUrl || !rt) return;
  try {
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(at ? { Authorization: `Bearer ${at}` } : {}),
      },
      body: JSON.stringify({ refreshToken: rt }),
    });
  } catch {
    // best-effort
  }
}

export function __resetAuthSessionForTests(): void {
  accessToken = null;
  refreshToken = null;
  boundWalletAddress = null;
  status = "anonymous";
  // clear listeners? keep them; tests can manage.
}

export function useAuthSession() {
  const [currentStatus, setCurrentStatus] = useState<AuthSessionStatus>(status);
  useEffect(() => subscribeAuthSession(setCurrentStatus), []);
  return {
    status: currentStatus,
    signIn,
    signOut,
  };
}
