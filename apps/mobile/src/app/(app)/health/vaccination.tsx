import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FormSheet } from '@/components/FormSheet';
import { Avatar, Card, Chip, EmptyState, FieldLabel, FormError, LoadingState, Row, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import { useChildren } from '@/features/children/hooks';
import { useFamily } from '@/features/family/hooks';
import { formatDay } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function VaccinationForm() {
  const params = useLocalSearchParams<{ id?: string; childId?: string }>();
  const { family } = useFamily();
  const children = useChildren(family.id);
  const existing = useQuery({
    queryKey: ['family', family.id, 'health', 'vaccination', params.id],
    enabled: Boolean(params.id),
    queryFn: async () => {
      const { data, error } = await supabase.from('vaccinations').select('*').eq('id', params.id as string).single();
      if (error) throw error;
      return data;
    },
  });

  const [childId, setChildId] = useState<string | null>(params.childId ?? null);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [given, setGiven] = useState(formatDay(new Date(), family.timezone, 'yyyy-MM-dd'));
  const [nextDue, setNextDue] = useState('');
  const [provider, setProvider] = useState('');
  const [notes, setNotes] = useState('');
  const [reminder, setReminder] = useState(true);

  useEffect(() => {
    if (!childId && children.data?.length === 1) setChildId(children.data[0]?.id ?? null);
  }, [children.data, childId]);

  useEffect(() => {
    const v = existing.data;
    if (!v) return;
    setChildId(v.child_id);
    setName(v.vaccine_name);
    setDose(v.dose_number ? String(v.dose_number) : '');
    setGiven(v.administered_on ?? '');
    setNextDue(v.next_due_on ?? '');
    setProvider(v.provider_name ?? '');
    setNotes(v.notes ?? '');
    setReminder(Boolean(v.reminder_event_id) || !v.next_due_on);
  }, [existing.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!childId) throw new Error('Choose which child this is for');
      if (!name.trim()) throw new Error('Enter the vaccine name');
      if (given && !DATE.test(given)) throw new Error('Use the format 2026-12-19 for the date given');
      if (nextDue && !DATE.test(nextDue)) throw new Error('Use the format 2027-02-01 for the next due date');
      if (!given && !nextDue) throw new Error('Add the date given or the next due date');
      const { error } = await supabase.rpc('save_vaccination', {
        p_family_id: family.id,
        p_child_id: childId,
        p_vaccine_name: name.trim(),
        p_dose_number: dose ? Number(dose) : undefined,
        p_administered_on: given || undefined,
        p_next_due_on: nextDue || undefined,
        p_provider_name: provider.trim() || undefined,
        p_notes: notes.trim() || undefined,
        p_create_reminder: reminder,
        p_vaccination_id: params.id,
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
      <FormSheet title="Vaccination" onSave={() => router.replace('/child/new')} saveLabel="Add a child">
        <EmptyState title="Add a child first" message="Vaccination records belong to a child's profile." />
      </FormSheet>
    );
  }

  return (
    <FormSheet title={params.id ? 'Edit vaccination' : 'Vaccination'} onSave={() => save.mutate()} saving={save.isPending}>
      <Stack gap={spacing.sm}>
        <FieldLabel>For</FieldLabel>
        <Row gap={spacing.sm} wrap>
          {(children.data ?? []).map((c) => (
            <Chip key={c.id} label={c.first_name} color={c.color} selected={childId === c.id} onPress={() => setChildId(c.id)} leading={<Avatar name={c.first_name} color={c.color} size={20} />} />
          ))}
        </Row>
      </Stack>
      <TextField label="Vaccine" placeholder="As written in the vaccination booklet" value={name} onChangeText={setName} autoFocus={!params.id} />
      <TextField label="Dose number (optional)" value={dose} onChangeText={(t) => setDose(t.replace(/\D/g, '').slice(0, 2))} keyboardType="number-pad" />
      <TextField label="Date given" placeholder="YYYY-MM-DD, leave empty if not yet given" value={given} onChangeText={setGiven} maxLength={10} />
      <TextField label="Next due (optional)" placeholder="YYYY-MM-DD, as advised by your doctor" value={nextDue} onChangeText={setNextDue} maxLength={10} />
      {nextDue ? (
        <SwitchRow label="Add a reminder to the calendar" description="All-day reminder on the due date, with alerts a week and a day before." value={reminder} onChange={setReminder} />
      ) : null}
      <TextField label="Given by (optional)" value={provider} onChangeText={setProvider} />
      <TextField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Card tone="muted">
        <Text variant="small" color={colors.textMuted}>
          KIDLOG doesn't suggest vaccination dates. Enter the schedule your doctor or national programme gives you.
        </Text>
      </Card>
      <FormError error={save.error} />
    </FormSheet>
  );
}
