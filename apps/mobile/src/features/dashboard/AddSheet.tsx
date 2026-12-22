import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { ADD_ACTIONS, type AddKind } from '@/features/quick-add/actions';
import { colors, radius, spacing, touch, type as typeScale } from '@/theme/tokens';
import { SheetHeader, SheetNav, type AddFormProps } from './AddFormFrame';
import { AddAppointmentForm, AddEventForm, AddTaskForm, AddVaccinationForm } from './addForms';

/** Child profiles are added on a parent's phone, so the display leaves that one out. */
type DisplayAddKind = Exclude<AddKind, 'child'>;

const FORMS: Record<DisplayAddKind, (props: AddFormProps) => ReactNode> = {
  event: AddEventForm,
  task: AddTaskForm,
  appointment: AddAppointmentForm,
  vaccination: AddVaccinationForm,
};
const ACTIONS = ADD_ACTIONS.flatMap(({ kind, ...a }) => (kind === 'child' ? [] : [{ kind, ...a }]));

/** The family display's plus button: choose what to add, then fill in a short form. */
export function AddSheet({ onClose, ...form }: { onClose: () => void } & Omit<AddFormProps, 'onDone'>) {
  const [kind, setKind] = useState<DisplayAddKind | null>(null);
  const Form = kind ? FORMS[kind] : null;
  const back = () => setKind(null);

  return (
    <Modal transparent visible animationType="fade" onRequestClose={kind ? back : onClose} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, !Form && styles.menu]} onPress={() => undefined}>
          {Form ? (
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
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxl, width: 760, maxWidth: '94%', maxHeight: '94%', gap: spacing.sm },
  menu: { width: 600 },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.md, borderRadius: radius.lg },
  icon: { width: touch.wall, height: touch.wall, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
});
