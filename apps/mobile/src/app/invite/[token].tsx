import { memberColorChoices } from '@kidlog/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Button, Card, ColorPicker, EmptyState, ErrorState, FieldLabel, FormError, LoadingState, Screen, Stack, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { acceptInvitation, previewInvitation } from '@/features/family/api';
import { useActiveMembership } from '@/features/family/hooks';
import { qk, queryClient } from '@/lib/query';
import { useFamilyStore } from '@/stores/family';
import { colors, spacing } from '@/theme/tokens';

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session, isDevice } = useAuth();
  const { membership } = useActiveMembership();
  const setPending = useFamilyStore((s) => s.setPendingInviteToken);
  const setActive = useFamilyStore((s) => s.setActiveFamilyId);
  const [name, setName] = useState((session?.user.user_metadata?.display_name as string | undefined) ?? '');
  const [color, setColor] = useState<string>(memberColorChoices[1].value);

  // Not signed in yet: remember the invite and send them to create an account.
  useEffect(() => {
    if (!session && token) {
      setPending(token);
      router.replace('/(auth)/sign-up');
    }
  }, [session, token, setPending]);

  const preview = useQuery({
    queryKey: ['invite-preview', token],
    queryFn: () => previewInvitation(token as string),
    enabled: Boolean(session && token && !isDevice),
  });

  const accept = useMutation({
    mutationFn: () => acceptInvitation(token as string, name, color),
    onSuccess: async (familyId) => {
      setPending(null);
      setActive(familyId);
      await queryClient.invalidateQueries({ queryKey: qk.memberships(session?.user.id) });
      router.replace('/');
    },
  });

  if (!session) return <LoadingState />;
  if (isDevice) {
    return (
      <Screen edges={['top', 'bottom']}>
        <EmptyState title="Open this invite on your phone" message="Family displays can't join as a parent." />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      {preview.isLoading ? (
        <LoadingState label="Checking your invitation…" />
      ) : preview.error ? (
        <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
      ) : !preview.data ? (
        <EmptyState
          title="This invitation can't be used"
          message="It may have expired, been used already, or been cancelled. Ask for a new link."
          action={{
            label: 'Back',
            onPress: () => {
              setPending(null);
              router.replace('/');
            },
          }}
        />
      ) : (
        <Stack gap={spacing.lg}>
          <Stack gap={spacing.xs}>
            <Text variant="caption" color={colors.sageDeep}>
              You're invited
            </Text>
            <Text variant="title">Join {preview.data.family_name}</Text>
            <Text color={colors.textMuted}>
              {preview.data.invited_by_name || 'A parent'} invited you as a parent. You'll share the calendar, tasks and children's
              records.
            </Text>
          </Stack>
          {membership ? (
            <Card tone="butter">
              <Text variant="small">You're already in {membership.family.name}. Joining adds a second family to your account.</Text>
            </Card>
          ) : null}
          <TextField label="What should the family call you?" placeholder="Mum, Ana…" value={name} onChangeText={setName} />
          <Stack gap={spacing.sm}>
            <FieldLabel>Your colour on the calendar</FieldLabel>
            <ColorPicker value={color} onChange={setColor} />
          </Stack>
          <FormError error={accept.error} />
          <Button label="Join family" size="lg" loading={accept.isPending} disabled={!name.trim()} onPress={() => accept.mutate()} />
          <Button
            label="Not now"
            tone="ghost"
            onPress={() => {
              setPending(null);
              router.replace('/');
            }}
          />
        </Stack>
      )}
    </Screen>
  );
}
