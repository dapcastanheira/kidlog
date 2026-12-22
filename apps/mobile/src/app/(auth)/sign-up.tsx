import { Platform } from 'react-native';
import { zodResolver } from '@hookform/resolvers/zod';
import { signUpSchema } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button, Card, FormError, IconButton, Screen, Stack, Text, TextField } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

type Values = z.infer<typeof signUpSchema>;

export default function SignUp() {
  const [needsConfirmation, setNeedsConfirmation] = useState<string | null>(null);
  const { control, handleSubmit } = useForm<Values>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });
  const signUp = useMutation({
    mutationFn: async (v: Values) => {
      const { data, error } = await supabase.auth.signUp({
        email: v.email.trim(),
        password: v.password,
        options: {
          data: { display_name: v.displayName.trim() },
          // In the browser, the confirmation link (if enabled) returns to this site.
          ...(Platform.OS === 'web' && typeof window !== 'undefined'
            ? { emailRedirectTo: window.location.origin }
            : {}),
        },
      });
      if (error) throw error;
      // When email confirmation is on, there is no session until the link is opened.
      if (!data.session) setNeedsConfirmation(v.email.trim());
    },
  });

  if (needsConfirmation) {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 520, width: '100%', alignSelf: 'center' }}>
        <Card tone="sage">
          <Stack gap={spacing.sm}>
            <Text variant="heading">Check your inbox</Text>
            <Text>
              We sent a confirmation link to {needsConfirmation}. Open it on this phone, then come back and sign in.
            </Text>
          </Stack>
        </Card>
        <Button label="Go to sign in" onPress={() => router.replace('/(auth)/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 520, width: '100%', alignSelf: 'center' }}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
      <Stack gap={spacing.xs}>
        <Text variant="title">Create your account</Text>
        <Text color={colors.textMuted}>You'll set up your family or join one in the next step.</Text>
      </Stack>
      <Controller
        control={control}
        name="displayName"
        render={({ field, fieldState }) => (
          <TextField
            label="Your first name"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoComplete="given-name"
            textContentType="givenName"
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <TextField
            label="Email"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            error={fieldState.error?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <TextField
            label="Password"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint="At least 8 characters"
            error={fieldState.error?.message}
          />
        )}
      />
      <FormError error={signUp.error} />
      <Button label="Create account" size="lg" loading={signUp.isPending} onPress={() => void handleSubmit((v) => signUp.mutate(v))()} />
      <Text variant="small" color={colors.textMuted} align="center">
        KIDLOG stores only what you add. You can export or delete your data at any time in Settings.
      </Text>
    </Screen>
  );
}
