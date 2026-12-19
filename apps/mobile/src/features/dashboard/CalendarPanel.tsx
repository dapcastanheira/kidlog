import { addMonths, endOfMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { EventCategory, EventOccurrence } from '@/features/calendar/api';
import type { Person } from '@/features/calendar/hooks';
import { WeekGrid } from '@/features/calendar/WeekGrid';
import { addDaysIn, formatDay, inZone, sameDayIn, startOfDayIn, startOfWeekIn } from '@/lib/dates';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';
import type { WallTheme } from './widgets';

export type CalendarView = 'week' | 'month';

/** The date range a calendar view needs, anchored on any day inside it. */
export function calendarRange(view: CalendarView, anchor: Date, tz: string) {
  if (view === 'week') {
    const from = startOfWeekIn(anchor, tz);
    return { from, to: addDaysIn(from, 7, tz) };
  }
  const local = inZone(anchor, tz);
  const from = startOfWeekIn(new Date(startOfMonth(local).getTime()), tz);
  const to = addDaysIn(startOfWeekIn(new Date(endOfMonth(local).getTime()), tz), 7, tz);
  return { from, to };
}

/** Moves the anchor one week or one month back or forward. */
export function stepAnchor(view: CalendarView, anchor: Date, dir: 1 | -1, tz: string) {
  if (view === 'week') return addDaysIn(anchor, 7 * dir, tz);
  return startOfDayIn(new Date(addMonths(inZone(anchor, tz), dir).getTime()), tz);
}

export function CalendarPanel({
  view,
  onView,
  anchor,
  onAnchor,
  isCurrent,
  onToday,
  occurrences,
  tz,
  byId,
  categories,
  onPressEvent,
  theme,
  night,
}: {
  view: CalendarView;
  onView: (v: CalendarView) => void;
  anchor: Date;
  onAnchor: (d: Date) => void;
  isCurrent: boolean;
  onToday: () => void;
  occurrences: EventOccurrence[];
  tz: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  onPressEvent: (o: EventOccurrence) => void;
  theme: WallTheme;
  night: boolean;
}) {
  const range = calendarRange(view, anchor, tz);
  const title =
    view === 'week'
      ? `${formatDay(range.from, tz, 'd MMM')} – ${formatDay(addDaysIn(range.from, 6, tz), tz, 'd MMM yyyy')}`
      : formatDay(anchor, tz, 'MMMM yyyy');
  // Show 07:00 to 21:00, stretched to fit any earlier or later event that week.
  let hourStart = 7;
  let hourEnd = 21;
  for (const o of occurrences) {
    if (o.event.all_day || o.end <= range.from || o.start >= range.to) continue;
    const s = inZone(o.start, tz);
    const e = inZone(o.end, tz);
    hourStart = Math.min(hourStart, s.getHours());
    if (sameDayIn(o.start, o.end, tz)) hourEnd = Math.max(hourEnd, e.getHours() + (e.getMinutes() > 0 ? 1 : 0));
    else hourEnd = 24;
  }
  hourEnd = Math.min(24, Math.max(hourEnd, hourStart + 1));
  const views: { key: CalendarView; label: string }[] = [
    { key: 'week', label: 'Week' },
    { key: 'month', label: 'Month' },
  ];

  return (
    <View style={{ flex: 1, gap: spacing.md }}>
      <View style={styles.toolbar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}>
          <Pressable
            onPress={() => onAnchor(stepAnchor(view, anchor, -1, tz))}
            style={[styles.round, { backgroundColor: theme.canvas }]}
            accessibilityRole="button"
            accessibilityLabel={view === 'week' ? 'Previous week' : 'Previous month'}
          >
            <ChevronLeft size={28} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={() => onAnchor(stepAnchor(view, anchor, 1, tz))}
            style={[styles.round, { backgroundColor: theme.canvas }]}
            accessibilityRole="button"
            accessibilityLabel={view === 'week' ? 'Next week' : 'Next month'}
          >
            <ChevronRight size={28} color={theme.text} />
          </Pressable>
          <Text style={[typeScale.wallHeading, { color: theme.text, marginLeft: spacing.sm }]} numberOfLines={1}>
            {title}
          </Text>
          {!isCurrent ? (
            <Pressable onPress={onToday} style={[styles.pill, { backgroundColor: colors.sage }]} accessibilityRole="button" accessibilityLabel="Back to today">
              <Text style={[typeScale.wallSmall, { color: colors.text }]}>Today</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.segment, { backgroundColor: theme.canvas }]}>
          {views.map((v) => {
            const active = v.key === view;
            return (
              <Pressable
                key={v.key}
                onPress={() => onView(v.key)}
                style={[styles.segmentBtn, active && { backgroundColor: colors.sage }]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${v.label} view`}
              >
                <Text style={[typeScale.wallSmall, { color: active ? colors.text : theme.muted }]}>{v.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {view === 'week' ? (
        <WeekGrid
          days={Array.from({ length: 7 }, (_, i) => addDaysIn(range.from, i, tz))}
          occurrences={occurrences}
          timeZone={tz}
          byId={byId}
          categories={categories}
          onPressEvent={onPressEvent}
          hourStart={hourStart}
          hourEnd={hourEnd}
          hourHeight={44}
          large
          night={night}
        />
      ) : (
        <MonthGrid
          anchor={anchor}
          from={range.from}
          tz={tz}
          occurrences={occurrences}
          byId={byId}
          theme={theme}
          onPickDay={(d) => {
            onAnchor(d);
            onView('week');
          }}
        />
      )}
    </View>
  );
}

function MonthGrid({
  anchor,
  from,
  tz,
  occurrences,
  byId,
  theme,
  onPickDay,
}: {
  anchor: Date;
  from: Date;
  tz: string;
  occurrences: EventOccurrence[];
  byId: Map<string, Person>;
  theme: WallTheme;
  onPickDay: (d: Date) => void;
}) {
  const month = inZone(anchor, tz).getMonth();
  const days = Array.from({ length: 42 }, (_, i) => addDaysIn(from, i, tz));
  const weeks = Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).filter((wk) => wk.some((d) => inZone(d, tz).getMonth() === month));
  const now = new Date();
  const maxItems = weeks.length > 5 ? 2 : 3;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <Text key={d} style={[typeScale.wallSmall, { flex: 1, textAlign: 'center', color: theme.muted, paddingBottom: spacing.xs }]}>
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((wk) => (
        <View key={wk[0]?.toISOString()} style={{ flex: 1, flexDirection: 'row' }}>
          {wk.map((d) => {
            const inMonth = inZone(d, tz).getMonth() === month;
            const dayEnd = addDaysIn(d, 1, tz);
            const items = occurrences
              .filter((o) => o.start < dayEnd && o.end > d)
              .sort((a, b) => a.start.getTime() - b.start.getTime());
            const isToday = sameDayIn(d, now, tz);
            return (
              <Pressable
                key={d.toISOString()}
                onPress={() => onPickDay(d)}
                style={[styles.cell, { borderTopColor: theme.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${formatDay(d, tz)}, ${items.length} events. Open this week`}
              >
                <View style={[styles.dayNum, isToday && { backgroundColor: colors.sage }]}>
                  <Text style={[typeScale.wallSmall, { color: isToday ? colors.text : inMonth ? theme.text : theme.muted, opacity: inMonth ? 1 : 0.5 }]}>
                    {formatDay(d, tz, 'd')}
                  </Text>
                </View>
                <View style={{ gap: 3, width: '100%' }}>
                  {items.slice(0, maxItems).map((o) => {
                    const p = o.event.attendees[0];
                    const color = o.event.color ?? (p ? byId.get((p.member_id ?? p.child_id) as string)?.color : undefined) ?? colors.sky;
                    return (
                      <View key={o.key} style={[styles.eventPill, { backgroundColor: color, opacity: inMonth ? 1 : 0.6 }]}>
                        <Text style={{ fontSize: 13, lineHeight: 17, color: colors.text }} numberOfLines={1}>
                          {o.event.all_day ? '' : `${formatDay(o.start, tz, 'HH:mm')} `}
                          {o.exception?.title ?? o.event.title}
                        </Text>
                      </View>
                    );
                  })}
                  {items.length > maxItems ? <Text style={{ fontSize: 13, color: theme.muted, textAlign: 'center' }}>+{items.length - maxItems} more</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  round: { width: touch.wall - 8, height: touch.wall - 8, borderRadius: (touch.wall - 8) / 2, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: spacing.lg, height: touch.wall - 16, borderRadius: radius.pill, justifyContent: 'center', marginLeft: spacing.sm },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentBtn: { paddingHorizontal: spacing.lg, minHeight: touch.wall - 16, borderRadius: radius.pill, justifyContent: 'center' },
  cell: { flex: 1, alignItems: 'center', paddingTop: 4, paddingHorizontal: 3, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, overflow: 'hidden' },
  dayNum: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  eventPill: { borderRadius: radius.sm / 2, paddingHorizontal: 5, paddingVertical: 1 },
});
