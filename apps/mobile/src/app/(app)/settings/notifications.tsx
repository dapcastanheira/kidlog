import { REMINDER_PRESETS } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { CalendarDays, CheckSquare, ChevronLeft, Clock, HeartPulse, Users } from 'lucide-react-native';
import {
  Card,
  Chip,
  Divider,
  ErrorState,
  FieldLabel,
  FormError,
  IconButton,
  LoadingState,
  Row,
  Screen,
  Segmented,
  Stack,
  SwitchRow,
  Text,
} from '@/components/ui';
import { useFamily } from '@/features/family/hooks';
import {
  fetchPreferences,
  QUIET_HOURS,
  quietHoursValue,
  updatePreferences,
  type NotificationPreferences,
} from '@/features/notifications/api';
import { PushCard } from '@/features/notifications/PushCard';
import { qk, queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme/tokens';

export default function NotificationSettings() {
  const { family } = useFamily();
  const key = qk.notificationPrefs(family.id);
  const prefs = useQuery({ queryKey: key, queryFn: () => fetchPreferences(family.id) });

  const save = useMutation({
    mutationFn: (patch: Partial<NotificationPreferences>) => updatePreferences(prefs.data!.id, patch),
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<NotificationPreferences>(key);
      if (previous) queryClient.setQueryData(key, { ...previous, ...patch });
      return { previous };
    },
    onError: (_e, _p, ctx) => ctx?.previous && queryClient.setQueryData(key, ctx.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  return (
    <Screen>
      <Row gap={spacing.sm}>
        <IconButton icon={<ChevronLeft size={22} color={colors.text} />} accessibilityLabel="Back" onPress={() => router.back()} />
        <Text variant="title">Notifications</Text>
      </Row>

      <PushCard familyId={family.id} />

      {prefs.isPending ? (
        <LoadingState />
      ) : prefs.error || !prefs.data ? (
        <ErrorState error={prefs.error ?? new Error('Preferences not found')} onRetry={() => void prefs.refetch()} />
      ) : (
        <>
          <Text variant="caption" color={colors.textMuted}>
            Remind me about
          </Text>
          <Card>
            <Stack gap={spacing.sm}>
              <SwitchRow
                icon={<CalendarDays size={20} color={colors.text} />}
                label="Events"
                description="Before things on the family calendar"
                value={prefs.data.event_reminders}
                onChange={(v) => save.mutate({ event_reminders: v })}
              />
              <Divider />
              <SwitchRow
                icon={<HeartPulse size={20} color={colors.text} />}
                label="Health"
                description="Doctor visits and vaccinations. Details never appear on the lock screen."
                value={prefs.data.health_reminders}
                onChange={(v) => save.mutate({ health_reminders: v })}
              />
              <Divider />
              <SwitchRow
                icon={<CheckSquare size={20} color={colors.text} />}
                label="Tasks"
                description="Before a task is due, and when it is due"
                value={prefs.data.task_reminders && prefs.data.overdue_reminders}
                onChange={(v) => save.mutate({ task_reminders: v, overdue_reminders: v })}
              />
              <Divider />
              <SwitchRow
                icon={<Users size={20} color={colors.text} />}
                label="Family updates"
                description="When your partner adds an event or gives you a task"
                value={prefs.data.family_activity}
                onChange={(v) => save.mutate({ family_activity: v })}
              />
            </Stack>
          </Card>

          <Text variant="caption" color={colors.textMuted}>
            New events
          </Text>
          <Card>
            <FieldLabel>Default reminder</FieldLabel>
            <Row gap={spacing.sm} wrap>
              {REMINDER_PRESETS.map((p) => (
                <Chip
                  key={p.minutes}
                  label={p.label}
                  selected={prefs.data!.default_event_minutes_before === p.minutes}
                  onPress={() => save.mutate({ default_event_minutes_before: p.minutes })}
                />
              ))}
            </Row>
          </Card>

          <Text variant="caption" color={colors.textMuted}>
            Quiet hours
          </Text>
          <Card>
            <Stack gap={spacing.sm}>
              <Row gap={spacing.md}>
                <Clock size={20} color={colors.text} />
                <Text color={colors.textMuted} style={{ flex: 1 }}>
                  Notifications wait until quiet hours end. Times are in {family.timezone.replace('_', ' ')}.
                </Text>
              </Row>
              <Segmented
                value={quietHoursValue(prefs.data)}
                options={QUIET_HOURS}
                onChange={(v) => {
                  const q = QUIET_HOURS.find((x) => x.value === v)!;
                  save.mutate({ quiet_hours_start: q.start, quiet_hours_end: q.end });
                }}
              />
            </Stack>
          </Card>
          <FormError error={save.error} />
        </>
      )}
    </Screen>
  );
}
