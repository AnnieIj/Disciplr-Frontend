import { useLocale, useT } from "../../i18n";
import { useState } from "react";
import { CountdownDeadline } from "../CountdownDeadline";
import { StatusChip } from "../StatusChip";
import { Text } from "../Text";
import { VaultLifecycle } from "../VaultLifecycle";
import { VaultProgressBar } from "../VaultProgressBar";
import { formatDate } from "../../utils/format";
import {
  downloadIcsCalendar,
  icsFilename,
  isValidIcsDeadline,
  vaultDeadlineUid,
  vaultToIcsEvents,
  type AlarmPreference,
} from "../../utils/ics";
import { timelineProgress } from "../../utils/vaultLifecycle";
import type { Vault } from "../../types/vault";
import { VaultCard } from "./VaultCard";
import "./vaultDetail.css";

export interface VaultTimelineCardProps {
  vault: Vault;
  isActive: boolean;
}

export function VaultTimelineCard({ vault, isActive }: VaultTimelineCardProps) {
  const t = useT();
  const { locale } = useLocale();
  const progress = timelineProgress(vault.createdAt, vault.deadline);
  const canExportDeadline = isValidIcsDeadline(vault.deadline);
  const [alarmPreference, setAlarmPreference] =
    useState<AlarmPreference>("both");

  const handleCalendarExport = () => {
    const events = vaultToIcsEvents(vault, alarmPreference);
    downloadIcsCalendar(
      events,
      icsFilename(`${vault.name} deadline`, vaultDeadlineUid(vault.id)),
      { alarms: alarmPreference },
    );
  };

  return (
    <VaultCard className="vault-card--spaced">
      <Text role="caption" as="div" className="vault-section-heading">
        {t("vault.detail.timeline")}
      </Text>
      <VaultProgressBar
        value={progress}
        label={t("vault.detail.timelineProgress", { name: vault.name })}
        showValue={false}
      />
      <VaultLifecycle status={vault.status} />
      <div className="vault-timeline__meta">
        <Text role="caption" as="span" className="vault-timeline__muted">
          {t("vault.detail.createdDate", { date: formatDate(vault.createdAt, undefined, locale) })}
        </Text>
        {vault.cancelledAt ? (
          <Text role="caption" as="span" className="vault-timeline__muted">
            Cancelled {formatDate(vault.cancelledAt)}
          </Text>
        ) : null}
        {isActive ? (
          <CountdownDeadline deadline={vault.deadline} />
        ) : (
          <StatusChip status={vault.status} />
        )}
        <div className="vault-timeline__deadline-group">
          <Text role="caption" as="span" className="vault-timeline__muted">
            {t("vault.detail.deadlineDate", { date: formatDate(vault.deadline, undefined, locale) })}
          </Text>
          {canExportDeadline ? (
            <div className="vault-timeline__calendar-controls">
              <select
                aria-label={t("vault.detail.alarm")}
                value={alarmPreference}
                onChange={(e) =>
                  setAlarmPreference(e.target.value as AlarmPreference)
                }
                className="vault-timeline__alarm-select"
              >
                <option value="both">{t("vault.detail.alarmsBoth")}</option>
                <option value="1day">{t("vault.detail.alarmDay")}</option>
                <option value="1hour">{t("vault.detail.alarmHour")}</option>
                <option value="none">{t("vault.detail.alarmNone")}</option>
              </select>
              <button
                type="button"
                onClick={handleCalendarExport}
                className="vault-btn"
              >
                {t("vault.detail.calendar")}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </VaultCard>
  );
}
