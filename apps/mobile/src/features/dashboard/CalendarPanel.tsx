import { addMonths, endOfMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AvatarStack, Text } from '@/components/ui';
import type { EventCategory, EventOccurrence } from '@/features/calendar/api';
import { describeOccurrence, type Person } from '@/features/calendar/hooks';
import { addDaysIn, formatDay, formatTime, inZone, sameDayIn, startOfDayIn, startOfWeekIn } from '@/lib/dates';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';
import type { WallTheme } from './widgets';

export type CalendarView = 'week' | 'month';

/**
 * The date range a calendar view needs. The week view is the day before the
 * anchor, the anchor day and the 5 days after it, so tomorrow is always visible.
 */
export function calendarRange(view: CalendarView, anchor: Date, tz: string) {
  if (view === 'week') {
    const from = addDaysIn(startOfDayIn(anchor, tz), -1, tz);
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
        <DayColumns
          days={Array.from({ length: 7 }, (_, i) => addDaysIn(range.from, i, tz))}
          occurrences={occurrences}
          tz={tz}
          byId={byId}
          categories={categories}
          onPressEvent={onPressEvent}
          theme={theme}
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

const COL_PAD = 4;
const CARD_PAD = 7;

/** Card sizes by how busy a day is: few events get big cards, many get compact ones. */
function density(count: number) {
  if (count <= 3) return { title: 16, time: 15, maxHeight: 150, minHeight: 72, lines: 3, avatars: 28 };
  if (count <= 5) return { title: 15, time: 14, maxHeight: 110, minHeight: 56, lines: 2, avatars: 22 };
  if (count <= 8) return { title: 14, time: 13, maxHeight: 80, minHeight: 44, lines: 2, avatars: 0 };
  return { title: 13, time: 12, maxHeight: 56, minHeight: 34, lines: 1, avatars: 0 };
}

const MIN_TITLE = 12;

/** Rough width of a semibold word, as a multiple of its font size (rounded up). */
function wordWidth(word: string) {
  let total = 0;
  for (const c of word) total += /[mwMW]/.test(c) ? 0.92 : /[iljtfrI.,'!:]/.test(c) ? 0.38 : /[A-Z]/.test(c) ? 0.72 : 0.58;
  return total;
}

/** Shrinks a day's title size until its longest word fits the card, so words don't split. */
function fitTitle(size: number, titles: string[], cardWidth: number) {
  if (cardWidth <= 0) return size;
  const widest = Math.max(1, ...titles.flatMap((t) => t.split(/\s+/)).map(wordWidth));
  return Math.max(MIN_TITLE, Math.min(size, Math.floor(cardWidth / widest)));
}

function DayColumns({
  days,
  occurrences,
  tz,
  byId,
  categories,
  onPressEvent,
  theme,
  night,
}: {
  days: Date[];
  occurrences: EventOccurrence[];
  tz: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  onPressEvent: (o: EventOccurrence) => void;
  theme: WallTheme;
  night: boolean;
}) {
  const now = new Date();
  const [width, setWidth] = useState(0);
  const cardWidth = width ? (width - spacing.sm * (days.length - 1)) / days.length - 2 * (COL_PAD + CARD_PAD) : 0;
  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: spacing.sm }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {days.map((day) => {
        const dayEnd = addDaysIn(day, 1, tz);
        const items = occurrences
          .filter((o) => o.start < dayEnd && o.end > day)
          .sort((a, b) => Number(b.event.all_day) - Number(a.event.all_day) || a.start.getTime() - b.start.getTime());
        const isToday = sameDayIn(day, now, tz);
        const past = dayEnd.getTime() <= now.getTime();
        const d = density(items.length);
        const titleSize = fitTitle(d.title, items.map((o) => describeOccurrence(o, byId, categories).title), cardWidth);
        return (
          <View key={day.toISOString()} style={[styles.dayCol, isToday && { backgroundColor: night ? colors.night.canvas : colors.sageTint }]}>
            <View style={{ alignItems: 'center', paddingVertical: spacing.xs }}>
              <Text style={[typeScale.wallSmall, { color: isToday ? theme.text : theme.muted }]}>{isToday ? 'Today' : formatDay(day, tz, 'EEE')}</Text>
              <Text style={[typeScale.wallHeading, { color: theme.text, opacity: past ? 0.55 : 1 }]}>{formatDay(day, tz, 'd')}</Text>
            </View>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, gap: 6, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
              {items.length === 0 ? (
                <Text style={[typeScale.wallSmall, { color: theme.muted, textAlign: 'center', opacity: 0.6, paddingTop: spacing.md }]}>–</Text>
              ) : (
                items.map((o) => {
                  const info = describeOccurrence(o, byId, categories);
                  const when = o.event.all_day ? 'All day' : formatTime(o.start, tz);
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => onPressEvent(o)}
                      accessibilityRole="button"
                      accessibilityLabel={`${info.title}, ${formatDay(o.start, tz)}, ${o.event.all_day ? 'all day' : `${formatTime(o.start, tz)} to ${formatTime(o.end, tz)}`}`}
                      style={[
                        styles.card,
                        { backgroundColor: info.color, flexGrow: 1, flexBasis: 0, minHeight: d.minHeight, maxHeight: d.maxHeight, opacity: o.end.getTime() < now.getTime() ? 0.55 : 1 },
                      ]}
                    >
                      <Text style={{ fontSize: d.time, lineHeight: d.time + 4, flexShrink: 0, color: colors.text, opacity: 0.75 }} numberOfLines={1}>
                        {when}
                      </Text>
                      <Text style={{ fontSize: titleSize, lineHeight: titleSize + 5, color: colors.text, fontWeight: '600' }} numberOfLines={d.lines}>
                        {info.title}
                      </Text>
                      {d.avatars && info.people.length ? (
                        <View style={{ marginTop: 'auto', paddingTop: 2 }}>
                          <AvatarStack people={info.people} size={d.avatars} max={3} />
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        );
      })}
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
  dayCol: { flex: 1, borderRadius: radius.lg, paddingHorizontal: COL_PAD, paddingBottom: 4, gap: 4 },
  card: { borderRadius: radius.md, paddingHorizontal: CARD_PAD, paddingVertical: 7, overflow: 'hidden' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  round: { width: touch.wall - 8, height: touch.wall - 8, borderRadius: (touch.wall - 8) / 2, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: spacing.lg, height: touch.wall - 16, borderRadius: radius.pill, justifyContent: 'center', marginLeft: spacing.sm },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentBtn: { paddingHorizontal: spacing.lg, minHeight: touch.wall - 16, borderRadius: radius.pill, justifyContent: 'center' },
  cell: { flex: 1, alignItems: 'center', paddingTop: 4, paddingHorizontal: 3, borderTopWidth: StyleSheet.hairlineWidth, gap: 4, overflow: 'hidden' },
  dayNum: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  eventPill: { borderRadius: radius.sm / 2, paddingHorizontal: 5, paddingVertical: 1 },
});
