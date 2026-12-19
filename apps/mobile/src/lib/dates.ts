import { TZDate } from '@date-fns/tz';
import { addDays, format, isSameDay, startOfDay, startOfWeek } from 'date-fns';

/**
 * All dates on screen are shown in the family's home time zone, so both
 * parents and the tablet agree even if a phone is abroad.
 */
export function inZone(date: Date | string, timeZone: string): TZDate {
  return new TZDate(new Date(date).getTime(), timeZone);
}

export function formatTime(date: Date | string, timeZone: string) {
  return format(inZone(date, timeZone), 'HH:mm');
}

export function formatDay(date: Date | string, timeZone: string, pattern = 'EEEE d MMMM') {
  return format(inZone(date, timeZone), pattern);
}

export function startOfDayIn(date: Date, timeZone: string): Date {
  return new Date(startOfDay(inZone(date, timeZone)).getTime());
}

export function startOfWeekIn(date: Date, timeZone: string): Date {
  return new Date(startOfWeek(inZone(date, timeZone), { weekStartsOn: 1 }).getTime());
}

export function addDaysIn(date: Date, days: number, timeZone: string): Date {
  return new Date(addDays(inZone(date, timeZone), days).getTime());
}

export function sameDayIn(a: Date, b: Date, timeZone: string) {
  return isSameDay(inZone(a, timeZone), inZone(b, timeZone));
}

export function relativeDayLabel(date: Date, timeZone: string, now = new Date()) {
  if (sameDayIn(date, now, timeZone)) return 'Today';
  if (sameDayIn(date, addDaysIn(now, 1, timeZone), timeZone)) return 'Tomorrow';
  return formatDay(date, timeZone, 'EEE d MMM');
}

export function greeting(timeZone: string, now = new Date()) {
  const h = inZone(now, timeZone).getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Builds a Date for a wall-clock time on a given local day in a zone. */
export function atLocalTime(day: Date, hours: number, minutes: number, timeZone: string): Date {
  const local = inZone(day, timeZone);
  return new Date(
    new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), hours, minutes, 0, timeZone).getTime(),
  );
}

/** Next half hour from now, a sensible default start for new events. */
export function nextHalfHour(timeZone: string, now = new Date()): Date {
  const local = inZone(now, timeZone);
  const m = local.getMinutes();
  const add = m < 30 ? 30 - m : 60 - m;
  return atLocalTime(now, local.getHours(), local.getMinutes() + add, timeZone);
}
