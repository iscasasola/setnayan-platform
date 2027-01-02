import { plannedInstant } from './run-of-show';
import { DEFAULT_EVENT_TZ } from './schedule';

/** A suggested call time is offered only while it can still be kept. One that can't be read as a time isn't offered. */
export function callTimeStillAhead(callTime: string, nowMs: number = Date.now()): boolean {
  const at = plannedInstant(callTime, DEFAULT_EVENT_TZ);
  return at !== null && at > nowMs;
}
