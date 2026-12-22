import { router } from 'expo-router';
import { CalendarDays, CheckSquare, Bell, Sparkles } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { Avatar, Card, EmptyState, ErrorState, LoadingState, OfflineBanner, Row, Screen, SectionHeader, Stack, Text } from '@/components/ui';
import { EventCard } from '@/features/calendar/EventCard';
import { useCategoryMap, useOccurrences, usePeople } from '@/features/calendar/hooks';
import { isParentRole, useFamily } from '@/features/family/hooks';
import { PushPrompt } from '@/features/notifications/PushPrompt';
import { taskBucket } from '@/features/tasks/api';
import { useTasks, useToggleTask } from '@/features/tasks/hooks';
import { TaskItem } from '@/features/tasks/TaskItem';
import { addDaysIn, formatDay, greeting, relativeDayLabel, startOfDayIn } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme/tokens';

export default function Home() {
  const { family, member } = useFamily();
  const tz = family.timezone;
  const now = new Date();
  const todayStart = startOfDayIn(now, tz);
  const tomorrowStart = addDaysIn(todayStart, 1, tz);
  const weekEnd = addDaysIn(todayStart, 8, tz);

  const occ = useOccurrences(family.id, todayStart, weekEnd);
  const tasks = useTasks(family.id);
  const toggle = useToggleTask(family.id);
  const { byId } = usePeople(family.id);
  const categories = useCategoryMap(family.id);

  const today = useMemo(() => (occ.data ?? []).filter((o) => o.start < tomorrowStart), [occ.data, tomorrowStart]);
  const upcoming = useMemo(() => (occ.data ?? []).filter((o) => o.start >= tomorrowStart), [occ.data, tomorrowStart]);
  const openTasks = useMemo(() => (tasks.data ?? []).filter((t) => t.status === 'open'), [tasks.data]);
  const overdue = openTasks.filter((t) => taskBucket(t) === 'overdue').length;
  const childEventsToday = today.filter((o) => o.event.attendees.some((a) => a.child_id)).length;
  const remindersToday = today.filter((o) => o.event.reminders.length > 0).length;

  const upcomingByDay = useMemo(() => {
    const groups = new Map<string, typeof upcoming>();
    for (const o of upcoming) {
      const label = relativeDayLabel(o.start, tz);
      groups.set(label, [...(groups.get(label) ?? []), o]);
    }
    return [...groups.entries()];
  }, [upcoming, tz]);

  const refreshing = occ.isRefetching || tasks.isRefetching;

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            occ.refetch();
            tasks.refetch();
          }}
        />
      }
    >
      <Row justify="space-between" align="flex-start">
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="small" color={colors.textMuted}>
            {formatDay(now, tz)} · {family.name}
          </Text>
          <Text variant="title">
            {greeting(tz)}, {member.display_name || 'there'}
          </Text>
        </Stack>
        <Avatar name={member.display_name || '?'} color={member.color} size={44} />
      </Row>

      <OfflineBanner />
      {isParentRole(member.role) ? <PushPrompt /> : null}

      <Row gap={spacing.sm}>
        <Stat icon={<CalendarDays size={18} color={colors.text} />} value={today.length} label="Today" tone={colors.skyTint} />
        <Stat
          icon={<CheckSquare size={18} color={colors.text} />}
          value={openTasks.length}
          label={overdue ? `${overdue} overdue` : 'Open tasks'}
          tone={overdue ? colors.peachTint : colors.sageTint}
        />
        <Stat icon={<Sparkles size={18} color={colors.text} />} value={childEventsToday} label="Kids today" tone={colors.lavenderTint} />
        <Stat icon={<Bell size={18} color={colors.text} />} value={remindersToday} label="Reminders" tone={colors.butterTint} />
      </Row>

      <SectionHeader title="Today" action={{ label: 'Calendar', onPress: () => router.push('/calendar') }} />
      {occ.isLoading ? (
        <LoadingState />
      ) : occ.error && !occ.data ? (
        <ErrorState error={occ.error} onRetry={() => occ.refetch()} />
      ) : today.length === 0 ? (
        <Card tone="muted">
          <EmptyState compact title="Nothing scheduled today" message="Enjoy the quiet, or add something with the + button." />
        </Card>
      ) : (
        <Stack gap={spacing.sm}>
          {today.map((o) => (
            <EventCard
              key={o.key}
              occ={o}
              timeZone={tz}
              byId={byId}
              categories={categories}
              onPress={() => router.push({ pathname: '/event/[id]', params: { id: o.event.id, at: o.originalStart.toISOString() } })}
            />
          ))}
        </Stack>
      )}

      <SectionHeader title="Tasks" action={{ label: 'All tasks', onPress: () => router.push('/tasks') }} />
      <Card>
        {tasks.isLoading ? (
          <LoadingState />
        ) : openTasks.length === 0 ? (
          <EmptyState compact title="All caught up" message="No open tasks for the family." />
        ) : (
          openTasks.slice(0, 5).map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              byId={byId}
              timeZone={tz}
              onToggle={() => toggle.mutate({ id: t.id, completed: t.status !== 'done' })}
            />
          ))
        )}
      </Card>

      <SectionHeader title="Next 7 days" />
      {upcomingByDay.length === 0 && !occ.isLoading ? (
        <Text color={colors.textMuted}>Nothing planned this week yet.</Text>
      ) : (
        upcomingByDay.map(([label, list]) => (
          <Stack key={label} gap={spacing.sm}>
            <Text variant="caption" color={colors.textMuted}>
              {label}
            </Text>
            {list.map((o) => (
              <EventCard
                key={o.key}
                occ={o}
                timeZone={tz}
                byId={byId}
                categories={categories}
                compact
                onPress={() => router.push({ pathname: '/event/[id]', params: { id: o.event.id, at: o.originalStart.toISOString() } })}
              />
            ))}
          </Stack>
        ))
      )}
    </Screen>
  );
}

function Stat({ icon, value, label, tone }: { icon: ReactNode; value: number; label: string; tone: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: tone }]} accessible accessibilityLabel={`${value} ${label}`}>
      {icon}
      <Text variant="heading">{value}</Text>
      <Text variant="small" color={colors.textMuted} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: { flex: 1, borderRadius: radius.lg, padding: spacing.md, gap: 2 },
});
