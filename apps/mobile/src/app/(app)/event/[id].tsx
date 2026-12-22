import { describeRrule } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Bell, ChevronLeft, Clock, MapPin, Repeat, ShieldCheck, StickyNote } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Avatar, Button, Card, EmptyState, ErrorState, FormError, IconButton, LoadingState, Row, Screen, Stack, Text } from '@/components/ui';
import { cancelOccurrence, deleteEvent, fetchEvent } from '@/features/calendar/api';
import { useCategoryMap, usePeople } from '@/features/calendar/hooks';
import { useFamily } from '@/features/family/hooks';
import { formatDay, formatTime } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

const confirm = confirmAction;

export default function EventDetail() {
  const { id, at } = useLocalSearchParams<{ id: string; at?: string }>();
  const { family } = useFamily();
  const tz = family.timezone;
  const { byId } = usePeople(family.id);
  const categories = useCategoryMap(family.id);
  const event = useQuery({ queryKey: qk.event(family.id, id), queryFn: () => fetchEvent(id) });
  const appointment = useQuery({
    queryKey: ['family', family.id, 'health', 'by-event', id],
    queryFn: async () => {
      const { data } = await supabase.from('medical_appointments').select('id, child_id, doctor_name, facility, address, reason, notes, follow_up_on').eq('event_id', id).maybeSingle();
      return data;
    },
    enabled: event.data?.sensitivity === 'health',
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: qk.family(family.id) });
  const remove = useMutation({
    mutationFn: async (mode: 'one' | 'all') => {
      if (mode === 'one' && at) await cancelOccurrence(family.id, id, new Date(at));
      else {
        if (appointment.data?.id) {
          const { error } = await supabase.from('medical_appointments').update({ deleted_at: new Date().toISOString() }).eq('id', appointment.data.id);
          if (error) throw error;
        }
        await deleteEvent(id);
      }
    },
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
  });

  if (event.isLoading) return <LoadingState />;
  if (event.error) return <ErrorState error={event.error} onRetry={() => event.refetch()} />;
  const e = event.data;
  if (!e || e.deleted_at) {
    return (
      <Screen>
        <EmptyState title="This event no longer exists" action={{ label: 'Back', onPress: () => router.back() }} />
      </Screen>
    );
  }

  const duration = new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime();
  const start = at ? new Date(at) : new Date(e.starts_at);
  const end = new Date(start.getTime() + duration);
  const people = e.attendees.map((a) => byId.get((a.member_id ?? a.child_id) as string)).filter(Boolean);
  const category = e.category_id ? categories.get(e.category_id) : undefined;
  const isRecurring = Boolean(e.rrule);
  const isHealth = e.sensitivity === 'health';

  return (
    <Screen edges={['top', 'bottom']}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
      <View style={{ gap: spacing.sm }}>
        {category ? (
          <View style={{ alignSelf: 'flex-start', backgroundColor: category.color, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 99 }}>
            <Text variant="smallStrong">{category.name}</Text>
          </View>
        ) : null}
        <Text variant="title">{e.title}</Text>
      </View>

      <Card>
        <Stack gap={spacing.md}>
          <Detail icon={<Clock size={18} color={colors.textMuted} />}>
            <Text variant="bodyStrong">{formatDay(start, tz)}</Text>
            <Text color={colors.textMuted}>{e.all_day ? 'All day' : `${formatTime(start, tz)} to ${formatTime(end, tz)}`}</Text>
          </Detail>
          {isRecurring ? (
            <Detail icon={<Repeat size={18} color={colors.textMuted} />}>
              <Text>{describeRrule(e.rrule)}</Text>
            </Detail>
          ) : null}
          {e.location ? (
            <Detail icon={<MapPin size={18} color={colors.textMuted} />}>
              <Text>{e.location}</Text>
            </Detail>
          ) : null}
          {e.reminders.length ? (
            <Detail icon={<Bell size={18} color={colors.textMuted} />}>
              <Text>
                {e.reminders
                  .map((r) => r.minutes_before)
                  .sort((a, b) => a - b)
                  .map((m) => (m === 0 ? 'At start' : m < 60 ? `${m} min before` : m < 1440 ? `${m / 60} h before` : `${Math.round(m / 1440)} day before`))
                  .join(', ')}
              </Text>
            </Detail>
          ) : null}
          {e.description ? (
            <Detail icon={<StickyNote size={18} color={colors.textMuted} />}>
              <Text>{e.description}</Text>
            </Detail>
          ) : null}
        </Stack>
      </Card>

      {people.length ? (
        <Stack gap={spacing.sm}>
          <Text variant="caption" color={colors.textMuted}>
            For
          </Text>
          <Row gap={spacing.md} wrap>
            {people.map((p) =>
              p ? (
                <Row key={p.id} gap={spacing.sm}>
                  <Avatar name={p.name} color={p.color} size={32} />
                  <Text variant="bodyStrong">{p.name}</Text>
                </Row>
              ) : null,
            )}
          </Row>
        </Stack>
      ) : null}

      {isHealth ? (
        <Card tone="peach">
          <Stack gap={spacing.sm}>
            <Row gap={spacing.sm}>
              <ShieldCheck size={18} color={colors.text} />
              <Text variant="bodyStrong">Private health details</Text>
            </Row>
            {appointment.data ? (
              <Stack gap={4}>
                {appointment.data.doctor_name ? <Text>Doctor: {appointment.data.doctor_name}</Text> : null}
                {appointment.data.facility ? <Text>{appointment.data.facility}</Text> : null}
                {appointment.data.address ? <Text color={colors.textMuted}>{appointment.data.address}</Text> : null}
                {appointment.data.reason ? <Text>Reason: {appointment.data.reason}</Text> : null}
                {appointment.data.notes ? <Text color={colors.textMuted}>{appointment.data.notes}</Text> : null}
                {appointment.data.follow_up_on ? <Text>Follow-up: {formatDay(appointment.data.follow_up_on, tz, 'd MMM yyyy')}</Text> : null}
              </Stack>
            ) : (
              <Text variant="small" color={colors.textMuted}>
                Visible only to parents. The family display shows just the time and the child's name.
              </Text>
            )}
          </Stack>
        </Card>
      ) : null}

      <FormError error={remove.error} />

      {isHealth ? (
        <Stack gap={spacing.sm}>
          {appointment.data ? (
            <Button label="Edit appointment" tone="secondary" onPress={() => router.push({ pathname: '/health/appointment', params: { id: appointment.data?.id } })} />
          ) : null}
          <Button
            label={appointment.data ? 'Delete appointment' : 'Delete event'}
            tone="danger"
            loading={remove.isPending}
            onPress={() => confirm('Delete this appointment?', 'It is removed from the calendar and the child\'s health record.', () => remove.mutate('all'))}
          />
        </Stack>
      ) : (
        <Stack gap={spacing.sm}>
          {isRecurring && at ? (
            <Button label="Edit only this date" tone="secondary" onPress={() => router.push({ pathname: '/event/new', params: { id, at, scope: 'occurrence' } })} />
          ) : null}
          <Button label={isRecurring ? 'Edit the whole series' : 'Edit event'} tone="secondary" onPress={() => router.push({ pathname: '/event/new', params: { id, scope: 'series' } })} />
          {isRecurring && at ? (
            <Button label="Cancel only this date" tone="danger" loading={remove.isPending} onPress={() => confirm('Cancel this date?', 'Other dates in the series stay.', () => remove.mutate('one'))} />
          ) : null}
          <Button
            label={isRecurring ? 'Delete the whole series' : 'Delete event'}
            tone="danger"
            loading={remove.isPending}
            onPress={() => confirm('Delete this event?', 'Both parents and the family display will stop seeing it.', () => remove.mutate('all'))}
          />
        </Stack>
      )}
    </Screen>
  );
}

function Detail({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <Row align="flex-start" gap={spacing.md}>
      <View style={{ paddingTop: 2 }}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>{children}</View>
    </Row>
  );
}
