import { TZDate } from '@date-fns/tz';
import * as rruleModule from 'rrule';

// rrule's main entry is CommonJS. Metro, Vite and Node expose its named
// exports, but Deno (Edge Functions) only exposes them on `default`.
type RRuleModule = typeof rruleModule;
const rrule: RRuleModule =
  (rruleModule as RRuleModule & { default?: RRuleModule }).default?.RRule
    ? (rruleModule as RRuleModule & { default: RRuleModule }).default
    : rruleModule;
const RRule = rrule.RRule;
type RRule = InstanceType<typeof RRule>;

/**
 * Recurrence expansion that is correct across daylight-saving changes.
 *
 * RRULEs are expanded in "floating" wall-clock time (the event's local time
 * encoded as if it were UTC), then each wall-clock occurrence is converted to
 * a real instant in the event's IANA time zone. A swimming class at 16:00 in
 * Lisbon therefore stays at 16:00 local time all year.
 */

export interface RecurringSource {
  id: string;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  timezone: string;
  rrule: string | null;
  recurrence_until?: string | null;
}

export interface OccurrenceException {
  event_id: string;
  original_start: string;
  is_cancelled: boolean;
  title?: string | null;
  description?: string | null;
  location?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface Occurrence<T extends RecurringSource> {
  /** Stable key: event id + original start instant. */
  key: string;
  event: T;
  /** Start of this occurrence in the original series (used for exceptions). */
  originalStart: Date;
  start: Date;
  end: Date;
  isRecurring: boolean;
  exception?: OccurrenceException;
}

function toFloating(instant: Date, timeZone: string): Date {
  const local = new TZDate(instant.getTime(), timeZone);
  return new Date(
    Date.UTC(
      local.getFullYear(),
      local.getMonth(),
      local.getDate(),
      local.getHours(),
      local.getMinutes(),
      local.getSeconds(),
    ),
  );
}

function fromFloating(floating: Date, timeZone: string): Date {
  const zoned = new TZDate(
    floating.getUTCFullYear(),
    floating.getUTCMonth(),
    floating.getUTCDate(),
    floating.getUTCHours(),
    floating.getUTCMinutes(),
    floating.getUTCSeconds(),
    timeZone,
  );
  return new Date(zoned.getTime());
}

/** Builds a parsed RRule anchored at the event's floating start. */
export function buildRule(source: RecurringSource): RRule | null {
  if (!source.rrule) return null;
  const options = RRule.parseString(source.rrule);
  const dtstart = toFloating(new Date(source.starts_at), source.timezone);
  const until = source.recurrence_until
    ? toFloating(new Date(source.recurrence_until), source.timezone)
    : options.until ?? null;
  return new RRule({ ...options, dtstart, until, tzid: null });
}

/**
 * Returns every occurrence that overlaps [rangeStart, rangeEnd), with
 * single-occurrence edits and cancellations applied.
 */
export function expandOccurrences<T extends RecurringSource>(
  events: readonly T[],
  rangeStart: Date,
  rangeEnd: Date,
  exceptions: readonly OccurrenceException[] = [],
): Occurrence<T>[] {
  const byEvent = new Map<string, Map<number, OccurrenceException>>();
  for (const ex of exceptions) {
    let m = byEvent.get(ex.event_id);
    if (!m) {
      m = new Map();
      byEvent.set(ex.event_id, m);
    }
    m.set(new Date(ex.original_start).getTime(), ex);
  }

  const result: Occurrence<T>[] = [];

  for (const event of events) {
    const baseStart = new Date(event.starts_at);
    const baseEnd = new Date(event.ends_at);
    const durationMs = baseEnd.getTime() - baseStart.getTime();
    const overrides = byEvent.get(event.id);

    const push = (originalStart: Date, isRecurring: boolean) => {
      const ex = overrides?.get(originalStart.getTime());
      if (ex?.is_cancelled) return;
      const start = ex?.starts_at ? new Date(ex.starts_at) : originalStart;
      const end = ex?.ends_at ? new Date(ex.ends_at) : new Date(start.getTime() + durationMs);
      if (end.getTime() < rangeStart.getTime() || start.getTime() >= rangeEnd.getTime()) return;
      // Zero-length events that start exactly at rangeStart still count.
      if (end.getTime() === rangeStart.getTime() && durationMs > 0) return;
      result.push({
        key: `${event.id}:${originalStart.toISOString()}`,
        event,
        originalStart,
        start,
        end,
        isRecurring,
        ...(ex ? { exception: ex } : {}),
      });
    };

    const rule = buildRule(event);
    if (!rule) {
      push(baseStart, false);
      continue;
    }

    // Look back by the event's duration so long events that began before the
    // range are included, and widen by a day to absorb time zone offsets.
    const dayMs = 86_400_000;
    const floatStart = new Date(toFloating(rangeStart, event.timezone).getTime() - durationMs - dayMs);
    const floatEnd = new Date(toFloating(rangeEnd, event.timezone).getTime() + dayMs);
    for (const floating of rule.between(floatStart, floatEnd, true)) {
      push(fromFloating(floating, event.timezone), true);
    }
    // A moved occurrence may now fall inside the range even though its
    // original slot does not.
    if (overrides) {
      for (const ex of overrides.values()) {
        const original = new Date(ex.original_start);
        const already = result.some((o) => o.event.id === event.id && o.originalStart.getTime() === original.getTime());
        if (!already && !ex.is_cancelled && ex.starts_at) push(original, true);
      }
    }
  }

  return result.sort((a, b) => a.start.getTime() - b.start.getTime() || a.event.id.localeCompare(b.event.id));
}

export type RecurrenceFrequency = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

const WEEKDAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

/** Turns a simple picker choice into an RRULE body (no DTSTART). */
export function rruleFromFrequency(
  frequency: RecurrenceFrequency,
  start: Date,
  timeZone: string,
  options: { interval?: number; byWeekday?: number[] } = {},
): string | null {
  const local = new TZDate(start.getTime(), timeZone);
  const interval = options.interval && options.interval > 1 ? `;INTERVAL=${options.interval}` : '';
  switch (frequency) {
    case 'none':
      return null;
    case 'daily':
      return `FREQ=DAILY${interval}`;
    case 'weekdays':
      return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR';
    case 'weekly': {
      const days = (options.byWeekday?.length ? options.byWeekday : [local.getDay()])
        .map((d) => WEEKDAY_CODES[d])
        .join(',');
      return `FREQ=WEEKLY${interval};BYDAY=${days}`;
    }
    case 'monthly':
      return `FREQ=MONTHLY${interval};BYMONTHDAY=${local.getDate()}`;
    case 'yearly':
      return `FREQ=YEARLY;BYMONTH=${local.getMonth() + 1};BYMONTHDAY=${local.getDate()}`;
  }
}

/** Short human label for a stored RRULE, e.g. "Every Wednesday". */
export function describeRrule(rrule: string | null): string | null {
  if (!rrule) return null;
  try {
    const text = RRule.fromString(rrule).toText();
    return text.charAt(0).toUpperCase() + text.slice(1);
  } catch {
    return 'Repeats';
  }
}
