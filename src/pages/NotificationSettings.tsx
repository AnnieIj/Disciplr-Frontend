import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Text } from "@/components/Text";
import { Switch } from "../components/Switch";
import { useNotificationPreferences } from "../Zustand/Store";
import { useWallet } from "../context/WalletContext";
import { listVaults } from "../services/vaultService";
import { ApiError } from "../services/api";
import type { Vault } from "../types/vault";
import { useT } from "../i18n";
import { isValidQuietHoursRange, isQuietHoursActive } from "../utils/quietHours";
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from "../notifications/delivery";


// Allowed notification frequency values. Anything outside this set is rejected
// so a stale or tampered persisted value cannot silently change behavior.
const ALLOWED_FREQUENCIES = ["1", "2", "3", "4"] as const;
type Frequency = (typeof ALLOWED_FREQUENCIES)[number];

const isAllowedFrequency = (value: unknown): value is Frequency =>
  typeof value === "string" && (ALLOWED_FREQUENCIES as readonly string[]).includes(value);

function getTimeZoneOptions(selected: string): string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => string[];
  };
  const available = intl.supportedValuesOf?.("timeZone") ?? ["UTC"];
  return [...new Set([selected, ...available])].sort((a, b) => a.localeCompare(b));
}

export default function NotificationSettings() {
  const { address, isDemo } = useWallet();
  const t = useT();
  const {
    email: emailNotification,
    push: pushNotification,
    frequency,
    quietHours,
    setEmail: setEmailNotification,
    setPush: setPushNotification,
    setFrequency,
    setQuietHours,
    timezone,
    setTimezone,
    vaultOverrides,
    setVaultOverride,
    pruneVaultOverrides,
    saveToServer,
    resetOnServer,
  } = useNotificationPreferences();
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const timeZoneOptions = useMemo(() => getTimeZoneOptions(timezone), [timezone]);

  // Authorization/validation invariant: the persisted frequency must be one of
  // the known options. If it is not (stale state, tampering, partial write),
  // fall back to a safe default rather than rendering an invalid selection.
  const safeFrequency: Frequency = isAllowedFrequency(frequency) ? frequency : "1";
  const frequencyIsValid = isAllowedFrequency(frequency);

  const [quietDraft, setQuietDraft] = useState<{ start: string; end: string } | null>(null);
  const quietStartValue = quietDraft?.start ?? quietHours.start;
  const quietEndValue = quietDraft?.end ?? quietHours.end;
  const quietRangeIsValid = isValidQuietHoursRange(quietStartValue, quietEndValue);
  useEffect(() => {
    setQuietDraft(null);
  }, [quietHours.start, quietHours.end]);
  useEffect(() => {
    setSaveState("idle");
    setTimezoneError(null);
  }, [timezone, quietHours.enabled, quietHours.start, quietHours.end]);
  const quietHoursActive = useMemo(
    () => quietHours.enabled && isQuietHoursActive(new Date(), quietStartValue, quietEndValue),
    [quietHours.enabled, quietStartValue, quietEndValue]
  );

  function updateQuietRange(start: string, end: string) {
    setQuietDraft({ start, end });
    if (isValidQuietHoursRange(start, end)) {
      setQuietHours({ ...quietHours, start, end });
      setQuietDraft(null);
    }
  }

  const [vaults, setVaults] = useState<Vault[]>([]);
  const [vaultsLoading, setVaultsLoading] = useState(true);
  const [vaultsError, setVaultsError] = useState(false);

  useEffect(() => {
    let active = true;
    setVaultsLoading(true);
    setVaultsError(false);
    listVaults().then((items) => {
      if (!active) return;
      pruneVaultOverrides(items.map((vault) => vault.id));
      setVaults(items.filter((vault) =>
        !address || vault.creatorAddress === address || vault.verifierAddress === address,
      ));
      setVaultsLoading(false);
    }).catch(() => {
      if (!active) return;
      setVaultsError(true);
      setVaultsLoading(false);
    });
    return () => { active = false; };
  }, [address, pruneVaultOverrides]);

  const handleFrequencyChange = useCallback(
    (value: string) => {
      if (!isAllowedFrequency(value)) return;
      setFrequency(value);
    },
    [setFrequency]
  );

  // Push delivery only works with the browser's permission, so enabling the
  // switch is a permission request rather than a plain preference write. The
  // stored flag is only set to true once the browser has actually granted
  // access; a denial reverts the switch and explains how to undo it.
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission()
  );
  const notificationsSupported = permission !== "unsupported";
  const [pushHint, setPushHint] = useState<
    "unsupported" | "blocked" | null
  >(notificationsSupported ? null : "unsupported");
  const [permissionPending, setPermissionPending] = useState(false);

  const handlePushChange = useCallback(
    async (checked: boolean) => {
      if (!checked) {
        setPushNotification(false);
        setPushHint(null);
        return;
      }
      // Guard against a second prompt while the first is still open.
      if (permissionPending) return;
      setPermissionPending(true);
      try {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result === "granted") {
          setPushNotification(true);
          setPushHint(null);
          return;
        }
        setPushNotification(false);
        setPushHint(result === "unsupported" ? "unsupported" : "blocked");
      } finally {
        setPermissionPending(false);
      }
    },
    [permissionPending, setPushNotification]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quietRangeIsValid) return;
    setSaveState("saving");
    setTimezoneError(null);
    try {
      await saveToServer(isDemo);
      setSaveState("saved");
    } catch (error) {
      setSaveState("failed");
      if (error instanceof ApiError && error.status === 400) {
        setTimezoneError("The server rejected this time zone. Choose a valid time zone and try again.");
      }
    }
  }

  async function handleReset() {
    setQuietDraft(null);
    setSaveState("saving");
    setTimezoneError(null);
    try {
      await resetOnServer(isDemo);
      setSaveState("saved");
    } catch {
      setSaveState("failed");
    }
  }

  return (
    <>
      <div 
        className="w-full rounded-md px-3 py-3 notification-settings-panel"
        style={{ zIndex: 'var(--z-index-base)' }}
      >
        <form onSubmit={handleSubmit}>
        <Text role="title" as="h2">{t("notifications.settings.title")}</Text>
          <div className="grid grid-cols-2 justify-center items-center mt-5">
            <Text role="body" as="p">
              {t("notifications.settings.email")}
            </Text>
            <div className="flex flex-col items-end justify-end gap-4">
              <Switch
                label={t("notifications.settings.email")}
                checked={emailNotification ?? false}
                onChange={setEmailNotification}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 justify-center items-center mt-5">
            <Text role="body" as="p">
              {t("notifications.settings.push")}
            </Text>
            <div className="flex flex-col items-end justify-end gap-4">
              <Switch
                label={t("notifications.settings.push")}
                checked={pushNotification ?? false}
                onChange={handlePushChange}
                disabled={!notificationsSupported}
              />
              {pushHint !== null && (
                <p
                  className="notification-settings-hint"
                  role="status"
                  data-testid="push-notification-hint"
                >
                  {pushHint === "unsupported"
                    ? t("notifications.settings.pushUnsupported")
                    : t("notifications.settings.pushBlocked")}
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-between items-center mt-5">
            <label htmlFor="notification-frequency">
              <Text role="body" as="span">
                {t("notifications.settings.frequencyLabel")}
              </Text>
            </label>
            <select
              className="w-[200px] notification-settings-field"
              value={safeFrequency}
              onChange={(e) => handleFrequencyChange(e.target.value)}
              name="notification-frequency"
              id="notification-frequency"
              aria-invalid={!frequencyIsValid}
            >
              <option value="" disabled hidden>
                {t("notifications.settings.frequencyNotSet")}
              </option>
              <option value="1">
                {t("notifications.settings.frequencyOccurrence")}
              </option>
              <option value="2">
                {t("notifications.settings.frequencyDaily")}
              </option>
              <option value="3">
                {t("notifications.settings.frequencyWeekly")}
              </option>
              <option value="4">
                {t("notifications.settings.frequencyNever")}
              </option>
            </select>
          </div>
          <div className="flex justify-between items-center mt-5">
            <label htmlFor="notification-timezone">
              <Text role="body" as="span">Time Zone</Text>
            </label>
            <select
              className="w-[200px] notification-settings-field"
              id="notification-timezone"
              name="notification-timezone"
              value={timezone}
              aria-invalid={timezoneError !== null}
              aria-describedby={timezoneError ? "notification-timezone-error" : undefined}
              onChange={(event) => setTimezone(event.target.value)}
            >
              {timeZoneOptions.map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </select>
          </div>
          {timezoneError && (
            <p id="notification-timezone-error" role="alert" className="mt-2 text-sm text-red-600">
              {timezoneError}
            </p>
          )}
          <div className="mt-5">
            <div className="flex items-center justify-between gap-4">
              <Text role="body" as="span">
                {t("notifications.settings.quietHours")}
              </Text>
              <Switch
                label={t("notifications.settings.enableQuietHours")}
                checked={quietHours.enabled}
                onChange={(enabled) => setQuietHours({ ...quietHours, enabled })}
              />
              <span
                className={`notification-settings-badge ${
                  quietHoursActive
                    ? "notification-settings-badge-active"
                    : "notification-settings-badge-inactive"
                }`}
                aria-live="polite"
              >
                {quietHoursActive
                  ? t("notifications.settings.quietHoursActiveNow")
                  : t("notifications.settings.quietHoursInactive")}
              </span>
            </div>
            <div className="mt-3">
              <label className="flex flex-col gap-1" htmlFor="quiet-start">
                <input
                  className="notification-settings-field"
                  type="time"
                  id="quiet-start"
                  aria-label={t("notifications.settings.quietHoursStart")}
                  aria-invalid={!quietRangeIsValid}
                  value={quietStartValue}
                  onChange={(e) => updateQuietRange(e.target.value, quietEndValue)}
                />
              </label>
              <label className="flex flex-col gap-1 mt-2" htmlFor="quiet-end">
                <input
                  className="notification-settings-field"
                  type="time"
                  id="quiet-end"
                  aria-label={t("notifications.settings.quietHoursEnd")}
                  aria-invalid={!quietRangeIsValid}
                  value={quietEndValue}
                  onChange={(e) => updateQuietRange(quietStartValue, e.target.value)}
                />
              </label>
              {!quietRangeIsValid && (
                <p role="alert" className="mt-2 text-sm text-red-600">
                  {t("notifications.settings.quietHoursInvalid")}
                </p>
              )}
            </div>
          </div>
          <div className="flex justify-end items-center mt-5">
            <button
              type="button"
              className="px-4 py-2 font-medium rounded transition notification-settings-reset"
              onClick={handleReset}
              disabled={saveState === "saving"}
            >
              {t("notifications.settings.reset")}
            </button>
          </div>
          <div className="flex justify-end items-center gap-3 mt-4">
            <span role={saveState === "failed" ? "alert" : "status"} aria-live="polite">
              {saveState === "saving" && "Saving..."}
              {saveState === "saved" && "Saved"}
              {saveState === "failed" && "Failed to save preferences. Your edits are still here."}
            </span>
            <button
              type="submit"
              className="px-4 py-2 font-medium rounded transition notification-settings-reset"
              disabled={saveState === "saving" || !quietRangeIsValid}
            >
              Save Preferences
            </button>
          </div>
          </form>
      </div>

      <div 
        className="w-full rounded-md px-3 py-3 mt-5 notification-settings-panel"
        style={{ zIndex: 'var(--z-index-base)' }}
      >
        <Text role="title" as="h2">
          {t("notifications.settings.vaultTitle")}
        </Text>
        {vaultsLoading && (
          <p role="status" className="mt-5">
            {t("notifications.settings.vaultsLoading")}
          </p>
        )}
        {vaultsError && (
          <p role="alert" className="mt-5">
            {t("notifications.settings.vaultsError")}
          </p>
        )}
        {!vaultsLoading && !vaultsError && vaults.length === 0 && (
          <p className="mt-5">{t("notifications.settings.vaultsEmpty")}</p>
        )}
        {!vaultsLoading && !vaultsError && vaults.map((v) => (
          <div
            className="grid grid-cols-2 justify-center items-center mt-5"
            key={v.id}
          >
            <Text role="body" as="p">
              {v.name}
            </Text>
            <div className="flex flex-col items-end justify-end gap-4">
              <Switch
                label={t("notifications.settings.vaultToggle", { name: v.name })}
                checked={vaultOverrides[v.id] ?? false}
                onChange={(checked) => setVaultOverride(v.id, checked)}
              />
            </div>
          </div>
        ))}
      </div>

      <style>{`
        .notification-settings-panel {
          background: var(--surface);
          color: var(--text);
          border: 1px solid var(--border);
        }

        .notification-settings-field {
          background: var(--surface-raised);
          color: var(--text);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          padding: var(--spacing-1) var(--spacing-2);
        }

        .notification-settings-field:focus {
          border-color: var(--accent);
          outline: 2px solid var(--accent-transparent);
          outline-offset: 2px;
        }

        .notification-settings-reset {
          background: var(--surface-raised);
          color: var(--text);
          border: 1px solid var(--border);
          border-radius: var(--radius);
          cursor: pointer;
        }

        .notification-settings-reset:hover {
          background: var(--border);
        }

        .notification-settings-hint {
          max-width: 260px;
          text-align: right;
          font-size: 0.75rem;
          line-height: 1.4;
          color: var(--muted);
        }

      `}</style>
    </>
  );
}
