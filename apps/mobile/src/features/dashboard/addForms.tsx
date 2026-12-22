import { childSchema, memberColorChoices, rruleFromFrequency } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { Avatar, Chip, ColorPicker, EmptyState, FieldLabel, Row, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import type { Person } from '@/features/calendar/hooks';
import { useTaskCategories } from '@/features/tasks/hooks';
import { addDaysIn, atLocalTime, formatDay, nextHalfHour } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';
import { AddFormFrame, type AddFormProps } from './AddFormFrame';

/** Saves through one of the tablet's create-only RPCs, refreshes the display and closes the sheet. */
function useAdd({ familyId, onDone }: AddFormProps, create: () => Promise<{ error: unknown }>) {
  return useMutation({
    // A retry after a lost reply would add the same thing twice.
    retry: false,
    mutationFn: async () => {
      const { error } = await create();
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

export function AddEventForm(props: AddFormProps) {
  const { tz, people, categories } = props;
  const [title, setTitle] = useState('');
  const [start, setStart] = useState(() => nextHalfHour(tz));
  const [end, setEnd] = useState(() => new Date(nextHalfHour(tz).getTime() + 3_600_000));
  const [allDay, setAllDay] = useState(false);
  const [who, setWho] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [weekly, setWeekly] = useState(false);

  const save = useAdd(props, async () => {
    if (!title.trim()) throw new Error('Give the event a name');
    let s = start;
    let e = end;
    if (allDay) {
      s = atLocalTime(start, 0, 0, tz);
      e = new Date(atLocalTime(end, 0, 0, tz).getTime() + 86_400_000 - 1000);
    }
    if (e < s) throw new Error('The end must be after the start');
    const byId = new Map(people.map((p) => [p.id, p]));
    return supabase.rpc('dashboard_create_event', {
      p_title: title.trim(),
      p_starts_at: s.toISOString(),
      p_ends_at: e.toISOString(),
      p_all_day: allDay,
      p_category_id: categoryId ?? undefined,
      p_member_ids: who.filter((id) => byId.get(id)?.kind === 'member'),
      p_child_ids: who.filter((id) => byId.get(id)?.kind === 'child'),
      p_rrule: weekly ? (rruleFromFrequency('weekly', s, tz) ?? undefined) : undefined,
    });
  });

  return (
    <AddFormFrame title="New event" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      <TextField placeholder="What's happening?" value={title} onChangeText={setTitle} style={styles.title} maxLength={140} returnKeyType="done" />
      <Field label="Who is it for?">
        {people.map((p) => (
          <PersonChip key={p.id} person={p} selected={who.includes(p.id)} onPress={() => setWho(who.includes(p.id) ? who.filter((x) => x !== p.id) : [...who, p.id])} />
        ))}
      </Field>
      <SwitchRow label="All day" value={allDay} onChange={setAllDay} />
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
      <Field label="Category">
        {categories
          .filter((c) => !c.is_health)
          .map((c) => (
            <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? null : c.id)} />
          ))}
      </Field>
      <SwitchRow label="Repeat every week" value={weekly} onChange={setWeekly} />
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

  const save = useAdd(props, async () => {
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

function NoChildYet({ title, message, onAddChild }: { title: string; message: string; onAddChild: () => void }) {
  return (
    <AddFormFrame title={title} saveLabel="Add a child" onSave={onAddChild}>
      <EmptyState title="Add a child first" message={message} />
    </AddFormFrame>
  );
}

export function AddAppointmentForm(props: AddFormProps) {
  const { tz, people, onAddChild } = props;
  const child = useChildChoice(people);
  const [start, setStart] = useState(() => nextHalfHour(tz));
  const [end, setEnd] = useState(() => new Date(nextHalfHour(tz).getTime() + 30 * 60_000));
  const [doctor, setDoctor] = useState('');
  const [facility, setFacility] = useState('');
  const [address, setAddress] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const save = useAdd(props, async () => {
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

  if (child.none) return <NoChildYet title="Doctor appointment" message="Appointments belong to a child's profile." onAddChild={onAddChild} />;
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
  const { tz, people, onAddChild } = props;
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

  const save = useAdd(props, async () => {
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

  if (child.none) return <NoChildYet title="Vaccination" message="Vaccination records belong to a child's profile." onAddChild={onAddChild} />;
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

export function AddChildForm(props: AddFormProps) {
  const childCount = props.people.filter((p) => p.kind === 'child').length;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [color, setColor] = useState<string>(memberColorChoices[(2 + childCount) % memberColorChoices.length]?.value ?? '#F2C9B8');

  const save = useAdd(props, async () => {
    if (!firstName.trim()) throw new Error('Enter the first name');
    const dateOfBirth = birthday.trim() || null;
    if (!childSchema.shape.dateOfBirth.safeParse(dateOfBirth).success) throw new Error('Use the format 2022-03-14 for the date of birth');
    return supabase.rpc('dashboard_create_child', {
      p_first_name: firstName.trim(),
      p_last_name: optional(lastName),
      p_date_of_birth: dateOfBirth ?? undefined,
      p_color: color,
    });
  });

  return (
    <AddFormFrame title="Add a child" onSave={() => save.mutate()} saving={save.isPending} error={save.error}>
      <SideBySide>
        <TextField label="First name" value={firstName} onChangeText={setFirstName} maxLength={60} />
        <TextField label="Last name (optional)" value={lastName} onChangeText={setLastName} maxLength={60} />
      </SideBySide>
      <TextField label="Date of birth (optional)" placeholder="YYYY-MM-DD" value={birthday} onChangeText={setBirthday} keyboardType="numbers-and-punctuation" maxLength={10} />
      <Stack gap={spacing.sm}>
        <FieldLabel>Colour on the calendar</FieldLabel>
        <ColorPicker value={color} onChange={setColor} />
      </Stack>
      <Note>Photo, notes and important information can be added from a parent's phone.</Note>
    </AddFormFrame>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, minHeight: 60 },
  pair: { flexDirection: 'row', gap: spacing.lg },
});
