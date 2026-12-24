import { useCallback, useEffect, useRef, useState } from "react";
import { useToastStore } from "../Zustand/toastStore";
import {
  createVault,
  CreateIntegrityError,
  findRecentVaultByCreator,
} from "../services/vaultService";
import { ApiError, classifyCreateError, isApiEnabled } from "../services/api";
import {
  exceedsBalance,
  hasCreateVaultErrors,
  validateCreateVault,
  type CreateVaultErrors,
} from "../utils/vaultValidation";
import { clearDraft } from "../utils/createVaultDraft";
import { normalizeEvidenceUrl } from "../utils/url";
import {
  isNetworkMismatch,
  APP_EXPECTED_NETWORK,
} from "../utils/networkMismatch";
import { isValidStellarAddress } from "../utils/stellarAddress";
import { toUtcIso } from "../utils/format";
import { logger } from "../utils/logger";
import { createReferenceId } from "../utils/referenceId";
import type { Vault } from "../types/vault";
import type { MilestoneFormRow } from "../components/CreateVaultSections";
import type { BalanceStatus, WalletNetwork } from "../context/WalletContext";

export type CreateVaultSubmitStatus =
  | "idle"
  | "submitting"
  | "reconciling"
  | "done";

export type CreateVaultSubmitOutcome =
  | "idle"
  | "success"
  | "rejected"
  | "integrity"
  | "unknown"
  | "ambiguous"
  | "not-found"
  | "failed"
  | "disconnected";

export type ReconciliationState =
  | "checking"
  | "not-found"
  | "failed"
  | "ambiguous"
  | "disconnected"
  | null;

export type PendingCreate = {
  creator: string;
  name: string;
  amount: number;
  since: number;
};

export type UseCreateVaultSubmitOptions = {
  address: string | null;
  network: WalletNetwork | null;
  balance?: string | null;
  balanceStatus?: BalanceStatus;
  name: string;
  amount: string;
  deadline: string;
  successAddress: string;
  failureAddress: string;
  verifierAddress: string;
  milestones: MilestoneFormRow[];
  evidenceUrl?: string;
  submissionUncertain: boolean;
  setSubmissionUncertain: (value: boolean) => void;
  setErrors: (errors: CreateVaultErrors) => void;
  setShowReview: (value: boolean) => void;
  navigate: (path: string) => void;
};

export function useCreateVaultSubmit({
  address,
  network,
  balance,
  balanceStatus,
  name,
  amount,
  deadline,
  successAddress,
  failureAddress,
  verifierAddress,
  milestones,
  evidenceUrl,
  submissionUncertain,
  setSubmissionUncertain,
  setErrors,
  setShowReview,
  navigate,
}: UseCreateVaultSubmitOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationMessages, setValidationMessages] = useState<string[]>([]);
  const [reconciliationState, setReconciliationState] =
    useState<ReconciliationState>(null);
  const [matchingVaults, setMatchingVaults] = useState<Vault[]>([]);
  const [integrityError, setIntegrityError] =
    useState<CreateIntegrityError | null>(null);
  const [status, setStatus] = useState<CreateVaultSubmitStatus>("idle");
  const [outcome, setOutcome] = useState<CreateVaultSubmitOutcome>("idle");

  const isSubmittingRef = useRef(false);
  const addressRef = useRef(address);
  const reconciliationControllerRef = useRef<AbortController | null>(null);
  const uncertainCreateRef = useRef<PendingCreate | null>(null);
  const submissionKeyRef = useRef<string | null>(null);
  addressRef.current = address;

  useEffect(() => {
    if (!address) reconciliationControllerRef.current?.abort();
    return () => reconciliationControllerRef.current?.abort();
  }, [address]);

  const reconcileCreate = useCallback(
    async (pendingCreate: PendingCreate) => {
      reconciliationControllerRef.current?.abort();
      const controller = new AbortController();
      reconciliationControllerRef.current = controller;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setStatus("reconciling");
      setReconciliationState("checking");
      setMatchingVaults([]);
      setError("Checking whether your vault was created...");

      try {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          if (addressRef.current !== pendingCreate.creator) {
            setReconciliationState("disconnected");
            setOutcome("disconnected");
            setError("Your wallet disconnected. Reconnect it, then check again.");
            return;
          }

          const matches = await findRecentVaultByCreator({
            ...pendingCreate,
            signal: controller.signal,
          });

          if (
            controller.signal.aborted ||
            addressRef.current !== pendingCreate.creator
          ) {
            setReconciliationState("disconnected");
            setOutcome("disconnected");
            setError("Your wallet disconnected. Reconnect it, then check again.");
            return;
          }
          if (matches.length === 1) {
            useToastStore.getState().push({
              message: "Your vault was created.",
              variant: "success",
            });
            setSubmissionUncertain(false);
            setOutcome("success");
            setStatus("done");
            // Definitive success — clear draft and key.
            submissionKeyRef.current = null;
            clearDraft(pendingCreate.creator);
            navigate(`/vaults/${matches[0].id}`);
            return;
          }
          if (matches.length > 1) {
            setMatchingVaults(matches);
            setReconciliationState("ambiguous");
            setOutcome("ambiguous");
            setError(
              "More than one matching vault was found. Choose the vault you created before taking any further action.",
            );
            return;
          }

          if (attempt === 0) {
            await new Promise<void>((resolve, reject) => {
              if (controller.signal.aborted) {
                reject(new DOMException("Reconciliation aborted.", "AbortError"));
                return;
              }
              const timer = window.setTimeout(() => {
                controller.signal.removeEventListener("abort", onAbort);
                resolve();
              }, 250);
              const onAbort = () => {
                window.clearTimeout(timer);
                reject(new DOMException("Reconciliation aborted.", "AbortError"));
              };
              controller.signal.addEventListener("abort", onAbort, {
                once: true,
              });
            });
          }
        }

        setSubmissionUncertain(false);
        setOutcome("not-found");
        setReconciliationState("not-found");
        setError("No matching vault was found. You can safely try again.");
      } catch {
        const disconnected =
          controller.signal.aborted ||
          addressRef.current !== pendingCreate.creator;
        logger.error("Vault creation reconciliation failed");
        setReconciliationState(disconnected ? "disconnected" : "failed");
        setOutcome(disconnected ? "disconnected" : "failed");
        setError(
          disconnected
            ? "Your wallet disconnected. Reconnect it, then check again."
            : "We couldn't check whether your vault was created. Check again before retrying.",
        );
      } finally {
        if (reconciliationControllerRef.current === controller) {
          reconciliationControllerRef.current = null;
        }
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setStatus((current) => (current === "reconciling" ? "idle" : current));
      }
    },
    [navigate, setSubmissionUncertain],
  );

  const submit = useCallback(
    async (event?: { preventDefault?: () => void }) => {
      event?.preventDefault?.();
      if (isSubmittingRef.current || submissionUncertain) return;

      if (!address || !isValidStellarAddress(address)) {
        setError("Wallet account unavailable. Please reconnect your wallet.");
        return;
      }

      if (!network || isNetworkMismatch(network)) {
        setError(
          `Wallet network unavailable or incorrect. Please switch to ${APP_EXPECTED_NETWORK}.`,
        );
        return;
      }

      const nextErrors = validateCreateVault(
        {
          name,
          amount,
          deadline,
          successAddress,
          failureAddress,
          verifierAddress,
          milestones,
        },
        new Date(),
        address,
      );
      if (hasCreateVaultErrors(nextErrors)) {
        setErrors(nextErrors);
        setShowReview(false);
        return;
      }

      if (balanceStatus === "success" && exceedsBalance(amount, balance ?? null)) {
        setError("Amount exceeds your available USDC balance.");
        return;
      }

      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setStatus("submitting");
      setOutcome("idle");
      setError(null);
      setValidationMessages([]);
      setReconciliationState(null);
      setMatchingVaults([]);

      // Generate an idempotency key once per logical attempt. The key is kept
      // across retries on unknown outcomes (so the backend deduplicates) and
      // regenerated only after a definitive outcome (success or rejected).
      if (!submissionKeyRef.current) {
        submissionKeyRef.current = createReferenceId();
      }
      const idempotencyKey = submissionKeyRef.current;

      const normalizedEvidence = evidenceUrl
        ? normalizeEvidenceUrl(evidenceUrl) ?? undefined
        : undefined;
      const apiEnabled = isApiEnabled();
      const pendingCreate: PendingCreate = {
        creator: address,
        name: name.trim(),
        amount: Number(amount),
        since: Date.now(),
      };

      try {
        const newVault = await createVault({
          name: name.trim(),
          amount: Number(amount),
          currency: "USDC",
          deadline: toUtcIso(deadline),
          creatorAddress: address,
          verifierAddress: verifierAddress.trim(),
          successAddress,
          failureAddress,
          idempotencyKey,
          milestones: milestones.map(({ title, criteria, amount: mAmt, dueDate }, index) => ({
            title,
            description: criteria,
            criteria,
            ...(mAmt && mAmt.trim() ? { amount: mAmt.trim() } : {}),
            ...(dueDate && dueDate.trim() ? { dueDate: dueDate.trim() } : {}),
            ...(index === 0 && !apiEnabled && normalizedEvidence
              ? { evidenceUrl: normalizedEvidence }
              : {}),
          })),
        });

        if (!newVault || !newVault.id) {
          throw new Error("Malformed response from server.");
        }

        // The vault exists, so this wallet's draft is done with. An unknown
        // outcome (below) keeps it: the user may need to retry after checking.
        // Clear the idempotency key too, so a fresh submit gets a new one.
        submissionKeyRef.current = null;
        clearDraft(address);
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        setSubmissionUncertain(false);
        setOutcome("success");
        setStatus("done");
        navigate(`/vaults/${newVault.id}`);
      } catch (err) {
        if (err instanceof CreateIntegrityError) {
          // Post-creation integrity check failed: do not navigate silently.
          // Don't log full addresses in the integrity error.
          logger.error("Vault creation integrity mismatch detected");
          setIntegrityError(err);
          setOutcome("integrity");
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          setStatus("idle");
          return;
        }

        if (err instanceof ApiError && classifyCreateError(err) === "rejected") {
          const apiError = err;
          logger.warn("Vault creation was rejected by the API");
          // Definitive rejection — regenerate the key for the next attempt.
          submissionKeyRef.current = null;
          setValidationMessages(
            [apiError.serverError, ...apiError.details].filter(
              (message): message is string => Boolean(message),
            ),
          );
          setError(
            apiError.details.length > 0
              ? null
              : apiError.serverError ?? "Vault creation was rejected.",
          );
          setSubmissionUncertain(false);
          setReconciliationState(null);
          setOutcome("rejected");
          isSubmittingRef.current = false;
          setIsSubmitting(false);
          setStatus("idle");
          return;
        }

        logger.error("Vault creation outcome unknown");
        uncertainCreateRef.current = pendingCreate;
        setSubmissionUncertain(true);
        setOutcome("unknown");
        setReconciliationState("checking");
        setStatus("reconciling");
        await reconcileCreate(pendingCreate);
      }
    },
    [
      address,
      network,
      balance,
      balanceStatus,
      name,
      amount,
      deadline,
      successAddress,
      failureAddress,
      verifierAddress,
      milestones,
      evidenceUrl,
      submissionUncertain,
      setSubmissionUncertain,
      setErrors,
      setShowReview,
      navigate,
      reconcileCreate,
    ],
  );

  const checkAgain = useCallback(() => {
    if (
      !address ||
      address !== uncertainCreateRef.current?.creator ||
      !uncertainCreateRef.current ||
      isSubmittingRef.current
    )
      return;
    void reconcileCreate(uncertainCreateRef.current);
  }, [address, reconcileCreate]);

  const backToEdit = useCallback(() => {
    setShowReview(false);
    setError(null);
    setValidationMessages([]);
    setOutcome("idle");
    setStatus("idle");
  }, [setShowReview]);

  const reset = useCallback(() => {
    reconciliationControllerRef.current?.abort();
    reconciliationControllerRef.current = null;
    uncertainCreateRef.current = null;
    submissionKeyRef.current = null;
    isSubmittingRef.current = false;
    setIsSubmitting(false);
    setError(null);
    setValidationMessages([]);
    setReconciliationState(null);
    setMatchingVaults([]);
    setIntegrityError(null);
    setOutcome("idle");
    setStatus("idle");
    setSubmissionUncertain(false);
  }, [setSubmissionUncertain]);

  return {
    submit,
    status,
    outcome,
    error,
    reset,
    isSubmitting,
    validationMessages,
    reconciliationState,
    matchingVaults,
    integrityError,
    submissionUncertain,
    checkAgain,
    backToEdit,
    canCheckAgain: Boolean(
      address && address === uncertainCreateRef.current?.creator,
    ),
  };
}
