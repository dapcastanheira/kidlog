import { addMonths, endOfMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { addDaysIn, atLocalTime, formatDay, formatTime, inZone, relativeDayLabel, sameDayIn, startOfDayIn, startOfWeekIn } from '@/lib/dates';
import { colors, radius, spacing, type as typeScale } from '@/theme/tokens';
import { IconButton, Row, Text } from './ui';

/**
 * Cross-platform date + time picker built for speed: one tap for the day,
 * one tap for the time. The time can also be typed (e.g. 1840 or 18:40).
 * Times are in the family's time zone.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  timeZone,
  showTime = true,
}: {
  label: string;
  value: Date;
  onChange: (d: Date) => void;
  timeZone: string;
  showTime?: boolean;
}) {
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const local = inZone(value, timeZone);

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="smallStrong" color={colors.textMuted}>
        {label}
      </Text>
      <Row gap={spacing.sm}>
        <Pressable
          onPress={() => setOpen(open === 'date' ? null : 'date')}
          style={[styles.field, { flex: 1 }, open === 'date' && styles.fieldActive]}
          accessibilityRole="button"
          accessibilityLabel={`${label} date, ${formatDay(value, timeZone)}`}
        >
          <Text variant="bodyStrong">{relativeDayLabel(value, timeZone)}</Text>
          <Text variant="small" color={colors.textMuted}>
            {formatDay(value, timeZone, 'd MMM yyyy')}
          </Text>
        </Pressable>
        {showTime ? (
          <TimeInput
            label={label}
            value={value}
            timeZone={timeZone}
            active={open === 'time'}
            onFocus={() => setOpen('time')}
            onChange={(h, m) => onChange(atLocalTime(value, h, m, timeZone))}
          />
        ) : null}
      </Row>
      {open === 'date' ? (
        <MiniMonth
          value={value}
          timeZone={timeZone}
          onPick={(day) => {
            onChange(atLocalTime(day, local.getHours(), local.getMinutes(), timeZone));
            setOpen(null);
          }}
        />
      ) : null}
      {open === 'time' ? (
        <TimeSlots
          value={value}
          timeZone={timeZone}
          onPick={(h, m) => {
            onChange(atLocalTime(value, h, m, timeZone));
            setOpen(null);
          }}
        />
      ) : null}
    </View>
  );
}

/** "1840" -> "18:40", "184" -> "18:4", "9" -> "9". */
function formatTyped(digits: string) {
  return digits.length <= 2 ? digits : `${digits.slice(0, digits.length - 2)}:${digits.slice(-2)}`;
}

/** Reads a typed time: "9", "09", "930", "0930", "9:30", "18.40". Null if not a valid time. */
export function parseTypedTime(text: string): [number, number] | null {
  const digits = text.replace(/\D/g, '');
  if (!digits || digits.length > 4) return null;
  const h = digits.length <= 2 ? Number(digits) : Number(digits.slice(0, digits.length - 2));
  const m = digits.length <= 2 ? 0 : Number(digits.slice(-2));
  if (h > 23 || m > 59) return null;
  return [h, m];
}

function TimeInput({
  label,
  value,
  timeZone,
  active,
  onFocus,
  onChange,
}: {
  label: string;
  value: Date;
  timeZone: string;
  active: boolean;
  onFocus: () => void;
  onChange: (h: number, m: number) => void;
}) {
  const shown = formatTime(value, timeZone);
  const [text, setText] = useState(shown);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(shown);
  }, [shown]);

  return (
    <TextInput
      value={text}
      onFocus={() => {
        focused.current = true;
        setText('');
        onFocus();
      }}
      onChangeText={(t) => {
        const digits = t.replace(/\D/g, '').slice(0, 4);
        setText(formatTyped(digits));
        if (digits.length === 4) {
          const parsed = parseTypedTime(digits);
          if (parsed) onChange(parsed[0], parsed[1]);
        }
      }}
      onBlur={() => {
        focused.current = false;
        const parsed = text ? parseTypedTime(text) : null;
        if (parsed) {
          onChange(parsed[0], parsed[1]);
          setText(`${String(parsed[0]).padStart(2, '0')}:${String(parsed[1]).padStart(2, '0')}`);
        } else {
          setText(shown);
        }
      }}
      placeholder={shown}
      placeholderTextColor={colors.textFaint}
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'number-pad'}
      inputMode="numeric"
      returnKeyType="done"
      selectTextOnFocus
      maxLength={5}
      style={[styles.field, styles.timeInput, active && styles.fieldActive]}
      accessibilityLabel={`${label} time, ${shown}. Type a time or pick one below`}
    />
  );
}

function MiniMonth({ value, timeZone, onPick }: { value: Date; timeZone: string; onPick: (d: Date) => void }) {
  const [month, setMonth] = useState(() => startOfDayIn(value, timeZone));
  const days = useMemo(() => {
    const local = inZone(month, timeZone);
    const from = startOfWeekIn(new Date(startOfMonth(local).getTime()), timeZone);
    const last = new Date(endOfMonth(local).getTime());
    const out: Date[] = [];
    for (let d = from; d <= last || out.length % 7 !== 0; d = addDaysIn(d, 1, timeZone)) out.push(d);
    return out;
  }, [month, timeZone]);
  const m = inZone(month, timeZone).getMonth();
  const today = new Date();

  return (
    <View style={styles.panel}>
      <Row justify="space-between">
        <IconButton tone="clear" icon={<ChevronLeft size={18} color={colors.text} />} onPress={() => setMonth(new Date(addMonths(inZone(month, timeZone), -1).getTime()))} accessibilityLabel="Previous month" size={34} />
        <Text variant="bodyStrong">{formatDay(month, timeZone, 'MMMM yyyy')}</Text>
        <IconButton tone="clear" icon={<ChevronRight size={18} color={colors.text} />} onPress={() => setMonth(new Date(addMonths(inZone(month, timeZone), 1).getTime()))} accessibilityLabel="Next month" size={34} />
      </Row>
      <View style={styles.grid}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text key={`${d}${i}`} variant="caption" color={colors.textFaint} align="center" style={styles.cell}>
            {d}
          </Text>
        ))}
        {days.map((d) => {
          const selected = sameDayIn(d, value, timeZone);
          const isToday = sameDayIn(d, today, timeZone);
          const inMonth = inZone(d, timeZone).getMonth() === m;
          return (
            <Pressable key={d.toISOString()} onPress={() => onPick(d)} style={styles.cell} accessibilityRole="button" accessibilityLabel={formatDay(d, timeZone)}>
              <View style={[styles.dayDot, selected && { backgroundColor: colors.text }, !selected && isToday && { backgroundColor: colors.sageTint }]}>
                <Text variant="smallStrong" color={selected ? colors.canvas : inMonth ? colors.text : colors.textFaint}>
                  {formatDay(d, timeZone, 'd')}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TimeSlots({ value, timeZone, onPick }: { value: Date; timeZone: string; onPick: (h: number, m: number) => void }) {
  const local = inZone(value, timeZone);
  const slots: [number, number][] = [];
  for (let h = 6; h <= 22; h++) for (const m of [0, 15, 30, 45]) slots.push([h, m]);
  const currentIndex = slots.findIndex(([h, m]) => h === local.getHours() && m === local.getMinutes());
  return (
    <View style={styles.panel}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentOffset={{ x: Math.max(0, currentIndex - 2) * 76, y: 0 }}>
        <Row gap={spacing.sm}>
          {slots.map(([h, m]) => {
            const selected = h === local.getHours() && m === local.getMinutes();
            return (
              <Pressable key={`${h}:${m}`} onPress={() => onPick(h, m)} style={[styles.slot, selected && { backgroundColor: colors.text }]} accessibilityRole="button">
                <Text variant="smallStrong" color={selected ? colors.canvas : colors.text}>
                  {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}
                </Text>
              </Pressable>
            );
          })}
        </Row>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
  },
  fieldActive: { borderColor: colors.sageDeep },
  panel: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  dayDot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  timeInput: { width: 110, ...typeScale.bodyStrong, color: colors.text, textAlign: 'center' },
  slot: { width: 68, height: 40, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
});
