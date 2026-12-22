import { rruleFromFrequency } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { Avatar, Button, Chip, FieldLabel, FormError, Row, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import type { EventCategory } from '@/features/calendar/api';
import type { Person } from '@/features/calendar/hooks';
import { atLocalTime, nextHalfHour } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';

/** Quick "add an event" form for the family display. Health events stay on the parents' phones. */
export function AddEventSheet({
  open,
  onClose,
  familyId,
  tz,
  people,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  familyId: string;
  tz: string;
  people: Person[];
  categories: EventCategory[];
}) {
  const [title, setTitle] = useState('');
  const [start, setStart] = useState(() => nextHalfHour(tz));
  const [end, setEnd] = useState(() => new Date(nextHalfHour(tz).getTime() + 3_600_000));
  const [allDay, setAllDay] = useState(false);
  const [who, setWho] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [weekly, setWeekly] = useState(false);

  useEffect(() => {
    if (!open) return;
    const s = nextHalfHour(tz);
    setTitle('');
    setStart(s);
    setEnd(new Date(s.getTime() + 3_600_000));
    setAllDay(false);
    setWho([]);
    setCategoryId(null);
    setWeekly(false);
  }, [open, tz]);

  const save = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error('Give the event a name');
      let s = start;
      let e = end;
      if (allDay) {
        s = atLocalTime(start, 0, 0, tz);
        e = new Date(atLocalTime(end, 0, 0, tz).getTime() + 86_400_000 - 1000);
      }
      if (e < s) throw new Error('The end must be after the start');
      const byId = new Map(people.map((p) => [p.id, p]));
      const { error } = await supabase.rpc('dashboard_create_event', {
        p_title: title.trim(),
        p_starts_at: s.toISOString(),
        p_ends_at: e.toISOString(),
        p_all_day: allDay,
        p_category_id: categoryId ?? undefined,
        p_member_ids: who.filter((id) => byId.get(id)?.kind === 'member'),
        p_child_ids: who.filter((id) => byId.get(id)?.kind === 'child'),
        p_rrule: weekly ? (rruleFromFrequency('weekly', s, tz) ?? undefined) : undefined,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.family(familyId) });
      onClose();
    },
  });

  if (!open) return null;
  const toggle = (id: string) => setWho(who.includes(id) ? who.filter((x) => x !== id) : [...who, id]);

  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <Row justify="space-between" align="center">
            <Text style={typeScale.wallTitle}>New event</Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityLabel="Close">
              <X size={26} color={colors.text} />
            </Pressable>
          </Row>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.md }} keyboardShouldPersistTaps="handled">
            <TextField placeholder="What's happening?" value={title} onChangeText={setTitle} style={{ fontSize: 22, minHeight: 60 }} returnKeyType="done" />
            <Stack gap={spacing.sm}>
              <FieldLabel>Who is it for?</FieldLabel>
              <Row gap={spacing.sm} wrap>
                {people.map((p) => (
                  <Chip key={p.id} label={p.name} color={p.color} selected={who.includes(p.id)} onPress={() => toggle(p.id)} leading={<Avatar name={p.name} color={p.color} size={22} />} />
                ))}
              </Row>
            </Stack>
            <SwitchRow label="All day" value={allDay} onChange={setAllDay} />
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <View style={{ flex: 1 }}>
                <DateTimeField
                  label="Starts"
                  value={start}
                  timeZone={tz}
                  showTime={!allDay}
                  onChange={(d) => {
                    setEnd(new Date(d.getTime() + Math.max(0, end.getTime() - start.getTime())));
                    setStart(d);
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <DateTimeField label="Ends" value={end} timeZone={tz} showTime={!allDay} onChange={setEnd} />
              </View>
            </View>
            <Stack gap={spacing.sm}>
              <FieldLabel>Category</FieldLabel>
              <Row gap={spacing.sm} wrap>
                {categories
                  .filter((c) => !c.is_health)
                  .map((c) => (
                    <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? null : c.id)} />
                  ))}
              </Row>
            </Stack>
            <SwitchRow label="Repeat every week" value={weekly} onChange={setWeekly} />
            <Text variant="small" color={colors.textMuted}>
              Doctor visits and vaccinations are added from a parent's phone.
            </Text>
            <FormError error={save.error} />
          </ScrollView>
          <Button label="Save" size="lg" loading={save.isPending} onPress={() => save.mutate()} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxl, width: 760, maxWidth: '94%', maxHeight: '94%', gap: spacing.sm },
  close: { width: touch.wall, height: touch.wall, borderRadius: touch.wall / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
