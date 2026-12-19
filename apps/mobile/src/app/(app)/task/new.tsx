import { zodResolver } from '@hookform/resolvers/zod';
import { taskSchema, type TaskInput } from '@kidlog/shared';
import type { z } from 'zod';

type TaskOutput = z.output<typeof taskSchema>;
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { DateTimeField } from '@/components/DateTimeField';
import { FormSheet } from '@/components/FormSheet';
import { Avatar, Button, Chip, FieldLabel, FormError, Row, Stack, TextField } from '@/components/ui';
import { recurrenceFromRrule } from '@/features/calendar/api';
import { usePeople } from '@/features/calendar/hooks';
import { useFamily } from '@/features/family/hooks';
import { deleteTask, saveTask } from '@/features/tasks/api';
import { useTaskCategories, useTasks } from '@/features/tasks/hooks';
import { addDaysIn, atLocalTime } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { spacing } from '@/theme/tokens';

export default function TaskForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family, member } = useFamily();
  const tz = family.timezone;
  const { people } = usePeople(family.id);
  const categories = useTaskCategories(family.id);
  const tasks = useTasks(family.id);
  const existing = id ? tasks.data?.find((t) => t.id === id) : undefined;

  const { control, handleSubmit, reset, setValue } = useForm<TaskInput, unknown, TaskOutput>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      description: '',
      categoryId: null,
      childId: null,
      priority: 'normal',
      dueAt: null,
      assigneeIds: [member.id],
      recurrence: 'none',
      reminderMinutes: null,
    },
  });

  useEffect(() => {
    if (!existing) return;
    reset({
      title: existing.title,
      description: existing.description ?? '',
      categoryId: existing.category_id,
      childId: existing.child_id,
      priority: existing.priority,
      dueAt: existing.due_at ? new Date(existing.due_at) : null,
      assigneeIds: existing.assignments.map((a) => a.member_id),
      recurrence: recurrenceFromRrule(existing.rrule),
      reminderMinutes: existing.reminder_minutes_before,
    });
  }, [existing, reset]);

  const dueAt = useWatch({ control, name: 'dueAt' });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: qk.tasks(family.id) });

  const save = useMutation({
    mutationFn: (p: TaskOutput) => {
      return saveTask({ familyId: family.id, timezone: tz, ...p }, id);
    },
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
  });
  const remove = useMutation({
    mutationFn: () => deleteTask(id as string),
    onSuccess: async () => {
      await invalidate();
      router.back();
    },
  });

  const quickDue = (days: number) => setValue('dueAt', atLocalTime(addDaysIn(new Date(), days, tz), 18, 0, tz));

  return (
    <FormSheet title={id ? 'Edit task' : 'New task'} onSave={() => void handleSubmit((v) => save.mutate(v))()} saving={save.isPending}>
      <Controller
        control={control}
        name="title"
        render={({ field, fieldState }) => (
          <TextField placeholder="What needs doing?" value={field.value} onChangeText={field.onChange} autoFocus={!id} style={{ fontSize: 20, minHeight: 56 }} error={fieldState.error?.message} />
        )}
      />
      <Stack gap={spacing.sm}>
        <FieldLabel>Who's on it?</FieldLabel>
        <Controller
          control={control}
          name="assigneeIds"
          render={({ field }) => (
            <Row gap={spacing.sm} wrap>
              {people
                .filter((p) => p.kind === 'member')
                .map((p) => (
                  <Chip key={p.id} label={p.name} color={p.color} selected={field.value[0] === p.id} onPress={() => field.onChange([p.id])} leading={<Avatar name={p.name} color={p.color} size={20} />} />
                ))}
              <Chip label="Anyone" selected={field.value.length === 0} onPress={() => field.onChange([])} />
            </Row>
          )}
        />
      </Stack>
      <Stack gap={spacing.sm}>
        <FieldLabel>Due</FieldLabel>
        <Row gap={spacing.sm} wrap>
          <Chip label="No date" selected={!dueAt} onPress={() => setValue('dueAt', null)} />
          <Chip label="Today" onPress={() => quickDue(0)} />
          <Chip label="Tomorrow" onPress={() => quickDue(1)} />
          <Chip label="In a week" onPress={() => quickDue(7)} />
        </Row>
        {dueAt ? (
          <Controller control={control} name="dueAt" render={({ field }) => <DateTimeField label="Due by" value={field.value ?? new Date()} timeZone={tz} onChange={field.onChange} />} />
        ) : null}
      </Stack>
      <Stack gap={spacing.sm}>
        <FieldLabel>Priority</FieldLabel>
        <Controller
          control={control}
          name="priority"
          render={({ field }) => (
            <Row gap={spacing.sm}>
              {(['low', 'normal', 'high'] as const).map((p) => (
                <Chip key={p} label={p[0]?.toUpperCase() + p.slice(1)} selected={field.value === p} onPress={() => field.onChange(p)} />
              ))}
            </Row>
          )}
        />
      </Stack>
      <Stack gap={spacing.sm}>
        <FieldLabel>Category</FieldLabel>
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => (
            <Row gap={spacing.sm} wrap>
              {(categories.data ?? []).map((c) => (
                <Chip key={c.id} label={c.name} color={c.color} selected={field.value === c.id} onPress={() => field.onChange(field.value === c.id ? null : c.id)} />
              ))}
            </Row>
          )}
        />
      </Stack>
      <Stack gap={spacing.sm}>
        <FieldLabel>About a child? (optional)</FieldLabel>
        <Controller
          control={control}
          name="childId"
          render={({ field }) => (
            <Row gap={spacing.sm} wrap>
              {people
                .filter((p) => p.kind === 'child')
                .map((p) => (
                  <Chip key={p.id} label={p.name} color={p.color} selected={field.value === p.id} onPress={() => field.onChange(field.value === p.id ? null : p.id)} />
                ))}
            </Row>
          )}
        />
      </Stack>
      {dueAt ? (
        <Stack gap={spacing.sm}>
          <FieldLabel>Repeats</FieldLabel>
          <Controller
            control={control}
            name="recurrence"
            render={({ field }) => (
              <Row gap={spacing.sm} wrap>
                {(['none', 'daily', 'weekly', 'monthly'] as const).map((r) => (
                  <Chip key={r} label={r === 'none' ? 'Never' : r[0]?.toUpperCase() + r.slice(1)} selected={field.value === r} onPress={() => field.onChange(r)} />
                ))}
              </Row>
            )}
          />
        </Stack>
      ) : null}
      <Controller
        control={control}
        name="description"
        render={({ field }) => <TextField label="Notes" value={field.value ?? ''} onChangeText={field.onChange} multiline />}
      />
      <FormError error={save.error ?? remove.error} />
      {id ? <Button label="Delete task" tone="danger" onPress={() => remove.mutate()} loading={remove.isPending} /> : null}
    </FormSheet>
  );
}
