import { ChevronLeft, X } from 'lucide-react-native';
import { createContext, use, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, FormError, Text } from '@/components/ui';
import type { EventCategory } from '@/features/calendar/api';
import type { Person } from '@/features/calendar/hooks';
import { colors, spacing, touch, type as typeScale } from '@/theme/tokens';

export interface AddFormProps {
  familyId: string;
  tz: string;
  people: Person[];
  categories: EventCategory[];
  /** Closes the whole sheet, after saving. */
  onDone: () => void;
}

export const SheetNav = createContext<{ onBack: () => void; onClose: () => void } | null>(null);

export function SheetHeader({ title, lines = 1, onBack, onClose }: { title: string; lines?: number; onBack?: () => void; onClose: () => void }) {
  return (
    <View style={styles.header}>
      {onBack ? (
        <Pressable onPress={onBack} style={styles.round} accessibilityRole="button" accessibilityLabel="Back">
          <ChevronLeft size={28} color={colors.text} />
        </Pressable>
      ) : null}
      <Text style={[typeScale.wallTitle, { flex: 1 }]} numberOfLines={lines}>
        {title}
      </Text>
      <Pressable onPress={onClose} style={styles.round} accessibilityRole="button" accessibilityLabel="Close">
        <X size={26} color={colors.text} />
      </Pressable>
    </View>
  );
}

/** Layout shared by every form in the sheet: title, scrolling fields, one big button. */
export function AddFormFrame({
  title,
  onSave,
  saving,
  error,
  saveLabel = 'Save',
  children,
}: {
  title: string;
  onSave: () => void;
  saving?: boolean;
  error?: unknown;
  saveLabel?: string;
  children: ReactNode;
}) {
  const nav = use(SheetNav);
  if (!nav) throw new Error('AddFormFrame must be used inside AddSheet');
  return (
    <>
      <SheetHeader title={title} onBack={nav.onBack} onClose={nav.onClose} />
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.md }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      <FormError error={error} />
      <Button label={saveLabel} size="lg" loading={saving} onPress={onSave} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  round: { width: touch.wall, height: touch.wall, borderRadius: touch.wall / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
