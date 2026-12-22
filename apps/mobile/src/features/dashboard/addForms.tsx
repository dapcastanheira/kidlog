import { rruleFromFrequency, type RecurrenceFrequency } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { Avatar, Chip, EmptyState, FieldLabel, Row, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import { recurrenceFromRrule, type EventOccurrence } from '@/features/calendar/api';
import type { Person } from '@/features/calendar/hooks';
import { useTaskCategories } from '@/features/tasks/hooks';
import { addDaysIn, atLocalTime, formatDay, nextHalfHour, sameDayIn } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';
import { AddFormFrame, type AddFormProps } from './AddFormFrame';

/** Saves through one of the tablet's RPCs, refreshes the display and closes the sheet. */
export function useDisplaySave({ familyId, onDone }: Pick<AddFormProps, 'familyId' | 'onDone'>, save: () => Promise<{ error: unknown }>) {
  return useMutation({
    // A retry after a lost reply would add the same thing twice.
    retry: false,
    mutationFn: async () => {
      const { error } = await save();
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.family(familyId) });
      onDone();
    },
  });
}

const optional = (text: string) => text.trim() || undefined;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={spacing.sm}>
      <FieldLabel>{label}</FieldLabel>
      <Row gap={spacing.sm} wrap>
        {children}
      </Row>
    </Stack>
  );
}

function PersonChip({ person: p, selected, onPress }: { person: Person; selected: boolean; onPress: () => void }) {
  return <Chip label={p.name} color={p.color} selected={selected} onPress={onPress} leading={<Avatar name={p.name} color={p.color} size={22} />} />;
}

function SideBySide({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <View style={styles.pair}>
      <View style={{ flex: 1 }}>{children[0]}</View>
      <View style={{ flex: 1 }}>{children[1]}</View>
    </View>
  );
}

function Note({ children }: { children: string }) {
  return (
    <Text variant="small" color={colors.textMuted}>
      {children}
    </Text>
  );
}

/** Start and end next to each other. Moving the start keeps the length. */
function StartEnd({ start, end, tz, showTime = true, onChange }: { start: Date; end: Date; tz: string; showTime?: boolean; onChange: (start: Date, end: Date) => void }) {
  return (
    <SideBySide>
      <DateTimeField label="Starts" value={start} timeZone={tz} showTime={showTime} onChange={(d) => onChange(d, new Date(d.getTime() + Math.max(0, end.getTime() - start.getTime())))} />
      <DateTimeField label="Ends" value={end} timeZone={tz} showTime={showTime} onChange={(d) => onChange(start, d)} />
    </SideBySide>
  );
}

const EVENT_REPEATS: { value: RecurrenceFrequency; label: string }[] = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export function AddEventForm(props: AddFormProps) {
  return <EventForm {...props} />;
}

/** New event, or with `edit` an existing one: the whole event, or one date of a repeating event. */
export function EventForm({ edit, ...props }: AddFormProps & { edit?: { occ: EventOccurrence; scope: 'series' | 'occurrence' } }) {
  const { tz, people, categories } = props;
  const event = edit?.occ.event;
  const oneDate = edit?.scope === 'occurrence';
  const [title, setTitle] = useState((oneDate ? edit?.occ.exception?.title : null) ?? event?.title ?? '');
  const [start, setStart] = useState(() => (oneDate && edit ? edit.occ.start : event ? new Date(event.starts_at) : nextHalfHour(tz)));
  const [end, setEnd] = useState(() => (oneDate && edit ? edit.occ.end : event ? new Date(event.ends_at) : new Date(nextHalfHour(tz).getTime() + 3_600_000)));
  const [allDay, setAllDay] = useState(event?.all_day ?? false);
  const [who, setWho] = useState<string[]>(() => event?.attendees.map((a) => (a.member_id ?? a.child_id) as string) ?? []);
  const [categoryId, setCategoryId] = useState<string | null>(event?.category_id ?? null);
  const [location, setLocation] = useState(event?.location ?? '');
  const originalRepeat = recurrenceFromRrule(event?.rrule ?? null);
  const [repeat, setRepeat] = useState<RecurrenceFrequency>(originalRepeat);

  const save = useDisplaySave(props, async () => {
    if (!title.trim()) throw new Error('Give the event a name');
    let s = start;
    let e = end;
    if (allDay) {
      s = atLocalTime(start, 0, 0, tz);
      e = new Date(atLocalTime(end, 0, 0, tz).getTime() + 86_400_000 - 1000);
    }
    if (e < s) throw new Error('The end must be after the start');
    const times = { p_title: title.trim(), p_starts_at: s.toISOString(), p_ends_at: e.toISOString() };
    if (event && edit && oneDate) {
      return supabase.rpc('dashboard_update_occurrence', { p_event_id: event.id, p_original_start: edit.occ.originalStart.toISOString(), ...times });
    }
    const byId = new Map(people.map((p) => [p.id, p]));
    const fields = {
      ...times,
      p_all_day: allDay,
      p_category_id: categoryId ?? undefined,
      p_member_ids: who.filter((id) => byId.get(id)?.kind === 'member'),
      p_child_ids: who.filter((id) => byId.get(id)?.kind === 'child'),
      p_rrule: rruleFromFrequency(repeat, s, tz) ?? undefined,
    };
    if (!event) return supabase.rpc('dashboard_create_event', fields);
    // An untouched repeat is kept as it was, in case it says more than this form can show.
    if (event.rrule && repeat === originalRepeat && sameDayIn(s, new Date(event.starts_at), tz)) fields.p_rrule = event.rrule;
    return supabase.rpc('dashboard_update_event', { p_event_id: event.id, p_location: optional(location), ...fields });
  });

  return (
    <AddFormFrame title={!edit ? 'New event' : oneDate ? 'Edit this date' : event?.rrule ? 'Edit all dates' : 'Edit event'} onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      <TextField placeholder="What's happening?" value={title} onChangeText={setTitle} style={styles.title} maxLength={140} returnKeyType="done" />
      {oneDate ? null : (
        <Field label="Who is it for?">
          {people.map((p) => (
            <PersonChip key={p.id} person={p} selected={who.includes(p.id)} onPress={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])} />
          ))}
        </Field>
      )}
      {oneDate ? null : <SwitchRow label="All day" value={allDay} onChange={setAllDay} />}
      <StartEnd
        start={start}
        end={end}
        tz={tz}
        showTime={!allDay}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
      />
      {oneDate ? (
        <Note>Only this date changes. The other dates stay the same.</Note>
      ) : (
        <Field label="Category">
          {categories
            .filter((c) => !c.is_health)
            .map((c) => (
              <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? null : c.id)} />
            ))}
        </Field>
      )}
      {!edit ? <SwitchRow label="Repeat every week" value={repeat === 'weekly'} onChange={(on) => setRepeat(on ? 'weekly' : 'none')} /> : null}
      {edit && !oneDate ? (
        <>
          <Field label="Repeats">
            {EVENT_REPEATS.map((r) => (
              <Chip key={r.value} label={r.label} selected={repeat === r.value} onPress={() => setRepeat(r.value)} />
            ))}
          </Field>
          <TextField label="Location" placeholder="Optional" value={location} onChangeText={setLocation} maxLength={300} />
          <Note>Notes and reminders stay as they are. Change those on a parent's phone.</Note>
        </>
      ) : null}
    </AddFormFrame>
  );
}

/** The display can't read an appointment's details, so it only offers the time. */
export function MoveAppointmentForm({ occ, ...props }: AddFormProps & { occ: EventOccurrence }) {
  const [start, setStart] = useState(occ.start);
  const [end, setEnd] = useState(occ.end);
  const save = useDisplaySave(props, async () => {
    if (end < start) throw new Error('The end must be after the start');
    return supabase.rpc('dashboard_move_appointment', { p_event_id: occ.event.id, p_starts_at: start.toISOString(), p_ends_at: end.toISOString() });
  });
  return (
    <AddFormFrame title="Change appointment time" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      <StartEnd
        start={start}
        end={end}
        tz={props.tz}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
      />
      <Note>Doctor, address and notes are private. Change those on a parent's phone.</Note>
    </AddFormFrame>
  );
}

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
] as const;

const REPEATS = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
] as const;

export function AddTaskForm(props: AddFormProps) {
  const { familyId, tz, people } = props;
  const categories = useTaskCategories(familyId);
  const children = people.filter((p) => p.kind === 'child');
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [due, setDue] = useState<Date | null>(null);
  const [repeat, setRepeat] = useState<(typeof REPEATS)[number]['value']>('none');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('normal');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const save = useDisplaySave(props, async () => {
    if (!title.trim()) throw new Error('Give the task a name');
    return supabase.rpc('dashboard_create_task', {
      p_title: title.trim(),
      p_description: optional(notes),
      p_category_id: categoryId ?? undefined,
      p_child_id: childId ?? undefined,
      p_priority: priority,
      p_due_at: due?.toISOString(),
      p_rrule: due ? (rruleFromFrequency(repeat, due, tz) ?? undefined) : undefined,
      p_member_ids: assignee ? [assignee] : [],
    });
  });
  const dueIn = (days: number) => atLocalTime(addDaysIn(new Date(), days, tz), 18, 0, tz);

  return (
    <AddFormFrame title="New task" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      <TextField placeholder="What needs doing?" value={title} onChangeText={setTitle} style={styles.title} maxLength={140} returnKeyType="done" />
      <Field label="Who's on it?">
        <Chip label="Anyone" selected={!assignee} onPress={() => setAssignee(null)} />
        {people
          .filter((p) => p.kind === 'member')
          .map((p) => (
            <PersonChip key={p.id} person={p} selected={assignee === p.id} onPress={() => setAssignee(p.id)} />
          ))}
      </Field>
      <Field label="Due">
        <Chip label="No date" selected={!due} onPress={() => setDue(null)} />
        {[
          { label: 'Today', days: 0 },
          { label: 'Tomorrow', days: 1 },
          { label: 'In a week', days: 7 },
        ].map((d) => (
          <Chip key={d.label} label={d.label} selected={due?.getTime() === dueIn(d.days).getTime()} onPress={() => setDue(dueIn(d.days))} />
        ))}
      </Field>
      {due ? (
        <>
          <DateTimeField label="Due by" value={due} timeZone={tz} onChange={setDue} />
          <Field label="Repeats">
            {REPEATS.map((r) => (
              <Chip key={r.value} label={r.label} selected={repeat === r.value} onPress={() => setRepeat(r.value)} />
            ))}
          </Field>
        </>
      ) : null}
      <Field label="Priority">
        {PRIORITIES.map((p) => (
          <Chip key={p.value} label={p.label} selected={priority === p.value} onPress={() => setPriority(p.value)} />
        ))}
      </Field>
      <Field label="Category">
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? null : c.id)} />
        ))}
      </Field>
      {children.length ? (
        <Field label="About a child? (optional)">
          {children.map((p) => (
            <PersonChip key={p.id} person={p} selected={childId === p.id} onPress={() => setChildId(childId === p.id ? null : p.id)} />
          ))}
        </Field>
      ) : null}
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={4000} />
    </AddFormFrame>
  );
}

/** Health entries belong to a child: preselects an only child, or null when there is none yet. */
function useChildChoice(people: Person[]) {
  const children = people.filter((p) => p.kind === 'child');
  const [picked, setPicked] = useState<string | null>(null);
  const childId = picked ?? (children.length === 1 ? (children[0]?.id ?? null) : null);
  const field = (
    <Field label="For">
      {children.map((p) => (
        <PersonChip key={p.id} person={p} selected={childId === p.id} onPress={() => setPicked(p.id)} />
      ))}
    </Field>
  );
  return { childId, field, none: children.length === 0 };
}

function NoChildYet({ title, onDone }: { title: string; onDone: () => void }) {
  return (
    <AddFormFrame title={title} saveLabel="Close" onSave={onDone}>
      <EmptyState title="No child added yet" message="Add your child from a parent's phone first." />
    </AddFormFrame>
  );
}

export function AddAppointmentForm(props: AddFormProps) {
  const { tz, people } = props;
  const child = useChildChoice(people);
  const [start, setStart] = useState(() => nextHalfHour(tz));
  const [end, setEnd] = useState(() => new Date(nextHalfHour(tz).getTime() + 30 * 60_000));
  const [doctor, setDoctor] = useState('');
  const [facility, setFacility] = useState('');
  const [address, setAddress] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const save = useDisplaySave(props, async () => {
    if (!child.childId) throw new Error('Choose which child the appointment is for');
    if (end < start) throw new Error('The end must be after the start');
    return supabase.rpc('dashboard_create_appointment', {
      p_child_id: child.childId,
      p_starts_at: start.toISOString(),
      p_ends_at: end.toISOString(),
      p_doctor_name: optional(doctor),
      p_facility: optional(facility),
      p_address: optional(address),
      p_reason: optional(reason),
      p_notes: optional(notes),
    });
  });

  if (child.none) return <NoChildYet title="Doctor appointment" onDone={props.onDone} />;
  return (
    <AddFormFrame title="Doctor appointment" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      {child.field}
      <StartEnd
        start={start}
        end={end}
        tz={tz}
        onChange={(s, e) => {
          setStart(s);
          setEnd(e);
        }}
      />
      <SideBySide>
        <TextField label="Doctor" placeholder="Dr. Costa" value={doctor} onChangeText={setDoctor} maxLength={120} />
        <TextField label="Clinic or hospital" value={facility} onChangeText={setFacility} maxLength={120} />
      </SideBySide>
      <SideBySide>
        <TextField label="Address" value={address} onChangeText={setAddress} maxLength={300} />
        <TextField label="Reason" placeholder="Check-up, follow-up…" value={reason} onChangeText={setReason} maxLength={300} />
      </SideBySide>
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={4000} />
      <Note>This display only shows "Doctor appointment" with the child's name and time. The rest can be read on the parents' phones. Reminders go out 1 day and 1 hour before.</Note>
    </AddFormFrame>
  );
}

export function AddVaccinationForm(props: AddFormProps) {
  const { tz, people } = props;
  const child = useChildChoice(people);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [provider, setProvider] = useState('');
  const [given, setGiven] = useState<Date | null>(() => new Date());
  const [nextDue, setNextDue] = useState<Date | null>(null);
  // KIDLOG never suggests a date, so the parent has to pick one.
  const [nextDuePicked, setNextDuePicked] = useState(false);
  const [reminder, setReminder] = useState(true);
  const [notes, setNotes] = useState('');
  const isoDay = (d: Date | null) => (d ? formatDay(d, tz, 'yyyy-MM-dd') : undefined);

  const save = useDisplaySave(props, async () => {
    if (!child.childId) throw new Error('Choose which child this is for');
    if (!name.trim()) throw new Error('Enter the vaccine name');
    if (!given && !nextDue) throw new Error('Add the date given or the next due date');
    if (nextDue && !nextDuePicked) throw new Error('Choose the date the next dose is due');
    if (dose && (Number(dose) < 1 || Number(dose) > 20)) throw new Error('The dose number must be between 1 and 20');
    return supabase.rpc('dashboard_create_vaccination', {
      p_child_id: child.childId,
      p_vaccine_name: name.trim(),
      p_dose_number: dose ? Number(dose) : undefined,
      p_administered_on: isoDay(given),
      p_next_due_on: isoDay(nextDue),
      p_provider_name: optional(provider),
      p_notes: optional(notes),
      p_create_reminder: reminder,
    });
  });

  if (child.none) return <NoChildYet title="Vaccination" onDone={props.onDone} />;
  return (
    <AddFormFrame title="Vaccination" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      {child.field}
      <TextField label="Vaccine" placeholder="As written in the vaccination booklet" value={name} onChangeText={setName} maxLength={120} />
      <SideBySide>
        <TextField label="Dose number (optional)" value={dose} onChangeText={(t) => setDose(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" />
        <TextField label="Given by (optional)" value={provider} onChangeText={setProvider} maxLength={120} />
      </SideBySide>
      <SideBySide>
        <Stack gap={spacing.sm}>
          <SwitchRow label="Already given" value={Boolean(given)} onChange={(on) => setGiven(on ? new Date() : null)} />
          {given ? <DateTimeField label="Date given" value={given} timeZone={tz} showTime={false} onChange={setGiven} /> : null}
        </Stack>
        <Stack gap={spacing.sm}>
          <SwitchRow
            label="Next dose is due"
            value={Boolean(nextDue)}
            onChange={(on) => {
              setNextDue(on ? new Date() : null);
              setNextDuePicked(false);
            }}
          />
          {nextDue ? (
            <DateTimeField
              label="Next due"
              value={nextDue}
              timeZone={tz}
              showTime={false}
              onChange={(d) => {
                setNextDue(d);
                setNextDuePicked(true);
              }}
            />
          ) : null}
        </Stack>
      </SideBySide>
      {nextDue ? (
        <SwitchRow label="Add a reminder to the calendar" description="All-day reminder on the due date, with alerts a week and a day before." value={reminder} onChange={setReminder} />
      ) : null}
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={4000} />
      <Note>The vaccine and notes can be read on the parents' phones only. KIDLOG doesn't suggest vaccination dates: enter the ones your doctor gives you.</Note>
    </AddFormFrame>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, minHeight: 60 },
  pair: { flexDirection: 'row', gap: spacing.lg },
});
