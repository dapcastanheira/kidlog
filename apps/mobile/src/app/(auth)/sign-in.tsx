import { zodResolver } from '@hookform/resolvers/zod';
import { signInSchema } from '@kidlog/shared';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button, FormError, IconButton, Screen, Stack, Text, TextField } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, spacing } from '@/theme/tokens';

type Values = z.infer<typeof signInSchema>;

export default function SignIn() {
  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });
  const signIn = useMutation({
    mutationFn: async (v: Values) => {
      const { error } = await supabase.auth.signInWithPassword({ email: v.email.trim(), password: v.password });
      if (error) throw error;
    },
  });

  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ maxWidth: 520, width: '100%', alignSelf: 'center' }}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Back" />
      <Stack gap={spacing.xs}>
        <Text variant="title">Welcome back</Text>
        <Text color={colors.textMuted}>Sign in to see your family's calendar.</Text>
      </Stack>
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
            autoComplete="current-password"
            textContentType="password"
            error={fieldState.error?.message}
            onSubmitEditing={() => void handleSubmit((v) => signIn.mutate(v))()}
          />
        )}
      />
      <FormError error={signIn.error} />
      <Button
        label="Sign in"
        size="lg"
        loading={signIn.isPending || formState.isSubmitting}
        onPress={() => void handleSubmit((v) => signIn.mutate(v))()}
      />
      <Button label="New to KIDLOG? Create an account" tone="ghost" onPress={() => router.replace('/(auth)/sign-up')} />
    </Screen>
  );
}
