import { router } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Baby, CalendarDays, CheckSquare, Home, Plus, Settings } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/ui';
import { colors, radius, shadow, spacing } from '@/theme/tokens';

const ICONS = { index: Home, calendar: CalendarDays, children: Baby, tasks: CheckSquare, settings: Settings } as const;
const LABELS = { index: 'Home', calendar: 'Calendar', children: 'Children', tasks: 'Tasks', settings: 'Settings' } as const;

function TabBar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]} pointerEvents="box-none">
      <View style={[styles.bar, shadow.lifted]} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const name = route.name as keyof typeof ICONS;
          const Icon = ICONS[name];
          if (!Icon) return null;
          const focused = state.index === index;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={LABELS[name]}
              onPress={() => {
                if (!focused) navigateToTab(route.key);
              }}
              style={styles.tab}
            >
              <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
                <Icon size={21} color={focused ? colors.text : colors.textMuted} strokeWidth={focused ? 2.3 : 1.8} />
              </View>
              <Text variant="small" color={focused ? colors.text : colors.textMuted} style={{ fontSize: 11, lineHeight: 14 }}>
                {LABELS[name]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={() => router.push('/quick-add')}
        accessibilityRole="button"
        accessibilityLabel="Quick add"
        style={({ pressed }) => [styles.fab, shadow.lifted, { bottom: Math.max(insets.bottom, spacing.md) + 78 }, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Plus size={26} color={colors.canvas} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.canvas } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="children" />
      <Tabs.Screen name="tasks" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg },
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
  iconWrap: { paddingHorizontal: 14, paddingVertical: 4, borderRadius: radius.pill },
  iconWrapActive: { backgroundColor: colors.sageTint },
  fab: {
    position: 'absolute',
    right: spacing.xl,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
