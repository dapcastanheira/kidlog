import { zodResolver } from '@hookform/resolvers/zod';
import { eventSchema, REMINDER_PRESETS, type EventInput } from '@kidlog/shared';
import type { z } from 'zod';

type EventOutput = z.output<typeof eventSchema>;
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { DateTimeField } from '@/components/DateTimeField';
import { FormSheet } from '@/components/FormSheet';
import { Avatar, Button, Card, Chip, FieldLabel, FormError, LoadingState, Row, Stack, SwitchRow, Text, TextField } from '@/components/ui';
import {
  createEvent,
  fetchEvent,
  recurrenceFromRrule,
  saveOccurrenceOverride,
  updateEvent,
  type SaveEventInput,
  deleteEvent,
} from '@/features/calendar/api';
import { useCategories, usePeople } from '@/features/calendar/hooks';
import { useFamily } from '@/features/family/hooks';
import { fetchPreferences } from '@/features/notifications/api';
import { confirmAction } from '@/lib/confirm';
import { atLocalTime, inZone, nextHalfHour } from '@/lib/dates';
import { qk, queryClient } from '@/lib/query';
import { colors, spacing } from '@/theme/tokens';

const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Weekdays' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
] as const;

export default function EventForm() {
  const params = useLocalSearchParams<{ id?: string; at?: string; scope?: 'series' | 'occurrence'; day?: string }>();
  const { family, member } = useFamily();
  const tz = family.timezone;
  const isEdit = Boolean(params.id);
  const scope = params.scope ?? 'series';
  const { people } = usePeople(family.id);
  const categories = useCategories(family.id);

  const existing = useQuery({
    queryKey: qk.event(family.id, params.id ?? 'new'),
    queryFn: () => fetchEvent(params.id as string),
    enabled: isEdit,
  });

  const defaultStart = params.day ? atLocalTime(new Date(params.day), 9, 0, tz) : nextHalfHour(tz);
  const { control, handleSubmit, reset, setValue, getValues } = useForm<EventInput, unknown, EventOutput>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: '',
      description: '',
      location: '',
      categoryId: null,
      start: defaultStart,
      end: new Date(defaultStart.getTime() + 60 * 60_000),
      allDay: false,
      recurrence: 'none',
      memberIds: [member.id],
      childIds: [],
      reminderMinutes: [30],
    },
  });

  // New events start with the person's preferred reminder.
  const prefs = useQuery({
    queryKey: qk.notificationPrefs(family.id),
    queryFn: () => fetchPreferences(family.id),
    enabled: !isEdit,
  });
  const preferredReminder = prefs.data?.default_event_minutes_before;
  useEffect(() => {
    if (isEdit || preferredReminder == null) return;
    const current = getValues('reminderMinutes');
    if (current.length === 1 && current[0] === 30) setValue('reminderMinutes', [preferredReminder]);
  }, [isEdit, preferredReminder, getValues, setValue]);

  // Prefill when editing.
  useEffect(() => {
    const e = existing.data;
    if (!e) return;
    const duration = new Date(e.ends_at).getTime() - new Date(e.starts_at).getTime();
    const start = scope === 'occurrence' && params.at ? new Date(params.at) : new Date(e.starts_at);
    reset({
      title: e.title,
      description: e.description ?? '',
      location: e.location ?? '',
      categoryId: e.category_id,
      start,
      end: new Date(start.getTime() + duration),
      allDay: e.all_day,
      recurrence: recurrenceFromRrule(e.rrule),
      memberIds: e.attendees.filter((a) => a.member_id).map((a) => a.member_id as string),
      childIds: e.attendees.filter((a) => a.child_id).map((a) => a.child_id as string),
      reminderMinutes: e.reminders.map((r) => r.minutes_before),
    });
  }, [existing.data, reset, scope, params.at]);

  const allDay = useWatch({ control, name: 'allDay' });

  const save = useMutation({
    mutationFn: async (parsed: EventOutput) => {
      let start = parsed.start;
      let end = parsed.end;
      if (parsed.allDay) {
        start = atLocalTime(start, 0, 0, tz);
        end = new Date(atLocalTime(end, 0, 0, tz).getTime() + 86_400_000 - 1000);
      }
      const input: SaveEventInput = {
        familyId: family.id,
        title: parsed.title,
        description: parsed.description,
        location: parsed.location,
        categoryId: parsed.categoryId,
        start,
        end,
        allDay: parsed.allDay,
        timezone: tz,
        recurrence: parsed.recurrence,
        memberIds: parsed.memberIds,
        childIds: parsed.childIds,
        reminderMinutes: parsed.reminderMinutes,
      };
      if (!isEdit) return createEvent(input);
      if (scope === 'occurrence' && params.at) {
        await saveOccurrenceOverride(family.id, params.id as string, new Date(params.at), {
          title: parsed.title,
          description: parsed.description,
          location: parsed.location,
          start,
          end,
        });
      } else {
        await updateEvent(params.id as string, input);
      }
      return params.id as string;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.family(family.id) });
      router.back();
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteEvent(params.id as string),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: qk.family(family.id) });
      router.dismissAll();
    },
  });

  if (isEdit && existing.isLoading) return <LoadingState />;

  const toggleIn = (field: 'memberIds' | 'childIds', id: string) => {
    const list = getValues(field);
    setValue(field, list.includes(id) ? list.filter((x) => x !== id) : [...list, id], { shouldDirty: true });
  };

  return (
    <FormSheet
      title={isEdit ? (scope === 'occurrence' ? 'Edit this occurrence' : 'Edit event') : 'New event'}
      onSave={() => void handleSubmit((v) => save.mutate(v))()}
      saving={save.isPending}
    >
      <Controller
        control={control}
        name="title"
        render={({ field, fieldState }) => (
          <TextField
            placeholder="What's happening?"
            value={field.value}
            onChangeText={field.onChange}
            autoFocus={!isEdit}
            style={{ fontSize: 20, minHeight: 56 }}
            error={fieldState.error?.message}
            returnKeyType="done"
          />
        )}
      />

      {scope !== 'occurrence' ? (
        <Stack gap={spacing.sm}>
          <FieldLabel>Who is it for?</FieldLabel>
          <Controller
            control={control}
            name="memberIds"
            render={({ field: mf }) => (
              <Controller
                control={control}
                name="childIds"
                render={({ field: cf }) => (
                  <Row gap={spacing.sm} wrap>
                    {people.map((p) => {
                      const selected = p.kind === 'member' ? mf.value.includes(p.id) : cf.value.includes(p.id);
                      return (
                        <Chip
                          key={p.id}
                          label={p.name}
                          selected={selected}
                          color={p.color}
                          leading={<Avatar name={p.name} color={p.color} size={20} />}
                          onPress={() => toggleIn(p.kind === 'member' ? 'memberIds' : 'childIds', p.id)}
                        />
                      );
                    })}
                  </Row>
                )}
              />
            )}
          />
        </Stack>
      ) : (
        <Card tone="butter">
          <Text variant="small">Changes apply only to this date. The rest of the series stays the same.</Text>
        </Card>
      )}

      <Controller
        control={control}
        name="allDay"
        render={({ field }) => <SwitchRow label="All day" value={field.value} onChange={field.onChange} />}
      />
      <Controller
        control={control}
        name="start"
        render={({ field }) => (
          <DateTimeField
            label="Starts"
            value={field.value}
            timeZone={tz}
            showTime={!allDay}
            onChange={(d) => {
              const prevStart = field.value.getTime();
              const prevEnd = getValues('end').getTime();
              field.onChange(d);
              setValue('end', new Date(d.getTime() + Math.max(prevEnd - prevStart, 0)));
            }}
          />
        )}
      />
      <Controller
        control={control}
        name="end"
        render={({ field, fieldState }) => (
          <Stack gap={spacing.xs}>
            <DateTimeField label="Ends" value={field.value} timeZone={tz} showTime={!allDay} onChange={field.onChange} />
            {fieldState.error ? <Text variant="small" color={colors.danger}>{fieldState.error.message}</Text> : null}
          </Stack>
        )}
      />

      {scope !== 'occurrence' ? (
        <>
          <Stack gap={spacing.sm}>
            <FieldLabel>Category</FieldLabel>
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <Row gap={spacing.sm} wrap>
                  {(categories.data ?? [])
                    .filter((c) => !c.is_health)
                    .map((c) => (
                      <Chip key={c.id} label={c.name} color={c.color} selected={field.value === c.id} onPress={() => field.onChange(field.value === c.id ? null : c.id)} />
                    ))}
                </Row>
              )}
            />
            <Text variant="small" color={colors.textFaint}>
              Doctor visits and vaccinations have their own private forms in the + menu.
            </Text>
          </Stack>

          <Stack gap={spacing.sm}>
            <FieldLabel>Repeats</FieldLabel>
            <Controller
              control={control}
              name="recurrence"
              render={({ field }) => (
                <Row gap={spacing.sm} wrap>
                  {RECURRENCE_OPTIONS.map((o) => (
                    <Chip key={o.value} label={o.label} selected={field.value === o.value} onPress={() => field.onChange(o.value)} />
                  ))}
                </Row>
              )}
            />
          </Stack>

          <Stack gap={spacing.sm}>
            <FieldLabel>Remind everyone</FieldLabel>
            <Controller
              control={control}
              name="reminderMinutes"
              render={({ field }) => (
                <Row gap={spacing.sm} wrap>
                  {REMINDER_PRESETS.map((r) => {
                    const on = field.value.includes(r.minutes);
                    return (
                      <Chip
                        key={r.minutes}
                        label={r.label}
                        selected={on}
                        onPress={() => field.onChange(on ? field.value.filter((m) => m !== r.minutes) : [...field.value, r.minutes])}
                      />
                    );
                  })}
                </Row>
              )}
            />
          </Stack>
        </>
      ) : null}

      <Controller
        control={control}
        name="location"
        render={({ field }) => <TextField label="Location" placeholder="Optional" value={field.value ?? ''} onChangeText={field.onChange} />}
      />
      <Controller
        control={control}
        name="description"
        render={({ field }) => (
          <TextField label="Notes" placeholder="Anything to remember" value={field.value ?? ''} onChangeText={field.onChange} multiline />
        )}
      />
      <FormError error={save.error ?? remove.error} />
      {isEdit && scope !== 'occurrence' ? (
        <Button
          label={existing.data?.rrule ? 'Delete the whole series' : 'Delete event'}
          tone="danger"
          loading={remove.isPending}
          onPress={() => confirmAction('Delete this event?', 'Both parents and the family display will stop seeing it.', () => remove.mutate())}
        />
      ) : null}
      {inZone(new Date(), tz).getTimezoneOffset() !== new Date().getTimezoneOffset() ? (
        <Text variant="small" color={colors.textMuted}>
          Times are in your family's time zone ({tz}).
        </Text>
      ) : null}
    </FormSheet>
  );
}
