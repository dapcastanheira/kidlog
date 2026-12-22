import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { formatDay, formatTime, inZone, sameDayIn } from '@/lib/dates';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import type { EventCategory, EventOccurrence } from './api';
import { DayName } from './DayName';
import { describeOccurrence, type Person } from './hooks';

interface Placed {
  occ: EventOccurrence;
  top: number;
  height: number;
  col: number;
  cols: number;
}

/** Lays out overlapping events side by side within one day column. */
export function layoutDay(items: EventOccurrence[], dayStart: Date, hourStart: number, hourEnd: number, hourHeight: number): Placed[] {
  const sorted = [...items].sort((a, b) => a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime());
  const minutesFromStart = (d: Date) => (d.getTime() - dayStart.getTime()) / 60000 - hourStart * 60;
  const maxMin = (hourEnd - hourStart) * 60;
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = -Infinity;
  const columnsEnd: number[] = [];

  const flush = () => {
    const cols = Math.max(1, ...cluster.map((p) => p.col + 1));
    for (const p of cluster) p.cols = cols;
    placed.push(...cluster);
    cluster = [];
    columnsEnd.length = 0;
  };

  for (const occ of sorted) {
    const startMin = Math.max(0, minutesFromStart(occ.start));
    const endMin = Math.min(maxMin, Math.max(startMin + 20, minutesFromStart(occ.end)));
    if (endMin <= 0 || startMin >= maxMin) continue;
    if (startMin >= clusterEnd) flush();
    let col = columnsEnd.findIndex((end) => end <= startMin);
    if (col === -1) col = columnsEnd.length;
    columnsEnd[col] = endMin;
    clusterEnd = Math.max(clusterEnd === -Infinity ? 0 : clusterEnd, endMin);
    cluster.push({ occ, top: (startMin / 60) * hourHeight, height: ((endMin - startMin) / 60) * hourHeight, col, cols: 1 });
  }
  flush();
  return placed;
}

export function WeekGrid({
  days,
  occurrences,
  timeZone,
  byId,
  categories,
  onPressEvent,
  hourStart = 0,
  hourEnd = 24,
  initialHour = 6,
  hourHeight = 48,
  large = false,
  scroll = true,
  night = false,
}: {
  days: Date[];
  occurrences: EventOccurrence[];
  timeZone: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  onPressEvent?: (occ: EventOccurrence) => void;
  hourStart?: number;
  hourEnd?: number;
  /** The hour at the top when the grid opens; earlier hours are a scroll up. */
  initialHour?: number;
  hourHeight?: number;
  large?: boolean;
  scroll?: boolean;
  night?: boolean;
}) {
  const now = new Date();
  const ink = night ? colors.night.text : colors.text;
  const muted = night ? colors.night.textMuted : colors.textMuted;
  const line = night ? colors.night.border : colors.border;
  const gutter = large ? 56 : 40;
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ y: Math.max(0, initialHour - hourStart) * hourHeight, animated: false });
  }, [initialHour, hourStart, hourHeight]);

  const hours = Array.from({ length: hourEnd - hourStart }, (_, i) => hourStart + i);

  const perDay = useMemo(
    () =>
      days.map((day) => {
        const items = occurrences.filter((o) => sameDayIn(o.start, day, timeZone) || (o.start < day && o.end > day));
        return {
          day,
          allDay: items.filter((o) => o.event.all_day),
          timed: layoutDay(items.filter((o) => !o.event.all_day), day, hourStart, hourEnd, hourHeight),
        };
      }),
    [days, occurrences, timeZone, hourStart, hourEnd, hourHeight],
  );

  const hasAllDay = perDay.some((d) => d.allDay.length > 0);
  const titleStyle = large ? typeScale.wallSmall : typeScale.smallStrong;

  const grid = (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ width: gutter }}>
        {hours.map((h) => (
          <View key={h} style={{ height: hourHeight }}>
            <Text variant={large ? 'body' : 'small'} color={muted} style={{ marginTop: -8 }}>
              {String(h).padStart(2, '0')}:00
            </Text>
          </View>
        ))}
      </View>
      {perDay.map(({ day, timed }) => {
        const isToday = sameDayIn(day, now, timeZone);
        const local = inZone(now, timeZone);
        const nowTop = ((local.getHours() - hourStart) * 60 + local.getMinutes()) / 60 * hourHeight;
        return (
          <View key={day.toISOString()} style={[styles.dayCol, { borderLeftColor: line }, isToday && !night && { backgroundColor: '#FBFAF5' }]}>
            {hours.map((h) => (
              <View key={h} style={{ height: hourHeight, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line }} />
            ))}
            {timed.map((p) => {
              const d = describeOccurrence(p.occ, byId, categories);
              return (
                <Pressable
                  key={p.occ.key}
                  onPress={onPressEvent ? () => onPressEvent(p.occ) : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.title} at ${formatTime(p.occ.start, timeZone)}`}
                  style={[
                    styles.block,
                    {
                      top: p.top + 1,
                      height: Math.max(p.height - 2, 18),
                      left: `${(p.col / p.cols) * 100}%`,
                      width: `${100 / p.cols}%`,
                      backgroundColor: d.color,
                    },
                  ]}
                >
                  <Text style={[titleStyle, { color: colors.text }]} numberOfLines={p.height > 40 ? 2 : 1}>
                    {d.title}
                  </Text>
                  {p.height > (large ? 56 : 44) ? (
                    <Text variant="small" color={colors.text} style={{ opacity: 0.75 }} numberOfLines={1}>
                      {formatTime(p.occ.start, timeZone)}
                      {d.people.length ? ` · ${d.people.map((x) => x.name).join(', ')}` : ''}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
            {isToday && nowTop >= 0 && nowTop < hours.length * hourHeight ? (
              <View style={[styles.now, { top: nowTop }]} pointerEvents="none" />
            ) : null}
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={{ flex: scroll ? 1 : undefined }}>
      <View style={{ flexDirection: 'row', paddingLeft: gutter, paddingBottom: spacing.sm }}>
        {perDay.map(({ day, allDay, timed }) => {
          const isToday = sameDayIn(day, now, timeZone);
          return (
            <View key={day.toISOString()} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <DayName
                label={formatDay(day, timeZone, 'EEE')}
                hasEvents={allDay.length + timed.length > 0}
                textStyle={typeScale[large ? 'wallSmall' : 'caption']}
                color={muted}
                night={night}
              />
              <View style={[styles.dayNum, large && { width: 44, height: 44, borderRadius: 22 }, isToday && { backgroundColor: colors.sage }]}>
                <Text variant={large ? 'wallHeading' : 'bodyStrong'} color={isToday ? colors.text : ink}>
                  {formatDay(day, timeZone, 'd')}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      {hasAllDay ? (
        <View style={{ flexDirection: 'row', paddingLeft: gutter, paddingBottom: spacing.sm, gap: 2 }}>
          {perDay.map(({ day, allDay }) => (
            <View key={day.toISOString()} style={{ flex: 1, gap: 2 }}>
              {allDay.map((o) => {
                const d = describeOccurrence(o, byId, categories);
                return (
                  <Pressable key={o.key} onPress={onPressEvent ? () => onPressEvent(o) : undefined} style={[styles.allDay, { backgroundColor: d.color }]}>
                    <Text style={[titleStyle, { color: colors.text }]} numberOfLines={1}>
                      {d.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
      {scroll ? <ScrollView ref={scroller} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 10, paddingBottom: 170 }}>{grid}</ScrollView> : <View style={{ paddingTop: 10 }}>{grid}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  dayCol: { flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, position: 'relative' },
  block: { position: 'absolute', borderRadius: radius.sm, paddingHorizontal: 5, paddingVertical: 3, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.7)' },
  allDay: { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  dayNum: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  now: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: colors.danger },
});
