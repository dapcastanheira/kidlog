import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme/tokens';
import { Button, IconButton, Row, Text } from './ui';

/** Shared chrome for add/edit screens: title, close, sticky save button. */
export function FormSheet({
  title,
  children,
  onSave,
  saving,
  saveLabel = 'Save',
  disabled,
}: {
  title: string;
  children: ReactNode;
  onSave: () => void;
  saving?: boolean;
  saveLabel?: string;
  disabled?: boolean;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Row justify="space-between" style={styles.header}>
          <Text variant="heading">{title}</Text>
          <IconButton icon={<X size={20} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Close" tone="muted" />
        </Row>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        <View style={styles.footer}>
          <Button label={saveLabel} size="lg" onPress={onSave} loading={saving} disabled={disabled} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  body: { padding: spacing.xl, paddingTop: spacing.sm, gap: spacing.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  footer: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, maxWidth: 640, width: '100%', alignSelf: 'center' },
});
