import { router } from 'expo-router';
import { CheckSquare } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Avatar, Button, Card, Chip, EmptyState, ErrorState, FormError, LoadingState, OfflineBanner, Row, Screen, Stack, Text, TextField } from '@/components/ui';
import { useAddShoppingItem, useShopping, useToggleShoppingItem } from '@/features/shopping/api';
import { Check, ShoppingBasket } from 'lucide-react-native';
import { usePeople } from '@/features/calendar/hooks';
import { useFamily } from '@/features/family/hooks';
import { taskBucket, type TaskBucket, type TaskRow } from '@/features/tasks/api';
import { useTasks, useToggleTask } from '@/features/tasks/hooks';
import { TaskItem } from '@/features/tasks/TaskItem';
import { colors, spacing } from '@/theme/tokens';

const SECTIONS: { key: TaskBucket; title: string }[] = [
  { key: 'overdue', title: 'Overdue' },
  { key: 'today', title: 'Today' },
  { key: 'upcoming', title: 'Upcoming' },
  { key: 'someday', title: 'No due date' },
  { key: 'done', title: 'Completed' },
];

export default function TasksScreen() {
  const { family, member } = useFamily();
  const tasks = useTasks(family.id);
  const toggle = useToggleTask(family.id);
  const { people, byId } = usePeople(family.id);
  const parents = people.filter((p) => p.kind === 'member');
  const [who, setWho] = useState<string | 'all' | 'mine'>('all');
  const [showDone, setShowDone] = useState(false);

  const grouped = useMemo(() => {
    const list = (tasks.data ?? []).filter((t) => {
      if (who === 'all') return true;
      const target = who === 'mine' ? member.id : who;
      return t.assignments.some((a) => a.member_id === target);
    });
    const map = new Map<TaskBucket, TaskRow[]>();
    for (const t of list) {
      const b = taskBucket(t);
      map.set(b, [...(map.get(b) ?? []), t]);
    }
    return map;
  }, [tasks.data, who, member.id]);

  const total = [...grouped.entries()].filter(([k]) => k !== 'done').reduce((n, [, v]) => n + v.length, 0);

  return (
    <Screen refreshControl={<RefreshControl refreshing={tasks.isRefetching} onRefresh={() => void tasks.refetch()} />}>
      <Row justify="space-between">
        <Text variant="title">Tasks</Text>
        <Button label="New task" tone="secondary" onPress={() => router.push('/task/new')} />
      </Row>
      <OfflineBanner />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        <Chip label="Everyone" selected={who === 'all'} onPress={() => setWho('all')} />
        <Chip label="Mine" selected={who === 'mine'} onPress={() => setWho('mine')} />
        {parents
          .filter((p) => p.id !== member.id)
          .map((p) => (
            <Chip key={p.id} label={p.name} color={p.color} selected={who === p.id} onPress={() => setWho(p.id)} leading={<Avatar name={p.name} color={p.color} size={18} />} />
          ))}
      </ScrollView>

      {tasks.isLoading ? (
        <LoadingState />
      ) : tasks.error && !tasks.data ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
      ) : total === 0 && !grouped.get('done')?.length ? (
        <Card>
          <EmptyState
            icon={<CheckSquare size={24} color={colors.sageDeep} />}
            title="No tasks yet"
            message="Book the pediatrician, buy nappies, renew the passport. Assign it and you'll both see who's on it."
            action={{ label: 'Add a task', onPress: () => router.push('/task/new') }}
          />
        </Card>
      ) : (
        SECTIONS.filter((s) => s.key !== 'done' || showDone).map((s) => {
          const list = grouped.get(s.key) ?? [];
          if (!list.length) return null;
          return (
            <Stack key={s.key} gap={spacing.xs}>
              <Text variant="caption" color={s.key === 'overdue' ? colors.danger : colors.textMuted}>
                {s.title} · {list.length}
              </Text>
              <Card style={{ paddingVertical: spacing.xs }}>
                {list.map((t) => (
                  <TaskItem
                    key={t.id}
                    task={t}
                    byId={byId}
                    timeZone={family.timezone}
                    onToggle={() => toggle.mutate({ id: t.id, completed: t.status !== 'done' })}
                    onPress={() => router.push({ pathname: '/task/new', params: { id: t.id } })}
                  />
                ))}
              </Card>
            </Stack>
          );
        })
      )}
      <ShoppingList familyId={family.id} />
      {(grouped.get('done')?.length ?? 0) > 0 ? (
        <Button label={showDone ? 'Hide completed' : `Show completed (${grouped.get('done')?.length})`} tone="ghost" onPress={() => setShowDone(!showDone)} />
      ) : null}
    </Screen>
  );
}

function ShoppingList({ familyId }: { familyId: string }) {
  const items = useShopping(familyId);
  const add = useAddShoppingItem(familyId);
  const toggle = useToggleShoppingItem(familyId);
  const [text, setText] = useState('');
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    add.mutate(t, { onSuccess: () => setText('') });
  };
  return (
    <Stack gap={spacing.sm}>
      <Row gap={spacing.sm}>
        <ShoppingBasket size={18} color={colors.text} />
        <Text variant="heading">Shopping list</Text>
      </Row>
      <Card>
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}>
            <TextField placeholder="Add milk, nappies…" value={text} onChangeText={setText} onSubmitEditing={submit} returnKeyType="done" />
          </View>
          <Button label="Add" onPress={submit} loading={add.isPending} disabled={!text.trim()} />
        </Row>
        <FormError error={add.error} />
        {(items.data ?? []).map((i) => (
          <Pressable
            key={i.id}
            onPress={() => toggle.mutate({ id: i.id, checked: !i.checked })}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: i.checked }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm }}
          >
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: i.checked ? colors.sageDeep : colors.borderStrong, backgroundColor: i.checked ? colors.sageDeep : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {i.checked ? <Check size={13} color={colors.surface} strokeWidth={3} /> : null}
            </View>
            <Text color={i.checked ? colors.textFaint : colors.text} style={i.checked ? { textDecorationLine: 'line-through' } : undefined}>
              {i.title}
            </Text>
          </Pressable>
        ))}
      </Card>
    </Stack>
  );
}
