import { router, type Href } from 'expo-router';
import { X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, Row, Text } from '@/components/ui';
import { ADD_ACTIONS, type AddKind } from '@/features/quick-add/actions';
import { colors, radius, spacing } from '@/theme/tokens';

const ROUTES: Record<AddKind, Href> = {
  event: '/event/new',
  task: '/task/new',
  appointment: '/health/appointment',
  vaccination: '/health/vaccination',
  child: '/child/new',
};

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
          {ADD_ACTIONS.map((a) => (
            <Pressable
              key={a.kind}
              onPress={() => {
                router.back();
                router.push(ROUTES[a.kind]);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfaceMuted }]}
            >
              <View style={[styles.icon, { backgroundColor: a.tint }]}>
                <a.icon size={22} color={colors.text} />
              </View>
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
