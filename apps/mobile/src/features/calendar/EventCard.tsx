import { describeRrule } from '@kidlog/shared';
import { MapPin, Repeat, ShieldCheck } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { AvatarStack, Row, Text } from '@/components/ui';
import { formatTime } from '@/lib/dates';
import { colors, radius, shadow, spacing } from '@/theme/tokens';
import type { EventCategory, EventOccurrence } from './api';
import { describeOccurrence, type Person } from './hooks';

export function EventCard({
  occ,
  timeZone,
  byId,
  categories,
  onPress,
  compact,
}: {
  occ: EventOccurrence;
  timeZone: string;
  byId: Map<string, Person>;
  categories: Map<string, EventCategory>;
  onPress?: () => void;
  compact?: boolean;
}) {
  const { people, category, color, title, location } = describeOccurrence(occ, byId, categories);
  const isHealth = occ.event.sensitivity === 'health';
  const timeLabel = occ.event.all_day ? 'All day' : formatTime(occ.start, timeZone);
  const endLabel = occ.event.all_day ? null : formatTime(occ.end, timeZone);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${timeLabel}${people.length ? `, for ${people.map((p) => p.name).join(' and ')}` : ''}`}
      style={({ pressed }) => [styles.card, shadow.soft, pressed && { opacity: 0.85 }]}
    >
      <View style={[styles.stripe, { backgroundColor: color }]} />
      <View style={styles.time}>
        <Text variant="bodyStrong">{timeLabel}</Text>
        {endLabel && !compact ? (
          <Text variant="small" color={colors.textMuted}>
            {endLabel}
          </Text>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Row gap={spacing.sm} wrap>
          {category ? (
            <View style={[styles.tag, { backgroundColor: `${category.color}66` }]}>
              <Text variant="small" color={colors.text}>
                {category.name}
              </Text>
            </View>
          ) : null}
          {occ.isRecurring && !compact ? (
            <Row gap={3}>
              <Repeat size={12} color={colors.textMuted} />
              <Text variant="small" color={colors.textMuted}>
                {describeRrule(occ.event.rrule)}
              </Text>
            </Row>
          ) : null}
          {isHealth ? (
            <Row gap={3}>
              <ShieldCheck size={12} color={colors.textMuted} />
              <Text variant="small" color={colors.textMuted}>
                Private
              </Text>
            </Row>
          ) : null}
        </Row>
        {location && !compact ? (
          <Row gap={4}>
            <MapPin size={12} color={colors.textMuted} />
            <Text variant="small" color={colors.textMuted} numberOfLines={1} style={{ flex: 1 }}>
              {location}
            </Text>
          </Row>
        ) : null}
      </View>
      {people.length ? <AvatarStack people={people} size={26} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingRight: spacing.md,
    overflow: 'hidden',
  },
  stripe: { width: 5, alignSelf: 'stretch', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  time: { width: 52 },
  tag: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: radius.pill },
});
