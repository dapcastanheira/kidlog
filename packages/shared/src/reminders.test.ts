import { describe, expect, it } from 'vitest';
import { describeLead, planReminders, quietUntil, type ReminderCandidates } from './reminders';

const FAMILY = 'fam-1';
const prefs = { event_reminders: true, task_reminders: true, health_reminders: true, overdue_reminders: true };
const dad = { family_id: FAMILY, user_id: 'u-dad', member_id: 'm-dad', prefs };
const mum = { family_id: FAMILY, user_id: 'u-mum', member_id: 'm-mum', prefs: { ...prefs, health_reminders: false } };

function base(overrides: Partial<ReminderCandidates> = {}): ReminderCandidates {
  return {
    family_timezones: { [FAMILY]: 'Europe/Lisbon' },
    events: [],
    exceptions: [],
    tasks: [],
    recipients: [dad, mum],
    ...overrides,
  };
}

// Weekly swimming on Wednesdays 17:00 Lisbon, starting before the DST change.
const swimming = {
  id: 'ev-swim',
  family_id: FAMILY,
  title: 'Swimming lesson',
  starts_at: '2026-03-18T17:00:00Z', // 17:00 WET
  ends_at: '2026-03-18T18:00:00Z',
  all_day: false,
  timezone: 'Europe/Lisbon',
  rrule: 'FREQ=WEEKLY;BYDAY=WE',
  is_health: false,
  reminders: [30],
};

describe('planReminders', () => {
  it('fires a recurring reminder at local wall-clock time after DST', () => {
    // 1 April 2026 is after the switch to WEST (UTC+1): 17:00 local = 16:00Z.
    const now = new Date('2026-04-01T15:30:00Z');
    const drafts = planReminders(base({ events: [swimming] }), now);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({
      kind: 'event',
      title: 'Swimming lesson in 30 min',
      body: 'Today 17:00',
      data: { url: '/event/ev-swim' },
    });
    expect(drafts.map((d) => d.dedupe_key)).toContain('rem:ev-swim:2026-04-01T16:00:00.000Z:30:u-dad');
  });

  it('sends nothing outside the window and is stable across runs', () => {
    const early = planReminders(base({ events: [swimming] }), new Date('2026-04-01T15:00:00Z'));
    expect(early).toHaveLength(0);
    const a = planReminders(base({ events: [swimming] }), new Date('2026-04-01T15:30:00Z'));
    const b = planReminders(base({ events: [swimming] }), new Date('2026-04-01T15:35:00Z'));
    expect(b.map((d) => d.dedupe_key)).toEqual(a.map((d) => d.dedupe_key));
  });

  it('skips cancelled occurrences and uses moved times', () => {
    const cancelled = { event_id: 'ev-swim', original_start: '2026-04-01T16:00:00Z', is_cancelled: true };
    expect(
      planReminders(base({ events: [swimming], exceptions: [cancelled] }), new Date('2026-04-01T15:30:00Z')),
    ).toHaveLength(0);

    const moved = {
      event_id: 'ev-swim',
      original_start: '2026-04-01T16:00:00Z',
      is_cancelled: false,
      starts_at: '2026-04-01T17:00:00Z',
      ends_at: '2026-04-01T18:00:00Z',
    };
    const drafts = planReminders(base({ events: [swimming], exceptions: [moved] }), new Date('2026-04-01T16:30:00Z'));
    expect(drafts).toHaveLength(2);
    expect(drafts[0]!.body).toBe('Today 18:00');
  });

  it('respects per-person preferences for health reminders', () => {
    const doctor = {
      ...swimming,
      id: 'ev-doc',
      title: 'Doctor appointment · Lea',
      rrule: null,
      starts_at: '2026-04-02T09:00:00Z',
      ends_at: '2026-04-02T09:30:00Z',
      is_health: true,
      reminders: [1440],
    };
    const drafts = planReminders(base({ events: [doctor] }), new Date('2026-04-01T09:00:00Z'));
    expect(drafts.map((d) => d.user_id)).toEqual(['u-dad']);
    expect(drafts[0]).toMatchObject({ kind: 'health', title: 'Doctor appointment · Lea in 1 day', body: 'Tomorrow 10:00' });
  });

  it('reminds task assignees before and at the due time', () => {
    const task = {
      id: 't-1',
      family_id: FAMILY,
      title: 'Pay school trip',
      due_at: '2026-04-01T18:00:00Z',
      reminder_minutes_before: 60,
      assignee_member_ids: ['m-mum'],
    };
    const before = planReminders(base({ tasks: [task] }), new Date('2026-04-01T17:00:00Z'));
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject({ user_id: 'u-mum', kind: 'task', title: 'Pay school trip is due in 1 hour' });
    const due = planReminders(base({ tasks: [task] }), new Date('2026-04-01T18:00:30Z'));
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ kind: 'overdue', dedupe_key: 'due:t-1:2026-04-01T18:00:00Z:u-mum' });
  });
});

describe('quietUntil', () => {
  it('handles windows that cross midnight', () => {
    const tz = 'Europe/Prague';
    // 23:30 Prague (UTC+1 in winter) is inside 22:00–07:00; ends 07:00 next day.
    expect(quietUntil(new Date('2026-12-19T22:30:00Z'), '22:00', '07:00', tz)?.toISOString()).toBe(
      '2026-12-20T06:00:00.000Z',
    );
    // 05:00 Prague, same window, ends 07:00 the same day.
    expect(quietUntil(new Date('2026-12-20T04:00:00Z'), '22:00', '07:00', tz)?.toISOString()).toBe(
      '2026-12-20T06:00:00.000Z',
    );
    expect(quietUntil(new Date('2026-12-20T12:00:00Z'), '22:00', '07:00', tz)).toBeNull();
    expect(quietUntil(new Date('2026-12-20T12:00:00Z'), null, null, tz)).toBeNull();
  });
});

describe('describeLead', () => {
  it('reads naturally', () => {
    expect(describeLead(15)).toBe('in 15 min');
    expect(describeLead(120)).toBe('in 2 hours');
    expect(describeLead(90)).toBe('in 1 h 30 min');
    expect(describeLead(2880)).toBe('in 2 days');
  });
});
