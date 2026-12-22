import { describeRrule } from '@kidlog/shared';
import { Pencil, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AvatarStack, Button, FormError, Text } from '@/components/ui';
import type { EventCategory, EventOccurrence } from '@/features/calendar/api';
import { describeOccurrence, type Person } from '@/features/calendar/hooks';
import { formatDay, formatTime } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import { SheetHeader, SheetNav } from './AddFormFrame';
import { EventForm, MoveAppointmentForm, useDisplaySave } from './addForms';

type Step = 'details' | 'edit' | 'edit-one' | 'edit-all' | 'delete' | 'delete-one' | 'delete-all';

/** An event on the family display: its details, plus edit and delete. */
export function EventSheet({
  occ,
  onClose,
  familyId,
  tz,
  people,
  byId,
  categoryList,
  categories,
  privacy,
}: {
  occ: EventOccurrence;
  onClose: () => void;
  familyId: string;
  tz: string;
  people: Person[];
  byId: Map<string, Person>;
  categoryList: EventCategory[];
  categories: Map<string, EventCategory>;
  privacy: boolean;
}) {
  const [step, setStep] = useState<Step>('details');
  const d = describeOccurrence(occ, byId, categories);
  const isHealth = occ.event.sensitivity === 'health';
  const isVaccination = isHealth && d.category?.key === 'vaccination';
  const day = formatDay(occ.start, tz);
  const repeats = describeRrule(occ.event.rrule);
  const form = { familyId, tz, people, categories: categoryList, onDone: onClose };
  const back = () => setStep('details');
  // Repeating events first ask whether it is about this date or all of them.
  const start = (action: 'edit' | 'delete') => setStep(occ.isRecurring ? action : `${action}-all`);

  let content: ReactNode;
  if (step === 'edit-all' || step === 'edit-one') {
    content = isHealth ? <MoveAppointmentForm {...form} occ={occ} /> : <EventForm {...form} edit={{ occ, scope: step === 'edit-one' ? 'occurrence' : 'series' }} />;
  } else if (step === 'edit' || step === 'delete') {
    const verb = step === 'edit' ? 'Edit' : 'Delete';
    content = (
      <>
        <SheetHeader title={`${verb} which dates?`} onBack={back} onClose={onClose} />
        <Text style={[typeScale.wallBody, { color: colors.textMuted }]}>
          {d.title} repeats. {repeats}.
        </Text>
        <Button label={`Only ${day}`} tone="secondary" size="lg" onPress={() => setStep(`${step}-one`)} />
        <Button label="All dates" tone="secondary" size="lg" onPress={() => setStep(`${step}-all`)} />
      </>
    );
  } else if (step === 'delete-one' || step === 'delete-all') {
    content = (
      <ConfirmDelete
        familyId={familyId}
        occ={occ}
        onlyThisDate={step === 'delete-one'}
        title={d.title}
        message={
          step === 'delete-one'
            ? `Only ${day} is removed. The other dates stay.`
            : isVaccination
              ? 'Only this calendar reminder is removed. The vaccination record stays on the parents\' phones.'
              : isHealth
                ? 'It is removed from the calendar, together with its private details on the parents\' phones.'
                : occ.isRecurring
                  ? 'Every date is removed, on this display and on the parents\' phones.'
                  : 'It is removed from this display and from the parents\' phones.'
        }
        onBack={back}
        onClose={onClose}
      />
    );
  } else {
    content = (
      <>
        <SheetHeader title={privacy ? 'Busy' : d.title} lines={3} onClose={onClose} />
        <View style={{ flexDirection: 'row', gap: spacing.lg }}>
          <View style={{ width: 10, borderRadius: 5, backgroundColor: d.color }} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Text style={typeScale.wallBody}>
              {day} · {occ.event.all_day ? 'All day' : `${formatTime(occ.start, tz)} to ${formatTime(occ.end, tz)}`}
            </Text>
            {occ.isRecurring ? <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>{repeats}</Text> : null}
            {d.location && !privacy ? <Text style={[typeScale.wallBody, { color: colors.textMuted }]}>{d.location}</Text> : null}
            {d.category ? <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>{d.category.name}</Text> : null}
            {isHealth ? (
              <Text style={[typeScale.wallSmall, { color: colors.textMuted }]}>
                {isVaccination ? "Details are private. Change the date on a parent's phone." : "Details are private. Open KIDLOG on a parent's phone to see them."}
              </Text>
            ) : null}
            {d.people.length ? <AvatarStack people={d.people} size={44} /> : null}
          </View>
        </View>
        {/* In privacy mode the forms would show what the display is hiding. */}
        {privacy ? null : (
          <View style={styles.actions}>
            {isVaccination ? null : (
              <Button label={isHealth ? 'Change time' : 'Edit'} tone="secondary" size="lg" style={{ flex: 1 }} icon={<Pencil size={20} color={colors.text} />} onPress={() => start('edit')} />
            )}
            <Button label="Delete" tone="danger" size="lg" style={{ flex: 1 }} icon={<Trash2 size={20} color={colors.danger} />} onPress={() => start('delete')} />
          </View>
        )}
      </>
    );
  }

  const editing = step === 'edit-one' || step === 'edit-all';
  return (
    <Modal transparent visible animationType="fade" onRequestClose={step === 'details' ? onClose : back} supportedOrientations={['landscape', 'portrait']}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, editing && styles.formSheet]} onPress={() => undefined}>
          <SheetNav value={{ onBack: back, onClose }}>{content}</SheetNav>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Asks inside the sheet: a browser dialog would push the display out of full screen. */
function ConfirmDelete({
  familyId,
  occ,
  onlyThisDate,
  title,
  message,
  onBack,
  onClose,
}: {
  familyId: string;
  occ: EventOccurrence;
  onlyThisDate: boolean;
  title: string;
  message: string;
  onBack: () => void;
  onClose: () => void;
}) {
  const remove = useDisplaySave({ familyId, onDone: onClose }, async () =>
    supabase.rpc('dashboard_delete_event', {
      p_event_id: occ.event.id,
      p_original_start: onlyThisDate ? occ.originalStart.toISOString() : undefined,
    }),
  );
  return (
    <>
      <SheetHeader title={`Delete ${title}?`} lines={3} onBack={onBack} onClose={onClose} />
      <Text style={[typeScale.wallBody, { color: colors.textMuted }]}>{message}</Text>
      <FormError error={remove.error} />
      <View style={styles.actions}>
        <Button label="Keep it" tone="secondary" size="lg" style={{ flex: 1 }} disabled={remove.isPending} onPress={onBack} />
        <Button label={onlyThisDate ? 'Delete this date' : occ.isRecurring ? 'Delete all dates' : 'Delete'} tone="danger" size="lg" style={{ flex: 1 }} loading={remove.isPending} onPress={() => remove.mutate()} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: colors.canvas, borderRadius: radius.xl, padding: spacing.xxl, width: 640, maxWidth: '94%', maxHeight: '94%', gap: spacing.lg },
  formSheet: { width: 760, gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
});
