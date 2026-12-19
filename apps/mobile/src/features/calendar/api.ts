import { expandOccurrences, rruleFromFrequency, type Occurrence, type RecurrenceFrequency, type Tables } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type EventRow = Tables<'events'> & {
  attendees: Pick<Tables<'event_attendees'>, 'id' | 'member_id' | 'child_id'>[];
  reminders: Pick<Tables<'event_reminders'>, 'id' | 'minutes_before'>[];
};
export type EventCategory = Tables<'event_categories'>;
export type EventException = Tables<'event_exceptions'>;
export type EventOccurrence = Occurrence<EventRow>;

const EVENT_SELECT = '*, attendees:event_attendees(id, member_id, child_id), reminders:event_reminders(id, minutes_before)';

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

export interface EventData {
  events: EventRow[];
  exceptions: EventException[];
}

/**
 * Loads raw events overlapping [from, to) plus exceptions for recurring ones.
 * Kept as plain JSON so the persisted offline cache survives restarts;
 * expansion into occurrences happens in the query's select.
 */
export async function fetchEventData(familyId: string, from: Date, to: Date): Promise<EventData> {
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const events = must(
    await supabase
      .from('events')
      .select(EVENT_SELECT)
      .eq('family_id', familyId)
      .is('deleted_at', null)
      .lt('starts_at', toIso)
      .or(`and(rrule.is.null,ends_at.gte.${fromIso}),and(rrule.not.is.null,or(recurrence_until.is.null,recurrence_until.gte.${fromIso}))`)
      .order('starts_at'),
  ) as EventRow[];

  const recurringIds = events.filter((e) => e.rrule).map((e) => e.id);
  const exceptions: EventException[] = recurringIds.length
    ? must(await supabase.from('event_exceptions').select('*').in('event_id', recurringIds))
    : [];
  return { events, exceptions };
}

export function toOccurrences(data: EventData, from: Date, to: Date): EventOccurrence[] {
  return expandOccurrences(data.events, from, to, data.exceptions);
}

export async function fetchEvent(eventId: string): Promise<EventRow | null> {
  return must(await supabase.from('events').select(EVENT_SELECT).eq('id', eventId).maybeSingle()) as EventRow | null;
}

export async function fetchCategories(familyId: string): Promise<EventCategory[]> {
  return must(
    await supabase.from('event_categories').select('*').eq('family_id', familyId).is('deleted_at', null).order('sort_order'),
  );
}

export interface SaveEventInput {
  familyId: string;
  title: string;
  description: string | null;
  location: string | null;
  categoryId: string | null;
  start: Date;
  end: Date;
  allDay: boolean;
  timezone: string;
  recurrence: RecurrenceFrequency;
  memberIds: string[];
  childIds: string[];
  reminderMinutes: number[];
}

async function defaultCalendarId(familyId: string) {
  const row = must(
    await supabase.from('calendars').select('id').eq('family_id', familyId).eq('is_default', true).single(),
  );
  return row.id;
}

async function replaceLinks(familyId: string, eventId: string, input: SaveEventInput) {
  must(await supabase.from('event_attendees').delete().eq('event_id', eventId));
  must(await supabase.from('event_reminders').delete().eq('event_id', eventId));
  const attendees = [
    ...input.memberIds.map((member_id) => ({ family_id: familyId, event_id: eventId, member_id })),
    ...input.childIds.map((child_id) => ({ family_id: familyId, event_id: eventId, child_id })),
  ];
  if (attendees.length) must(await supabase.from('event_attendees').insert(attendees));
  const reminders = [...new Set(input.reminderMinutes)].map((minutes_before) => ({ family_id: familyId, event_id: eventId, minutes_before }));
  if (reminders.length) must(await supabase.from('event_reminders').insert(reminders));
}

export async function createEvent(input: SaveEventInput): Promise<string> {
  const calendarId = await defaultCalendarId(input.familyId);
  const row = must(
    await supabase
      .from('events')
      .insert({
        family_id: input.familyId,
        calendar_id: calendarId,
        category_id: input.categoryId,
        title: input.title,
        description: input.description,
        location: input.location,
        starts_at: input.start.toISOString(),
        ends_at: input.end.toISOString(),
        all_day: input.allDay,
        timezone: input.timezone,
        rrule: rruleFromFrequency(input.recurrence, input.start, input.timezone),
      })
      .select('id')
      .single(),
  );
  try {
    await replaceLinks(input.familyId, row.id, input);
  } catch (e) {
    await supabase.from('events').delete().eq('id', row.id);
    throw e;
  }
  return row.id;
}

/** Edits the whole series (or a single, non-recurring event). */
export async function updateEvent(eventId: string, input: SaveEventInput): Promise<void> {
  must(
    await supabase
      .from('events')
      .update({
        category_id: input.categoryId,
        title: input.title,
        description: input.description,
        location: input.location,
        starts_at: input.start.toISOString(),
        ends_at: input.end.toISOString(),
        all_day: input.allDay,
        timezone: input.timezone,
        rrule: rruleFromFrequency(input.recurrence, input.start, input.timezone),
      })
      .eq('id', eventId),
  );
  await replaceLinks(input.familyId, eventId, input);
  // Edited series drop their per-occurrence overrides only if the timing changed.
}

/** Edits a single occurrence of a recurring event. */
export async function saveOccurrenceOverride(
  familyId: string,
  eventId: string,
  originalStart: Date,
  patch: { title: string; description: string | null; location: string | null; start: Date; end: Date },
) {
  must(
    await supabase.from('event_exceptions').upsert(
      {
        family_id: familyId,
        event_id: eventId,
        original_start: originalStart.toISOString(),
        is_cancelled: false,
        title: patch.title,
        description: patch.description,
        location: patch.location,
        starts_at: patch.start.toISOString(),
        ends_at: patch.end.toISOString(),
      },
      { onConflict: 'event_id,original_start' },
    ),
  );
}

export async function cancelOccurrence(familyId: string, eventId: string, originalStart: Date) {
  must(
    await supabase
      .from('event_exceptions')
      .upsert(
        { family_id: familyId, event_id: eventId, original_start: originalStart.toISOString(), is_cancelled: true },
        { onConflict: 'event_id,original_start' },
      ),
  );
}

export async function deleteEvent(eventId: string) {
  must(await supabase.from('events').update({ deleted_at: new Date().toISOString() }).eq('id', eventId));
}

export function recurrenceFromRrule(rrule: string | null): RecurrenceFrequency {
  if (!rrule) return 'none';
  if (rrule.startsWith('FREQ=DAILY')) return 'daily';
  if (rrule === 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR') return 'weekdays';
  if (rrule.startsWith('FREQ=WEEKLY')) return 'weekly';
  if (rrule.startsWith('FREQ=MONTHLY')) return 'monthly';
  if (rrule.startsWith('FREQ=YEARLY')) return 'yearly';
  return 'none';
}
