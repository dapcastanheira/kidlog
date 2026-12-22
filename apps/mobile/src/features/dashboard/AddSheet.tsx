import { ShoppingBasket } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { ADD_ACTIONS, type AddKind } from '@/features/quick-add/actions';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';
import { SheetHeader, SheetNav, type AddFormProps } from './AddFormFrame';
import { AddShoppingForm } from './AddShoppingSheet';
import { AddAppointmentForm, AddEventForm, AddTaskForm, AddVaccinationForm } from './addForms';

/** Child profiles are added on a parent's phone, so the display leaves that one out. */
type DisplayAddKind = Exclude<AddKind, 'child'>;

const FORMS: Record<DisplayAddKind, (props: AddFormProps) => ReactNode> = {
  event: AddEventForm,
  task: AddTaskForm,
  appointment: AddAppointmentForm,
  vaccination: AddVaccinationForm,
};
/** The phones add shopping items on the Tasks tab, so only the display has this entry. */
const SHOPPING = { kind: 'shopping' as const, label: 'Shopping item', hint: 'Add to the shopping list', icon: ShoppingBasket, tint: colors.lavenderTint };
const ACTIONS = [...ADD_ACTIONS.flatMap(({ kind, ...a }) => (kind === 'child' ? [] : [{ kind, ...a }])), SHOPPING];

/** The family display's plus button: choose what to add, then fill in a short form. */
export function AddSheet({ onClose, ...form }: { onClose: () => void } & Omit<AddFormProps, 'onDone'>) {
  const [kind, setKind] = useState<DisplayAddKind | 'shopping' | null>(null);
  const back = () => setKind(null);
  const shopping = kind === 'shopping';
  const Form = kind && !shopping ? FORMS[kind] : null;

  return (
    <Modal transparent visible animationType="fade" onRequestClose={kind ? back : onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={[styles.backdrop, shopping && styles.backdropTop]} onPress={onClose}>
        <Pressable style={[styles.sheet, !Form && styles.menu]} onPress={() => undefined}>
          {shopping ? (
            <AddShoppingForm familyId={form.familyId} onBack={back} onClose={onClose} />
          ) : Form ? (
            <SheetNav value={{ onBack: back, onClose }}>
              <Form {...form} onDone={onClose} />
            </SheetNav>
          ) : (
            <>
              <SheetHeader title="Add to KIDLOG" onClose={onClose} />
              <ScrollView style={{ flexShrink: 1 }}>
                {ACTIONS.map((a) => (
                  <Pressable key={a.kind} onPress={() => setKind(a.kind)} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfaceMuted }]}>
                    <View style={[styles.icon, { backgroundColor: a.tint }]}>
                      <a.icon size={28} color={colors.text} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={typeScale.wallBody}>{a.label}</Text>
                      <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>{a.hint}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  // Near the top, so the on-screen keyboard doesn't cover the one text box.
  backdropTop: { justifyContent: 'flex-start', paddingTop: 48 },
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxl, width: 760, maxWidth: '94%', maxHeight: '94%', gap: spacing.sm },
  menu: { width: 600 },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.md, borderRadius: radius.lg },
  icon: { width: touch.wall, height: touch.wall, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
});
