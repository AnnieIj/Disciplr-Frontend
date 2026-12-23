import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiEnabled, type ApiMilestoneApprovalStatus } from '../services/api';
import { getMilestoneApprovalStatus } from '../services/vaultService';

export interface UseApprovalStatusResult {
  status: ApiMilestoneApprovalStatus | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Fetch multi-verifier approval status for a milestone. In offline fixture
 * mode (or when ids are missing) no request is made and `status` stays null,
 * so single-verifier behaviour is unchanged.
 */
export function useApprovalStatus(
  vaultId?: string,
  milestoneId?: string,
): UseApprovalStatusResult {
  const [status, setStatus] = useState<ApiMilestoneApprovalStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(
    async (force: boolean) => {
      const id = ++requestId.current;
      if (!isApiEnabled() || !vaultId || !milestoneId) {
        setStatus(null);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const next = await getMilestoneApprovalStatus(
          vaultId,
          milestoneId,
          force ? { force: true } : undefined,
        );
        if (requestId.current !== id) return;
        setStatus(next);
      } catch (err) {
        if (requestId.current !== id) return;
        setError(err instanceof Error ? err.message : 'Unable to load approval status.');
      } finally {
        if (requestId.current === id) setLoading(false);
      }
    },
    [vaultId, milestoneId],
  );

  useEffect(() => {
    void load(false);
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  return { status, loading, error, refresh };
}
