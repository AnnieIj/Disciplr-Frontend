import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Text } from './Text';
import { formatDateTime } from '../utils/format';
import { translate, useLocale, useT, type TranslateFn } from '../i18n';

export type DeadlineTone = 'normal' | 'urgent' | 'expired' | 'invalid';

export interface TimeRemainingResult {
  tone: DeadlineTone;
  label: string;
  msRemaining: number;
  absoluteLabel: string;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export function timeRemaining(
  deadline: string,
  now: Date | number = Date.now(),
  t: TranslateFn = (key, params) => translate('en', key, params),
  locale?: string,
): TimeRemainingResult {
  const deadlineDate = new Date(deadline);
  const deadlineMs = deadlineDate.getTime();
  const nowMs = typeof now === 'number' ? now : now.getTime();

  if (Number.isNaN(deadlineMs)) {
    return {
      tone: 'invalid',
      label: t('countdown.invalidDeadline'),
      msRemaining: 0,
      absoluteLabel: t('countdown.invalidDeadline'),
    };
  }

  const msRemaining = deadlineMs - nowMs;
  const absoluteLabel = formatDateTime(deadlineDate, undefined, locale);

  if (msRemaining <= 0) {
    return {
      tone: 'expired',
      label: t('countdown.overdue'),
      msRemaining,
      absoluteLabel,
    };
  }

  const days = Math.floor(msRemaining / DAY_MS);
  const hours = Math.floor((msRemaining % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((msRemaining % HOUR_MS) / 60000);

  if (days > 0) {
    return {
      tone: 'normal',
      label: t('countdown.daysHoursRemaining', {
        days,
        dayUnit: t('countdown.dayUnit', { count: days }),
        hours,
        hourUnit: t('countdown.hourUnit', { count: hours }),
      }),
      msRemaining,
      absoluteLabel,
    };
  }

  return {
    tone: 'urgent',
    label: hours > 0
      ? t('countdown.hoursMinutesRemaining', {
          hours,
          hourUnit: t('countdown.hourUnit', { count: hours }),
          minutes,
          minuteUnit: t('countdown.minuteUnit', { count: minutes }),
        })
      : t('countdown.minutesRemaining', {
          minutes,
          minuteUnit: t('countdown.minuteUnit', { count: minutes }),
        }),
    msRemaining,
    absoluteLabel,
  };
}

interface CountdownDeadlineProps {
  deadline: string;
  intervalMs?: number;
  prefix?: string;
  style?: CSSProperties;
  onExpire?: () => void;
}

export function CountdownDeadline({
  deadline,
  intervalMs = 60000,
  prefix,
  style,
  onExpire,
}: CountdownDeadlineProps) {
  const t = useT();
  const { locale } = useLocale();
  const [now, setNow] = useState(() => Date.now());
  const remaining = timeRemaining(deadline, now, t, locale);
  const color = {
    normal: 'var(--muted)',
    urgent: 'var(--warning)',
    expired: 'var(--danger)',
    invalid: 'var(--danger)',
  }[remaining.tone];

  const firedRef = useRef(remaining.tone === 'expired');

  useEffect(() => {
    if (remaining.tone === 'expired' && !firedRef.current) {
      firedRef.current = true;
      onExpire?.();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining.tone]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);

  return (
    <Text
      role="caption"
      as="span"
      aria-label={t('countdown.deadlineAria', {
        date: remaining.absoluteLabel,
        countdown: remaining.label,
      })}
      aria-live="off"
      data-tone={remaining.tone}
      title={remaining.absoluteLabel}
      style={{
        color,
        fontWeight: 600,
        ...style,
      }}
    >
      {prefix ? `${prefix} ${remaining.label}` : remaining.label}
    </Text>
  );
}
