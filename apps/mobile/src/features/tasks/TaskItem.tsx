import { Check, Flag } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Avatar, Row, Text } from '@/components/ui';
import { relativeDayLabel, formatTime } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme/tokens';
import type { Person } from '../calendar/hooks';
import { taskBucket, type TaskRow } from './api';

export function TaskItem({
  task,
  byId,
  timeZone,
  onToggle,
  onPress,
}: {
  task: TaskRow;
  byId: Map<string, Person>;
  timeZone: string;
  onToggle: () => void;
  onPress?: () => void;
}) {
  const done = task.status === 'done';
  const bucket = taskBucket(task);
  const assignee = task.assignments[0] ? byId.get(task.assignments[0].member_id) : undefined;
  const child = task.child_id ? byId.get(task.child_id) : undefined;
  const due = task.due_at ? new Date(task.due_at) : null;
  const dueLabel = due
    ? `${relativeDayLabel(due, timeZone)}${formatTime(due, timeZone) !== '00:00' ? ` · ${formatTime(due, timeZone)}` : ''}`
    : null;

  return (
    <Animated.View layout={LinearTransition}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && onPress && { opacity: 0.85 }]}
        accessibilityLabel={`${task.title}${assignee ? `, assigned to ${assignee.name}` : ''}${dueLabel ? `, due ${dueLabel}` : ''}`}
      >
        <Pressable
          onPress={onToggle}
          hitSlop={10}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: done }}
          accessibilityLabel={done ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
          style={[styles.check, done && styles.checkDone]}
        >
          {done ? <Check size={16} color={colors.surface} strokeWidth={3} /> : null}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            variant="bodyStrong"
            color={done ? colors.textFaint : colors.text}
            style={done ? { textDecorationLine: 'line-through' } : undefined}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          <Row gap={spacing.sm} wrap>
            {dueLabel ? (
              <Text variant="small" color={bucket === 'overdue' ? colors.danger : colors.textMuted}>
                {bucket === 'overdue' ? `Overdue · ${dueLabel}` : dueLabel}
              </Text>
            ) : null}
            {child ? (
              <Text variant="small" color={colors.textMuted}>
                for {child.name}
              </Text>
            ) : null}
            {task.priority === 'high' && !done ? (
              <Row gap={2}>
                <Flag size={12} color={colors.danger} />
                <Text variant="small" color={colors.danger}>
                  High
                </Text>
              </Row>
            ) : null}
          </Row>
        </View>
        {assignee ? <Avatar name={assignee.name} color={assignee.color} size={30} /> : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  check: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: colors.sageDeep, borderColor: colors.sageDeep },
});
