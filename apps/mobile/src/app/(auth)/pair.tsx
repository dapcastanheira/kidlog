import { zodResolver } from '@hookform/resolvers/zod';
import { pairingCodeSchema } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronLeft, Tablet } from 'lucide-react-native';
import { Controller, useForm } from 'react-hook-form';
import { View } from 'react-native';
import type { z } from 'zod';
import { Button, Card, FormError, IconButton, Screen, Stack, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { qk, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

type Values = z.infer<typeof pairingCodeSchema>;

/**
 * Tablet pairing. The tablet signs in anonymously (a persistent device
 * session), then redeems the 6-digit code a parent created on their phone.
 */
export default function PairTablet() {
  const { session } = useAuth();
  const { control, handleSubmit } = useForm<Values>({ resolver: zodResolver(pairingCodeSchema), defaultValues: { code: '' } });

  const pair = useMutation({
    mutationFn: async ({ code }: Values) => {
      let userId = session?.user.id;
      if (!session) {
        const { data, error } = await supabase.auth.signInAnonymously({ options: { data: { display_name: 'Family display' } } });
        if (error) throw error;
        userId = data.user?.id;
      }
      const { error } = await supabase.rpc('redeem_pairing_code', { p_code: code });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: qk.memberships(userId) });
    },
  });

  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 560, width: '100%', alignSelf: 'center' }}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
      <View style={{ alignItems: 'flex-start', gap: spacing.md }}>
        <View
          style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.sageTint, alignItems: 'center', justifyContent: 'center' }}
        >
          <Tablet size={26} color={colors.sageDeep} />
        </View>
        <Text variant="title">Set up the family display</Text>
        <Text color={colors.textMuted}>
          On a parent's phone, open Settings, then Family display, and tap "Pair a tablet". Enter the 6-digit code shown there.
        </Text>
      </View>
      <Controller
        control={control}
        name="code"
        render={({ field, fieldState }) => (
          <TextField
            label="Pairing code"
            value={field.value}
            onChangeText={(t) => field.onChange(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            style={{ fontSize: 28, letterSpacing: 8, textAlign: 'center' }}
            error={fieldState.error?.message}
          />
        )}
      />
      <FormError error={pair.error} />
      <Button label="Pair this device" size="lg" loading={pair.isPending} onPress={() => void handleSubmit((v) => pair.mutate(v))()} />
      <Card tone="muted">
        <Stack gap={spacing.xs}>
          <Text variant="smallStrong">What the display can do</Text>
          <Text variant="small" color={colors.textMuted}>
            Show the family calendar, tasks and shopping list, tick things off and add new entries. It never shows medical details, and it can't
            edit events or children.
          </Text>
        </Stack>
      </Card>
    </Screen>
  );
}
