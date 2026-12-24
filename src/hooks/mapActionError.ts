import { en, type MessageKey } from "../i18n";
import { ApiError } from "../services/api";

export const GENERIC_ACTION_ERROR =
  "The action could not be submitted. Please try again.";

export function mapActionErrorKey(err: unknown): MessageKey {
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return "vault.detail.submitOffline";
    }
    if (err.status === 403) {
      return "vault.detail.submitForbidden";
    }
    if (err.status === 409) {
      const code = `${err.serverError ?? ""} ${err.message}`.toLowerCase();
      if (code.includes("already_cancelled") || code.includes("already cancelled")) {
        return "vault.detail.submitAlreadyCancelled";
      }
      return "vault.detail.submitSettled";
    }
  }
  return "vault.detail.submitFailed";
}

/** English compatibility wrapper for existing non-React consumers. */
export function mapActionError(err: unknown): string {
  return en[mapActionErrorKey(err)];
}
