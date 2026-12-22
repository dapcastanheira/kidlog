import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar, Text } from '@/components/ui';
import type { EventCategory, EventOccurrence } from '@/features/calendar/api';
import { describeOccurrence, type Person } from '@/features/calendar/hooks';
import { formatDay, formatTime, relativeDayLabel, sameDayIn } from '@/lib/dates';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import type { WallTheme } from './widgets';

/**
 * One column per family member (parents and children), with that person's
 * upcoming events listed by date. Events with nobody attached go in "Everyone".
 */
export function PeopleBoard({
  people,
  occurrences,
  tz,
  byId,
  categories,
  privacy,
  onPressEvent,
  theme,
}: {
  people: Person[];
  occurrences: EventOccurrence[];
  tz: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  privacy: boolean;
  onPressEvent: (o: EventOccurrence) => void;
  theme: WallTheme;
}) {
  const now = Date.now();
  const upcoming = occurrences.filter((o) => o.end.getTime() > now).sort((a, b) => a.start.getTime() - b.start.getTime());
  const everyone = upcoming.filter((o) => o.event.attendees.length === 0);
  const columns: { key: string; name: string; color: string; items: EventOccurrence[] }[] = people.map((p) => ({
    key: p.id,
    name: p.name,
    color: p.color,
    items: upcoming.filter((o) => o.event.attendees.some((a) => a.member_id === p.id || a.child_id === p.id)),
  }));
  if (everyone.length) columns.push({ key: 'everyone', name: 'Everyone', color: colors.sage, items: everyone });

  if (columns.length === 0) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[typeScale.wallBody, { color: theme.muted }]}>Add family members and children from a parent's phone to see their lists here.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row', gap: spacing.lg }}>
      {columns.map((col) => (
        <View key={col.key} style={[styles.column, { backgroundColor: theme.surface }]}>
          <View style={[styles.head, { borderBottomColor: col.color }]}>
            <Avatar name={col.name} color={col.color} size={44} />
            <Text style={[typeScale.wallHeading, { color: theme.text, flex: 1 }]} numberOfLines={1}>
              {col.name}
            </Text>
            <Text style={[typeScale.wallSmall, { color: theme.muted }]}>{col.items.length || ''}</Text>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.xs, paddingBottom: spacing.md }} showsVerticalScrollIndicator={false}>
            {col.items.length === 0 ? (
              <Text style={[typeScale.wallSmall, { color: theme.muted, paddingTop: spacing.md }]}>Nothing coming up</Text>
            ) : (
              col.items.map((o, i) => {
                const info = describeOccurrence(o, byId, categories);
                const prev = col.items[i - 1];
                const newDay = !prev || !sameDayIn(prev.start, o.start, tz);
                const dayLabel = relativeDayLabel(o.start, tz);
                const showDate = dayLabel === 'Today' || dayLabel === 'Tomorrow' ? `${dayLabel} · ${formatDay(o.start, tz, 'EEE d MMM')}` : formatDay(o.start, tz, 'EEEE d MMM');
                return (
                  <View key={o.key}>
                    {newDay ? <Text style={[styles.date, { color: theme.muted }]}>{showDate}</Text> : null}
                    <Pressable
                      onPress={() => onPressEvent(o)}
                      style={[styles.row, { borderLeftColor: info.color }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${privacy ? 'Busy' : info.title}, ${formatDay(o.start, tz)}`}
                    >
                      <Text style={[typeScale.wallSmall, { color: theme.muted, width: 56 }]}>{o.event.all_day ? 'All day' : formatTime(o.start, tz)}</Text>
                      <Text style={[typeScale.wallBody, { color: theme.text, flex: 1 }]} numberOfLines={2}>
                        {privacy ? 'Busy' : info.title}
                      </Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { flex: 1, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.md, borderBottomWidth: 3 },
  date: { fontSize: 14, lineHeight: 18, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: spacing.md, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderLeftWidth: 5, borderRadius: 3, paddingLeft: spacing.sm, paddingVertical: 6 },
});
