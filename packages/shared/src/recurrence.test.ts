import { describe, expect, it } from 'vitest';
import { expandOccurrences, rruleFromFrequency, type RecurringSource } from './recurrence';

const swimming: RecurringSource & { title: string } = {
  id: 'swim',
  title: 'Swimming',
  // Wednesday 4 March 2026, 16:00 Lisbon (UTC+0 in winter)
  starts_at: '2026-03-04T16:00:00Z',
  ends_at: '2026-03-04T17:00:00Z',
  all_day: false,
  timezone: 'Europe/Lisbon',
  rrule: 'FREQ=WEEKLY;BYDAY=WE',
};

describe('expandOccurrences', () => {
  it('returns a single event once when it overlaps the range', () => {
    const single = { ...swimming, id: 'one', rrule: null };
    const out = expandOccurrences([single], new Date('2026-03-04T00:00:00Z'), new Date('2026-03-05T00:00:00Z'));
    expect(out).toHaveLength(1);
    expect(out[0]?.isRecurring).toBe(false);
  });

  it('keeps local wall-clock time across the DST change', () => {
    // Portugal moves to summer time on 29 March 2026.
    const out = expandOccurrences([swimming], new Date('2026-03-20T00:00:00Z'), new Date('2026-04-10T00:00:00Z'));
    expect(out.map((o) => o.start.toISOString())).toEqual([
      '2026-03-25T16:00:00.000Z', // 16:00 WET
      '2026-04-01T15:00:00.000Z', // 16:00 WEST
      '2026-04-08T15:00:00.000Z',
    ]);
    expect(out.every((o) => o.end.getTime() - o.start.getTime() === 3_600_000)).toBe(true);
  });

  it('applies a cancelled occurrence', () => {
    const out = expandOccurrences(
      [swimming],
      new Date('2026-03-01T00:00:00Z'),
      new Date('2026-03-19T00:00:00Z'),
      [{ event_id: 'swim', original_start: '2026-03-11T16:00:00Z', is_cancelled: true }],
    );
    expect(out.map((o) => o.start.toISOString())).toEqual(['2026-03-04T16:00:00.000Z', '2026-03-18T16:00:00.000Z']);
  });

  it('moves one occurrence without touching the series', () => {
    const out = expandOccurrences(
      [swimming],
      new Date('2026-03-01T00:00:00Z'),
      new Date('2026-03-19T00:00:00Z'),
      [
        {
          event_id: 'swim',
          original_start: '2026-03-11T16:00:00Z',
          is_cancelled: false,
          starts_at: '2026-03-12T17:00:00Z',
          ends_at: '2026-03-12T18:00:00Z',
          title: 'Swimming (moved)',
        },
      ],
    );
    expect(out).toHaveLength(3);
    const moved = out.find((o) => o.exception);
    expect(moved?.start.toISOString()).toBe('2026-03-12T17:00:00.000Z');
    expect(moved?.originalStart.toISOString()).toBe('2026-03-11T16:00:00.000Z');
  });

  it('expands weekday kindergarten in Berlin', () => {
    const kita = {
      id: 'kita',
      starts_at: '2026-12-21T07:30:00Z', // Monday 08:30 CET
      ends_at: '2026-12-21T15:00:00Z',
      all_day: false,
      timezone: 'Europe/Berlin',
      rrule: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    };
    const out = expandOccurrences([kita], new Date('2026-12-21T00:00:00Z'), new Date('2026-12-28T00:00:00Z'));
    expect(out).toHaveLength(5);
  });

  it('honours recurrence_until', () => {
    const limited = { ...swimming, recurrence_until: '2026-03-12T00:00:00Z' };
    const out = expandOccurrences([limited], new Date('2026-03-01T00:00:00Z'), new Date('2026-04-01T00:00:00Z'));
    expect(out).toHaveLength(2);
  });

  it('includes a long event that started before the range', () => {
    const trip = { ...swimming, id: 'trip', rrule: null, starts_at: '2026-03-01T10:00:00Z', ends_at: '2026-03-05T10:00:00Z' };
    const out = expandOccurrences([trip], new Date('2026-03-03T00:00:00Z'), new Date('2026-03-04T00:00:00Z'));
    expect(out).toHaveLength(1);
  });
});

describe('rruleFromFrequency', () => {
  it('builds weekly rules on the local weekday', () => {
    // 23:30 UTC on Tuesday is already Wednesday in Berlin.
    expect(rruleFromFrequency('weekly', new Date('2026-12-22T23:30:00Z'), 'Europe/Berlin')).toBe('FREQ=WEEKLY;BYDAY=WE');
  });
  it('builds birthday rules', () => {
    expect(rruleFromFrequency('yearly', new Date('2026-05-09T10:00:00Z'), 'Europe/Lisbon')).toBe(
      'FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=9',
    );
  });
  it('returns null for no repeat', () => {
    expect(rruleFromFrequency('none', new Date(), 'Europe/Lisbon')).toBeNull();
  });
});
