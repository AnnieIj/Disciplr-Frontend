/**
 * Re-export of the canonical runtime-agnostic logger defined in the
 * design-system package. See design-system/src/utils/logger.ts for
 * the implementation and rationale.
 */
export {
  logger,
  configureLogger,
  resetLogger,
  scrub,
  scrubString,
  LOG_LEVEL_PRIORITY,
  getEffectiveLevel,
  isProd,
  type LogMethod,
  type LogLevel,
  type LogSink,
  type LogSinkFn,
  type LogSinkObj,
  type LoggerOptions,
} from '../../design-system/src/utils/logger';

import { configureLogger } from '../../design-system/src/utils/logger';

// Best-effort: ensure auth tokens are never emitted in logs.
try {
  configureLogger({
    redactKeys: ['accessToken', 'refreshToken', 'authorization', 'Authorization', 'bearer'],
    redactPatterns: [/Bearer\s+[A-Za-z0-9\-._~+/]+=*/g],
  } as any);
} catch {
  // logger config shape may differ; scrubbing is also enforced by not logging tokens.
}
