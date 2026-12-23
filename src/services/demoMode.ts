// ── Demo mode routing state ──────────────────────────────────────────────────
// Driven explicitly by WalletProvider via setDemoMode(boolean), not global
// React state polling. Kept in a leaf module so api.ts and vaultService.ts
// can share it without a circular dependency.
let demoModeActive = false;

export function setDemoMode(active: boolean): void {
  demoModeActive = active;
}

export function isDemoModeActive(): boolean {
  return demoModeActive;
}
