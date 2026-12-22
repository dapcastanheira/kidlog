import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AvatarStack, Text } from '@/components/ui';
import { addDaysIn, formatDay, formatTime, sameDayIn } from '@/lib/dates';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import type { EventCategory, EventOccurrence } from './api';
import { DayName } from './DayName';
import { fitTitle } from './fitTitle';
import { describeOccurrence, type Person } from './hooks';

const GAP = 6;
const COL_PAD = 4;
const CARD_PAD = 7;
/** Narrower than this and titles stop being readable, so the week scrolls sideways instead. */
const MIN_COL_WIDTH = 92;

/**
 * The tablet's week cards, sized for a phone: one column per day with its
 * events stacked top down in order of time. Opens with today in view.
 */
export function DayCards({
  days,
  occurrences,
  timeZone,
  byId,
  categories,
  onPressEvent,
}: {
  days: Date[];
  occurrences: EventOccurrence[];
  timeZone: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  onPressEvent: (occ: EventOccurrence) => void;
}) {
  const now = new Date();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const colWidth = width ? Math.max(MIN_COL_WIDTH, (width - GAP * (days.length - 1)) / days.length) : 0;
  const single = days.length === 1;

  const firstDay = days[0]?.getTime();
  const todayIndex = Math.max(0, days.findIndex((d) => sameDayIn(d, now, timeZone)));
  useEffect(() => {
    if (colWidth) scroller.current?.scrollTo({ x: todayIndex * (colWidth + GAP), animated: false });
  }, [firstDay, todayIndex, colWidth]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {colWidth ? (
        <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: GAP }}>
          {days.map((day) => {
            const dayEnd = addDaysIn(day, 1, timeZone);
            const items = occurrences
              .filter((o) => o.start < dayEnd && o.end > day)
              .sort((a, b) => Number(b.event.all_day) - Number(a.event.all_day) || a.start.getTime() - b.start.getTime());
            const isToday = sameDayIn(day, now, timeZone);
            const past = dayEnd <= now;
            const titleSize = fitTitle(
              single ? 16 : 14,
              items.map((o) => describeOccurrence(o, byId, categories).title),
              colWidth - 2 * (COL_PAD + CARD_PAD),
              11,
            );
            return (
              <View key={day.toISOString()} style={[styles.col, { width: colWidth }, isToday && { backgroundColor: colors.sageTint }]}>
                <View style={styles.head}>
                  <DayName
                    label={isToday ? 'Today' : formatDay(day, timeZone, 'EEE')}
                    hasEvents={items.length > 0}
                    textStyle={typeScale.small}
                    color={isToday ? colors.text : colors.textMuted}
                  />
                  <Text variant="heading" style={{ opacity: past ? 0.55 : 1 }}>
                    {formatDay(day, timeZone, 'd')}
                  </Text>
                </View>
                <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: GAP, paddingBottom: 170 }} showsVerticalScrollIndicator={false}>
                  {items.length === 0 ? (
                    <Text color={colors.textFaint} align="center" style={{ paddingTop: spacing.sm }}>
                      –
                    </Text>
                  ) : (
                    items.map((o) => {
                      const info = describeOccurrence(o, byId, categories);
                      const when = o.event.all_day
                        ? 'All day'
                        : o.start < day
                          ? `Until ${formatTime(o.end, timeZone)}`
                          : formatTime(o.start, timeZone);
                      return (
                        <Pressable
                          key={o.key}
                          onPress={() => onPressEvent(o)}
                          accessibilityRole="button"
                          accessibilityLabel={`${info.title}, ${formatDay(day, timeZone)}, ${when}`}
                          style={({ pressed }) => [
                            styles.card,
                            { backgroundColor: info.color, opacity: pressed ? 0.8 : o.end < now ? 0.55 : 1 },
                          ]}
                        >
                          <Text variant="small" style={{ opacity: 0.75 }} numberOfLines={1}>
                            {when}
                          </Text>
                          <Text variant="smallStrong" style={{ fontSize: titleSize, lineHeight: titleSize + 5 }} numberOfLines={4}>
                            {info.title}
                          </Text>
                          {info.people.length ? (
                            <View style={{ marginTop: 'auto', paddingTop: spacing.xs }}>
                              <AvatarStack people={info.people} size={22} max={3} />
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
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  col: { borderRadius: radius.lg, paddingHorizontal: COL_PAD },
  head: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.sm, gap: 2 },
  card: { borderRadius: radius.md, paddingHorizontal: CARD_PAD, paddingVertical: 7, minHeight: 84, overflow: 'hidden' },
});
