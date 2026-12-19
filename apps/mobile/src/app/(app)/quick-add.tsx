import { router, type Href } from 'expo-router';
import { Baby, CalendarPlus, CheckSquare, Stethoscope, Syringe, X } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, Text } from '@/components/ui';
import { colors, radius, spacing } from '@/theme/tokens';

const ACTIONS: { label: string; hint: string; href: Href; icon: ReactNode; tint: string }[] = [
  { label: 'Event', hint: 'Activity, school, family', href: '/event/new', icon: <CalendarPlus size={22} color={colors.text} />, tint: colors.skyTint },
  { label: 'Task', hint: 'Something to get done', href: '/task/new', icon: <CheckSquare size={22} color={colors.text} />, tint: colors.sageTint },
  { label: 'Doctor appointment', hint: 'Shows on the calendar, details stay private', href: '/health/appointment', icon: <Stethoscope size={22} color={colors.text} />, tint: colors.peachTint },
  { label: 'Vaccination', hint: 'Record a dose or set a reminder', href: '/health/vaccination', icon: <Syringe size={22} color={colors.text} />, tint: colors.butterTint },
  { label: 'Child', hint: 'Add a child profile', href: '/child/new', icon: <Baby size={22} color={colors.text} />, tint: colors.lavenderTint },
];

export default function QuickAdd() {
  const insets = useSafeAreaInsets();
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => router.back()} accessibilityLabel="Close" />
      <Animated.View entering={SlideInDown.springify().damping(18)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Row justify="space-between">
          <Text variant="heading">Add to KIDLOG</Text>
          <IconButton icon={<X size={20} color={colors.text} />} onPress={() => router.back()} accessibilityLabel="Close" tone="muted" />
        </Row>
        <View style={{ gap: spacing.sm }}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.label}
              onPress={() => {
                router.back();
                router.push(a.href);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <View style={[styles.icon, { backgroundColor: a.tint }]}>{a.icon}</View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{a.label}</Text>
                <Text variant="small" color={colors.textMuted}>
                  {a.hint}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.canvas,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md },
  icon: { width: 46, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
