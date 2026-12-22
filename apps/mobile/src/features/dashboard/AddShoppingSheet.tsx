import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Button, FormError, Text, TextField } from '@/components/ui';
import { useAddShoppingItemFromDisplay } from '@/features/shopping/api';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import { SheetHeader } from './AddFormFrame';

/** Adds to the shopping list from the family display. Stays open, so several items go in one after the other. */
export function AddShoppingForm({ familyId, onBack, onClose }: { familyId: string; onBack?: () => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [added, setAdded] = useState<string[]>([]);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const add = useAddShoppingItemFromDisplay(familyId);

  const submit = () => {
    const title = text.trim();
    if (!title || add.isPending) return;
    add.mutate(title, {
      onSuccess: () => {
        setAdded((list) => [...list, title]);
        setText('');
        input.current?.focus();
      },
    });
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <SheetHeader title="Add to shopping list" onBack={onBack} onClose={onClose} />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <TextField
            ref={input}
            placeholder="Milk, nappies…"
            value={text}
            onChangeText={setText}
            onSubmitEditing={submit}
            submitBehavior="submit"
            returnKeyType="done"
            maxLength={120}
            autoFocus
            style={styles.input}
          />
        </View>
        <Button label="Add" size="lg" onPress={submit} loading={add.isPending} disabled={!text.trim()} />
      </View>
      <FormError error={add.error} />
      {added.length ? (
        <Text style={[typeScale.wallSmall, { color: colors.textMuted }]} accessibilityLiveRegion="polite">
          Added: {added.join(', ')}
        </Text>
      ) : null}
    </View>
  );
}

/** The same form in its own window, for the plus next to the shopping list. */
export function AddShoppingSheet({ familyId, onClose }: { familyId: string; onClose: () => void }) {
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <AddShoppingForm familyId={familyId} onClose={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Near the top, so the on-screen keyboard doesn't cover it.
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', paddingTop: 48 },
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxl, width: 640, maxWidth: '94%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  input: { fontSize: 22, minHeight: 60 },
});
