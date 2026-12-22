import { addMonths, endOfMonth, startOfMonth } from 'date-fns';
import { router } from 'expo-router';
import { CalendarX, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Avatar, Chip, EmptyState, ErrorState, IconButton, LoadingState, OfflineBanner, Row, Segmented, Stack, Text } from '@/components/ui';
import type { EventOccurrence } from '@/features/calendar/api';
import { DayCards } from '@/features/calendar/DayCards';
import { EventCard } from '@/features/calendar/EventCard';
import { useCategories, useCategoryMap, useOccurrences, usePeople } from '@/features/calendar/hooks';
import { WeekGrid } from '@/features/calendar/WeekGrid';
import { useFamily } from '@/features/family/hooks';
import { addDaysIn, formatDay, inZone, relativeDayLabel, sameDayIn, startOfDayIn, startOfWeekIn } from '@/lib/dates';
import { useCalendarStore, type CalendarLayout } from '@/stores/calendar';
import { colors, radius, spacing } from '@/theme/tokens';

const LAYOUTS: { value: CalendarLayout; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'cards', label: 'Cards' },
];

type View_ = 'day' | 'week' | 'month' | 'agenda';

export default function CalendarScreen() {
  const { family } = useFamily();
  const tz = family.timezone;
  const [view, setView] = useState<View_>('week');
  const [anchor, setAnchor] = useState(() => startOfDayIn(new Date(), tz));
  const [personFilter, setPersonFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const { layout, setLayout } = useCalendarStore();
  const hasLayouts = view === 'week' || view === 'day';

  const range = useMemo(() => {
    if (view === 'day') return { from: anchor, to: addDaysIn(anchor, 1, tz) };
    if (view === 'week') {
      const from = startOfWeekIn(anchor, tz);
      return { from, to: addDaysIn(from, 7, tz) };
    }
    if (view === 'month') {
      const local = inZone(anchor, tz);
      const from = startOfWeekIn(new Date(startOfMonth(local).getTime()), tz);
      const to = addDaysIn(startOfWeekIn(new Date(endOfMonth(local).getTime()), tz), 7, tz);
      return { from, to };
    }
    return { from: anchor, to: addDaysIn(anchor, 30, tz) };
  }, [view, anchor, tz]);

  const gridDays = useMemo(
    () => (view === 'week' ? Array.from({ length: 7 }, (_, i) => addDaysIn(range.from, i, tz)) : [anchor]),
    [view, range.from, anchor, tz],
  );

  const occ = useOccurrences(family.id, range.from, range.to);
  const { people, byId } = usePeople(family.id);
  const categories = useCategories(family.id);
  const categoryMap = useCategoryMap(family.id);

  const filtered = useMemo(
    () =>
      (occ.data ?? []).filter(
        (o) =>
          (!personFilter || o.event.attendees.some((a) => a.member_id === personFilter || a.child_id === personFilter)) &&
          (!categoryFilter || o.event.category_id === categoryFilter),
      ),
    [occ.data, personFilter, categoryFilter],
  );

  const step = (dir: 1 | -1) => {
    if (view === 'day') setAnchor(addDaysIn(anchor, dir, tz));
    else if (view === 'week') setAnchor(addDaysIn(anchor, 7 * dir, tz));
    else if (view === 'month') setAnchor(new Date(addMonths(inZone(anchor, tz), dir).getTime()));
    else setAnchor(addDaysIn(anchor, 30 * dir, tz));
  };

  const title =
    view === 'day'
      ? formatDay(anchor, tz, 'EEEE d MMMM')
      : view === 'week'
        ? `Week of ${formatDay(range.from, tz, 'd MMM')}`
        : formatDay(anchor, tz, 'MMMM yyyy');

  const open = (o: EventOccurrence) =>
    router.push({ pathname: '/event/[id]', params: { id: o.event.id, at: o.originalStart.toISOString() } });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
      <View style={styles.header}>
        <Row justify="space-between">
          <Text variant="title" style={{ flex: 1 }} numberOfLines={1}>
            {title}
          </Text>
          <Row gap={spacing.xs}>
            <IconButton icon={<ChevronLeft size={20} color={colors.text} />} onPress={() => step(-1)} accessibilityLabel="Previous" />
            <Pressable onPress={() => setAnchor(startOfDayIn(new Date(), tz))} style={styles.today} accessibilityRole="button">
              <Text variant="smallStrong">Today</Text>
            </Pressable>
            <IconButton icon={<ChevronRight size={20} color={colors.text} />} onPress={() => step(1)} accessibilityLabel="Next" />
          </Row>
        </Row>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
            { value: 'agenda', label: 'Agenda' },
          ]}
        />
        <Row gap={spacing.md}>
          {hasLayouts ? (
            <View style={{ width: 124 }}>
              <Segmented value={layout} onChange={setLayout} options={LAYOUTS} />
            </View>
          ) : null}
          <ScrollView style={{ flex: 1 }} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            <Chip label="Everyone" selected={!personFilter} onPress={() => setPersonFilter(null)} />
            {people.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={personFilter === p.id}
                color={p.color}
                onPress={() => setPersonFilter(personFilter === p.id ? null : p.id)}
                leading={<Avatar name={p.name} color={p.color} size={18} />}
              />
            ))}
            <View style={{ width: 1, backgroundColor: colors.border, marginHorizontal: spacing.xs }} />
            {(categories.data ?? []).map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                selected={categoryFilter === c.id}
                color={c.color}
                onPress={() => setCategoryFilter(categoryFilter === c.id ? null : c.id)}
              />
            ))}
          </ScrollView>
        </Row>
        <OfflineBanner />
      </View>

      {occ.isLoading ? (
        <LoadingState />
      ) : occ.error && !occ.data ? (
        <ErrorState error={occ.error} onRetry={() => occ.refetch()} />
      ) : hasLayouts ? (
        <View style={{ flex: 1, paddingHorizontal: spacing.md }}>
          {layout === 'cards' ? (
            <DayCards days={gridDays} occurrences={filtered} timeZone={tz} byId={byId} categories={categoryMap} onPressEvent={open} />
          ) : (
            <WeekGrid
              days={gridDays}
              occurrences={filtered}
              timeZone={tz}
              byId={byId}
              categories={categoryMap}
              onPressEvent={open}
              hourHeight={view === 'day' ? 64 : 48}
            />
          )}
        </View>
      ) : view === 'month' ? (
        <MonthView
          anchor={anchor}
          from={range.from}
          tz={tz}
          occurrences={filtered}
          onPickDay={(d) => {
            setAnchor(d);
            setView('day');
          }}
          byId={byId}
        />
      ) : (
        <Agenda occurrences={filtered} tz={tz} byId={byId} categories={categoryMap} onOpen={open} />
      )}
    </SafeAreaView>
  );
}

function Agenda({
  occurrences,
  tz,
  byId,
  categories,
  onOpen,
}: {
  occurrences: EventOccurrence[];
  tz: string;
  byId: ReturnType<typeof usePeople>['byId'];
  categories: ReturnType<typeof useCategoryMap>;
  onOpen: (o: EventOccurrence) => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, EventOccurrence[]>();
    for (const o of occurrences) {
      const key = formatDay(o.start, tz, 'yyyy-MM-dd');
      map.set(key, [...(map.get(key) ?? []), o]);
    }
    return [...map.values()];
  }, [occurrences, tz]);

  if (groups.length === 0) {
    return <EmptyState icon={<CalendarX size={24} color={colors.sageDeep} />} title="Nothing in the next 30 days" message="Tap + to add an event." />;
  }
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: 140, gap: spacing.lg }}>
      {groups.map((list) => (
        <Stack key={list[0]?.key} gap={spacing.sm}>
          <Text variant="caption" color={colors.textMuted}>
            {list[0] ? relativeDayLabel(list[0].start, tz) : ''}
          </Text>
          {list.map((o) => (
            <EventCard key={o.key} occ={o} timeZone={tz} byId={byId} categories={categories} onPress={() => onOpen(o)} />
          ))}
        </Stack>
      ))}
    </ScrollView>
  );
}

function MonthView({
  anchor,
  from,
  tz,
  occurrences,
  onPickDay,
  byId,
}: {
  anchor: Date;
  from: Date;
  tz: string;
  occurrences: EventOccurrence[];
  onPickDay: (d: Date) => void;
  byId: ReturnType<typeof usePeople>['byId'];
}) {
  const month = inZone(anchor, tz).getMonth();
  const days = Array.from({ length: 42 }, (_, i) => addDaysIn(from, i, tz));
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).filter((wk) =>
    wk.some((d) => inZone(d, tz).getMonth() === month),
  );
  const now = new Date();
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: 140 }}>
      <View style={{ flexDirection: 'row' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <Text key={d} variant="caption" color={colors.textMuted} align="center" style={{ flex: 1, paddingVertical: spacing.sm }}>
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((wk) => (
        <View key={wk[0]?.toISOString()} style={{ flexDirection: 'row' }}>
          {wk.map((d) => {
            const inMonth = inZone(d, tz).getMonth() === month;
            const items = occurrences.filter((o) => sameDayIn(o.start, d, tz));
            const isToday = sameDayIn(d, now, tz);
            return (
              <Pressable
                key={d.toISOString()}
                onPress={() => onPickDay(d)}
                style={styles.monthCell}
                accessibilityRole="button"
                accessibilityLabel={`${formatDay(d, tz)}, ${items.length} events`}
              >
                <View style={[styles.monthNum, isToday && { backgroundColor: colors.sage }]}>
                  <Text variant="smallStrong" color={inMonth ? colors.text : colors.textFaint}>
                    {formatDay(d, tz, 'd')}
                  </Text>
                </View>
                <View style={{ gap: 2, width: '100%' }}>
                  {items.slice(0, 3).map((o) => {
                    const p = o.event.attendees[0];
                    const color = o.event.color ?? (p ? byId.get((p.member_id ?? p.child_id) as string)?.color : undefined) ?? colors.sky;
                    return (
                      <View key={o.key} style={[styles.monthPill, { backgroundColor: color }]}>
                        <Text style={{ fontSize: 10, lineHeight: 13, color: colors.text }} numberOfLines={1}>
                          {o.exception?.title ?? o.event.title}
                        </Text>
                      </View>
                    );
                  })}
                  {items.length > 3 ? (
                    <Text style={{ fontSize: 10, color: colors.textMuted }} align="center">
                      +{items.length - 3}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.md },
  today: { paddingHorizontal: spacing.md, height: 40, borderRadius: 20, backgroundColor: colors.surface, justifyContent: 'center' },
  monthCell: { flex: 1, minHeight: 84, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 1, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, gap: 3 },
  monthNum: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  monthPill: { borderRadius: radius.sm / 2, paddingHorizontal: 3 },
});
