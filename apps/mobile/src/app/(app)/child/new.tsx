import { zodResolver } from '@hookform/resolvers/zod';
import { childSchema, memberColorChoices, type ChildInput } from '@kidlog/shared';
import type { z } from 'zod';

type ChildOutput = z.output<typeof childSchema>;
import { useMutation } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { FormSheet } from '@/components/FormSheet';
import { ColorPicker, FieldLabel, FormError, Stack, TextField } from '@/components/ui';
import { createChild, updateChild } from '@/features/children/api';
import { useChildren } from '@/features/children/hooks';
import { useFamily } from '@/features/family/hooks';
import { qk, queryClient } from '@/lib/query';
import { spacing } from '@/theme/tokens';

export default function ChildForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { family } = useFamily();
  const children = useChildren(family.id);
  const existing = id ? children.data?.find((c) => c.id === id) : undefined;
  const nextColor = memberColorChoices[(2 + (children.data?.length ?? 0)) % memberColorChoices.length]?.value ?? '#F2C9B8';

  const { control, handleSubmit, reset } = useForm<ChildInput, unknown, ChildOutput>({
    resolver: zodResolver(childSchema),
    defaultValues: { firstName: '', lastName: '', dateOfBirth: null, gender: '', notes: '', importantInfo: '', color: nextColor },
  });

  useEffect(() => {
    if (existing) {
      reset({
        firstName: existing.first_name,
        lastName: existing.last_name ?? '',
        dateOfBirth: existing.date_of_birth,
        gender: existing.gender ?? '',
        notes: existing.notes ?? '',
        importantInfo: existing.important_info ?? '',
        color: existing.color,
      });
    }
  }, [existing, reset]);

  const save = useMutation({
    mutationFn: async (p: ChildOutput) => {
      const fields = {
        first_name: p.firstName,
        last_name: p.lastName,
        date_of_birth: p.dateOfBirth || null,
        gender: p.gender,
        notes: p.notes,
        important_info: p.importantInfo,
        color: p.color,
      };
      if (id) {
        await updateChild(id, fields);
        return id;
      }
      return (await createChild(family.id, fields)).id;
    },
    onSuccess: async (childId) => {
      await queryClient.invalidateQueries({ queryKey: qk.children(family.id) });
      router.back();
      if (!id) router.push({ pathname: '/child/[id]', params: { id: childId } });
    },
  });

  return (
    <FormSheet title={id ? 'Edit profile' : 'Add a child'} onSave={() => void handleSubmit((v) => save.mutate(v))()} saving={save.isPending}>
      <Controller
        control={control}
        name="firstName"
        render={({ field, fieldState }) => (
          <TextField label="First name" value={field.value} onChangeText={field.onChange} autoFocus={!id} error={fieldState.error?.message} />
        )}
      />
      <Controller
        control={control}
        name="dateOfBirth"
        render={({ field, fieldState }) => (
          <TextField
            label="Date of birth"
            placeholder="YYYY-MM-DD"
            value={field.value ?? ''}
            onChangeText={(t) => field.onChange(t.trim() === '' ? null : t.trim())}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
            error={fieldState.error ? 'Use the format 2022-03-14' : undefined}
          />
        )}
      />
      <Stack gap={spacing.sm}>
        <FieldLabel>Colour on the calendar</FieldLabel>
        <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
      </Stack>
      <Controller
        control={control}
        name="lastName"
        render={({ field }) => <TextField label="Last name (optional)" value={field.value ?? ''} onChangeText={field.onChange} />}
      />
      <Controller
        control={control}
        name="gender"
        render={({ field }) => <TextField label="Gender (optional)" value={field.value ?? ''} onChangeText={field.onChange} />}
      />
      <Controller
        control={control}
        name="importantInfo"
        render={({ field }) => (
          <TextField
            label="Important information"
            placeholder="Things every carer should know"
            value={field.value ?? ''}
            onChangeText={field.onChange}
            multiline
          />
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field }) => <TextField label="Notes" value={field.value ?? ''} onChangeText={field.onChange} multiline />}
      />
      <FormError error={save.error} />
    </FormSheet>
  );
}
