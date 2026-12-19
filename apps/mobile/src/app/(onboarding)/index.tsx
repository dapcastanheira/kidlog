import { zodResolver } from '@hookform/resolvers/zod';
import { deviceTimeZone, familySchema, memberColorChoices } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button, Card, ColorPicker, FieldLabel, FormError, Screen, Segmented, Stack, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { createFamily } from '@/features/family/api';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { useFamilyStore } from '@/stores/family';
import { colors, spacing } from '@/theme/tokens';

type Values = z.infer<typeof familySchema>;

export default function Onboarding() {
  const { session } = useAuth();
  const pendingInvite = useFamilyStore((s) => s.pendingInviteToken);
  const setActive = useFamilyStore((s) => s.setActiveFamilyId);
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [inviteText, setInviteText] = useState('');

  useEffect(() => {
    if (pendingInvite) router.push({ pathname: '/invite/[token]', params: { token: pendingInvite } });
  }, [pendingInvite]);

  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(familySchema),
    defaultValues: {
      name: '',
      displayName: (session?.user.user_metadata?.display_name as string | undefined) ?? '',
      color: memberColorChoices[0].value,
      timezone: deviceTimeZone(),
    },
  });

  const create = useMutation({
    mutationFn: createFamily,
    onSuccess: async (familyId) => {
      setActive(familyId);
      await queryClient.invalidateQueries({ queryKey: qk.memberships(session?.user.id) });
    },
  });

  const openInvite = () => {
    const token = inviteText.trim().replace(/^.*invite\//, '');
    if (token) router.push({ pathname: '/invite/[token]', params: { token } });
  };

  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      <Stack gap={spacing.xs}>
        <Text variant="caption" color={colors.sageDeep}>
          Welcome
        </Text>
        <Text variant="title">Let's set up your family</Text>
      </Stack>
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'create', label: 'Start a new family' },
          { value: 'join', label: 'Join with an invite' },
        ]}
      />

      {mode === 'create' ? (
        <Stack gap={spacing.lg}>
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <TextField
                label="Family name"
                placeholder="The Silvas"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="displayName"
            render={({ field, fieldState }) => (
              <TextField
                label="What should the family call you?"
                placeholder="Dad, Daniel…"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Stack gap={spacing.sm}>
            <FieldLabel>Your colour on the calendar</FieldLabel>
            <Controller control={control} name="color" render={({ field }) => <ColorPicker value={field.value} onChange={field.onChange} />} />
          </Stack>
          <Controller
            control={control}
            name="timezone"
            render={({ field }) => (
              <Text variant="small" color={colors.textMuted}>
                Time zone: {field.value}. You can change it later in Settings.
              </Text>
            )}
          />
          <FormError error={create.error} />
          <Button label="Create family" size="lg" loading={create.isPending} onPress={() => void handleSubmit((v) => create.mutate(v))()} />
        </Stack>
      ) : (
        <Stack gap={spacing.lg}>
          <Card tone="muted">
            <Text variant="small" color={colors.textMuted}>
              Ask the parent who set up KIDLOG to open Settings, then "Invite a parent", and send you the link. Opening the link on
              this phone brings you straight here, or paste it below.
            </Text>
          </Card>
          <TextField
            label="Invite link"
            placeholder="kidlog://invite/…"
            value={inviteText}
            onChangeText={setInviteText}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button label="Continue" size="lg" disabled={!inviteText.trim()} onPress={openInvite} />
        </Stack>
      )}

      <Button label="Sign out" tone="ghost" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
