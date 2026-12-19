import { REMINDER_PRESETS } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { DateTimeField } from '@/components/DateTimeField';
import { FormSheet } from '@/components/FormSheet';
import { Avatar, Card, Chip, EmptyState, FieldLabel, FormError, LoadingState, Row, Stack, Text, TextField } from '@/components/ui';
import { useChildren } from '@/features/children/hooks';
import { useFamily } from '@/features/family/hooks';
import { nextHalfHour } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

export default function AppointmentForm() {
  const params = useLocalSearchParams<{ id?: string; childId?: string }>();
  const { family } = useFamily();
  const tz = family.timezone;
  const children = useChildren(family.id);

  const existing = useQuery({
    queryKey: ['family', family.id, 'health', 'appointment', params.id],
    enabled: Boolean(params.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('medical_appointments')
        .select('*, event:events(starts_at, ends_at, reminders:event_reminders(minutes_before))')
        .eq('id', params.id as string)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const initialStart = nextHalfHour(tz);
  const [childId, setChildId] = useState<string | null>(params.childId ?? null);
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(new Date(initialStart.getTime() + 30 * 60_000));
  const [doctor, setDoctor] = useState('');
  const [facility, setFacility] = useState('');
  const [address, setAddress] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [reminders, setReminders] = useState<number[]>([1440, 60]);

  useEffect(() => {
    if (!childId && children.data?.length === 1) setChildId(children.data[0]?.id ?? null);
  }, [children.data, childId]);

  useEffect(() => {
    const a = existing.data;
    if (!a) return;
    setChildId(a.child_id);
    if (a.event) {
      setStart(new Date(a.event.starts_at));
      setEnd(new Date(a.event.ends_at));
      setReminders(a.event.reminders.map((r) => r.minutes_before));
    }
    setDoctor(a.doctor_name ?? '');
    setFacility(a.facility ?? '');
    setAddress(a.address ?? '');
    setReason(a.reason ?? '');
    setNotes(a.notes ?? '');
    setFollowUp(a.follow_up_on ?? '');
  }, [existing.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!childId) throw new Error('Choose which child the appointment is for');
      if (end < start) throw new Error('End must be after start');
      if (followUp && !/^\d{4}-\d{2}-\d{2}$/.test(followUp)) throw new Error('Use the format 2027-01-31 for the follow-up date');
      const { error } = await supabase.rpc('save_medical_appointment', {
        p_family_id: family.id,
        p_child_id: childId,
        p_starts_at: start.toISOString(),
        p_ends_at: end.toISOString(),
        p_timezone: tz,
        p_doctor_name: doctor.trim() || undefined,
        p_facility: facility.trim() || undefined,
        p_address: address.trim() || undefined,
        p_reason: reason.trim() || undefined,
        p_notes: notes.trim() || undefined,
        p_follow_up_on: followUp || undefined,
        p_reminder_minutes: reminders,
        p_appointment_id: params.id,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.family(family.id) });
      router.back();
    },
  });

  if (params.id && existing.isLoading) return <LoadingState />;
  if (!children.isLoading && (children.data ?? []).length === 0) {
    return (
      <FormSheet title="Doctor appointment" onSave={() => router.replace('/child/new')} saveLabel="Add a child">
        <EmptyState title="Add a child first" message="Appointments belong to a child's profile." />
      </FormSheet>
    );
  }

  return (
    <FormSheet title={params.id ? 'Edit appointment' : 'Doctor appointment'} onSave={() => save.mutate()} saving={save.isPending}>
      <Stack gap={spacing.sm}>
        <FieldLabel>For</FieldLabel>
        <Row gap={spacing.sm} wrap>
          {(children.data ?? []).map((c) => (
            <Chip key={c.id} label={c.first_name} color={c.color} selected={childId === c.id} onPress={() => setChildId(c.id)} leading={<Avatar name={c.first_name} color={c.color} size={20} />} />
          ))}
        </Row>
      </Stack>
      <DateTimeField
        label="When"
        value={start}
        timeZone={tz}
        onChange={(d) => {
          setEnd(new Date(d.getTime() + (end.getTime() - start.getTime())));
          setStart(d);
        }}
      />
      <DateTimeField label="Until" value={end} timeZone={tz} onChange={setEnd} />
      <TextField label="Doctor" placeholder="Dr. Costa" value={doctor} onChangeText={setDoctor} />
      <TextField label="Clinic or hospital" value={facility} onChangeText={setFacility} />
      <TextField label="Address" value={address} onChangeText={setAddress} />
      <TextField label="Reason" placeholder="Check-up, follow-up…" value={reason} onChangeText={setReason} />
      <Stack gap={spacing.sm}>
        <FieldLabel>Reminders</FieldLabel>
        <Row gap={spacing.sm} wrap>
          {REMINDER_PRESETS.map((r) => {
            const on = reminders.includes(r.minutes);
            return <Chip key={r.minutes} label={r.label} selected={on} onPress={() => setReminders(on ? reminders.filter((m) => m !== r.minutes) : [...reminders, r.minutes])} />;
          })}
        </Row>
      </Stack>
      <TextField label="Follow-up date (optional)" placeholder="YYYY-MM-DD" value={followUp} onChangeText={setFollowUp} maxLength={10} />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Card tone="muted">
        <Text variant="small" color={colors.textMuted}>
          The family calendar shows "Doctor appointment" with the child's name and time. Doctor, reason and notes are visible to parents only.
        </Text>
      </Card>
      <FormError error={save.error} />
    </FormSheet>
  );
}
