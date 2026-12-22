import { TZDate } from '@date-fns/tz';
import { expandOccurrences, type OccurrenceException, type RecurringSource } from './recurrence.ts';

/**
 * Pure planning logic for scheduled notifications. The dispatch Edge Function
 * loads candidates from the database, calls planReminders() every minute and
 * inserts the drafts; dedupe keys make repeated runs harmless.
 *
 * Kept free of I/O so it runs in Deno (Edge Function), Node (tests) and the app.
 */

export type NotificationKind = 'event' | 'task' | 'health' | 'vaccination' | 'overdue' | 'family';

export interface RecipientPrefs {
  event_reminders: boolean;
  task_reminders: boolean;
  health_reminders: boolean;
  overdue_reminders: boolean;
}

export interface Recipient {
  family_id: string;
  user_id: string;
  member_id: string;
  prefs: RecipientPrefs;
}

export interface ReminderEvent extends RecurringSource {
  family_id: string;
  title: string;
  is_health: boolean;
  /** minutes_before values from event_reminders. */
  reminders: number[];
}

export interface ReminderTask {
  id: string;
  family_id: string;
  title: string;
  due_at: string;
  reminder_minutes_before: number | null;
  /** member ids; empty means "everyone who can receive reminders". */
  assignee_member_ids: string[];
}

export interface ReminderCandidates {
  /** IANA zone per family, used for display text. */
  family_timezones: Record<string, string>;
  events: ReminderEvent[];
  exceptions: OccurrenceException[];
  tasks: ReminderTask[];
  recipients: Recipient[];
}

export interface NotificationDraft {
  family_id: string;
  user_id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  data: { url: string; [key: string]: string };
  dedupe_key: string;
  scheduled_for: string;
}

/** A reminder is sent if its fire time falls in (now - lookback, now + lookahead]. */
export const REMINDER_LOOKBACK_MS = 15 * 60_000;
export const REMINDER_LOOKAHEAD_MS = 60_000;
/** Longest reminder the schema allows (28 days), plus a day of slack. */
export const MAX_REMINDER_LEAD_MS = 29 * 86_400_000;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Today 17:00", "Tomorrow 09:30" or "Sat 21 Dec, 17:00", in the family's zone. */
export function describeWhen(at: Date, now: Date, timeZone: string, allDay = false): string {
  const local = new TZDate(at.getTime(), timeZone);
  const today = new TZDate(now.getTime(), timeZone);
  const dayIndex = (d: TZDate) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  const diff = dayIndex(local) - dayIndex(today);
  const time = `${pad(local.getHours())}:${pad(local.getMinutes())}`;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day =
    diff === 0
      ? 'Today'
      : diff === 1
        ? 'Tomorrow'
        : `${WEEKDAYS[local.getDay()]} ${local.getDate()} ${months[local.getMonth()]}`;
  if (allDay) return diff > 1 ? day : `${day}, all day`;
  return diff > 1 ? `${day}, ${time}` : `${day} ${time}`;
}

/** "in 30 min", "in 1 hour", "tomorrow" style lead text for a reminder. */
export function describeLead(minutes: number): string {
  if (minutes <= 0) return 'now';
  if (minutes < 60) return `in ${minutes} min`;
  if (minutes % 1440 === 0) return minutes === 1440 ? 'in 1 day' : `in ${minutes / 1440} days`;
  if (minutes % 60 === 0) return minutes === 60 ? 'in 1 hour' : `in ${minutes / 60} hours`;
  const h = Math.floor(minutes / 60);
  return `in ${h} h ${minutes % 60} min`;
}

function inWindow(fire: number, now: number): boolean {
  return fire > now - REMINDER_LOOKBACK_MS && fire <= now + REMINDER_LOOKAHEAD_MS;
}

export function planReminders(c: ReminderCandidates, now: Date): NotificationDraft[] {
  const nowMs = now.getTime();
  const drafts: NotificationDraft[] = [];
  const byFamily = new Map<string, Recipient[]>();
  for (const r of c.recipients) {
    const list = byFamily.get(r.family_id) ?? [];
    list.push(r);
    byFamily.set(r.family_id, list);
  }

  // Events (recurring ones expanded, exceptions applied).
  const rangeStart = new Date(nowMs - REMINDER_LOOKBACK_MS);
  const rangeEnd = new Date(nowMs + MAX_REMINDER_LEAD_MS);
  const withReminders = c.events.filter((e) => e.reminders.length > 0);
  for (const occ of expandOccurrences(withReminders, rangeStart, rangeEnd, c.exceptions)) {
    const ev = occ.event;
    const tz = c.family_timezones[ev.family_id] ?? ev.timezone;
    const title = occ.exception?.title ?? ev.title;
    for (const minutes of ev.reminders) {
      const fire = occ.start.getTime() - minutes * 60_000;
      if (!inWindow(fire, nowMs)) continue;
      for (const r of byFamily.get(ev.family_id) ?? []) {
        if (ev.is_health ? !r.prefs.health_reminders : !r.prefs.event_reminders) continue;
        drafts.push({
          family_id: ev.family_id,
          user_id: r.user_id,
          kind: ev.is_health ? 'health' : 'event',
          title: minutes === 0 ? `${title} is starting` : `${title} ${describeLead(minutes)}`,
          body: describeWhen(occ.start, now, tz, ev.all_day),
          data: { url: `/event/${ev.id}`, event_id: ev.id, occurrence: occ.originalStart.toISOString() },
          dedupe_key: `rem:${ev.id}:${occ.originalStart.toISOString()}:${minutes}:${r.user_id}`,
          scheduled_for: new Date(Math.max(fire, nowMs - REMINDER_LOOKBACK_MS)).toISOString(),
        });
      }
    }
  }

  // Tasks: an optional heads-up before the due time, and an overdue nudge at it.
  for (const task of c.tasks) {
    const due = new Date(task.due_at).getTime();
    const tz = c.family_timezones[task.family_id] ?? 'UTC';
    const family = byFamily.get(task.family_id) ?? [];
    const targets = task.assignee_member_ids.length
      ? family.filter((r) => task.assignee_member_ids.includes(r.member_id))
      : family;
    const url = '/tasks';

    if (task.reminder_minutes_before != null && task.reminder_minutes_before > 0) {
      const fire = due - task.reminder_minutes_before * 60_000;
      if (inWindow(fire, nowMs)) {
        for (const r of targets) {
          if (!r.prefs.task_reminders) continue;
          drafts.push({
            family_id: task.family_id,
            user_id: r.user_id,
            kind: 'task',
            title: `${task.title} is due ${describeLead(task.reminder_minutes_before)}`,
            body: `Due ${describeWhen(new Date(due), now, tz)}`,
            data: { url, task_id: task.id },
            dedupe_key: `task:${task.id}:${task.due_at}:${task.reminder_minutes_before}:${r.user_id}`,
            scheduled_for: new Date(fire).toISOString(),
          });
        }
      }
    }
    if (inWindow(due, nowMs)) {
      for (const r of targets) {
        if (!r.prefs.overdue_reminders) continue;
        drafts.push({
          family_id: task.family_id,
          user_id: r.user_id,
          kind: 'overdue',
          title: `${task.title} is due now`,
          body: 'Tick it off in KIDLOG when it is done.',
          data: { url, task_id: task.id },
          dedupe_key: `due:${task.id}:${task.due_at}:${r.user_id}`,
          scheduled_for: new Date(due).toISOString(),
        });
      }
    }
  }

  return drafts;
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * If `now` is inside the quiet window (local time in `timeZone`), returns the
 * instant the window ends; otherwise null. Windows may cross midnight.
 */
export function quietUntil(now: Date, start: string | null, end: string | null, timeZone: string): Date | null {
  if (!start || !end) return null;
  const s = minutesOfDay(start);
  const e = minutesOfDay(end);
  if (s === e) return null;
  const local = new TZDate(now.getTime(), timeZone);
  const cur = local.getHours() * 60 + local.getMinutes();
  const inside = s < e ? cur >= s && cur < e : cur >= s || cur < e;
  if (!inside) return null;
  const addDays = s > e && cur >= s ? 1 : 0;
  const until = new TZDate(
    local.getFullYear(),
    local.getMonth(),
    local.getDate() + addDays,
    Math.floor(e / 60),
    e % 60,
    0,
    timeZone,
  );
  return new Date(until.getTime());
}
