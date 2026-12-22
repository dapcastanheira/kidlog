import { CalendarDays, Check, ChevronDown, Image as ImageIcon, LayoutGrid, Users } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/ui';
import { colors, fonts, radius, shadow, spacing, touch, type as typeScale } from '@/theme/tokens';
import type { DashboardMode } from './api';
import type { WallTheme } from './widgets';

/** The tablet's own views: the three saved display modes plus the People lists. */
export type DisplayMode = DashboardMode | 'people';

const VIEWS: { key: DisplayMode; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutGrid },
  { key: 'calendar', label: 'Calendar', icon: CalendarDays },
  { key: 'people', label: 'People', icon: Users },
  { key: 'wall', label: 'Wall', icon: ImageIcon },
];

/** One button that shows the current view and opens a menu to swap it. */
export function ViewMenu({
  mode,
  onMode,
  open,
  onOpenChange,
  theme,
}: {
  mode: DisplayMode;
  onMode: (m: DisplayMode) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: WallTheme;
}) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const { width } = useWindowDimensions();
  const [anchor, setAnchor] = useState({ top: 0, right: 0 });
  const current = VIEWS.find((v) => v.key === mode);
  const CurrentIcon = current?.icon ?? LayoutGrid;
  const close = () => onOpenChange(false);

  const show = () => {
    button.current?.measureInWindow((x, y, w, h) => {
      setAnchor({ top: y + h + spacing.sm, right: Math.max(spacing.sm, width - x - w) });
      onOpenChange(true);
    });
  };

  return (
    <>
      <Pressable
        ref={button}
        onPress={show}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={`${current?.label}, change view`}
        aria-expanded={open}
      >
        <CurrentIcon size={22} color={colors.text} />
        <Text style={[typeScale.wallSmall, styles.label]}>{current?.label}</Text>
        <ChevronDown size={22} color={colors.text} />
      </Pressable>

      {open ? (
        <Modal transparent visible animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={['landscape', 'portrait']}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close view menu" />
          <View style={[styles.menu, shadow.lifted, anchor, { backgroundColor: theme.surface, borderColor: theme.border }]} accessibilityRole="radiogroup" accessibilityLabel="View">
            {VIEWS.map((v) => {
              const active = v.key === mode;
              const Icon = v.icon;
              const color = active ? colors.text : theme.text;
              return (
                <Pressable
                  key={v.key}
                  onPress={() => {
                    onMode(v.key);
                    close();
                  }}
                  style={({ pressed }) => [styles.item, pressed && { backgroundColor: theme.canvas }, active && { backgroundColor: colors.sage }]}
                  accessibilityRole="radio"
                  accessibilityLabel={v.label}
                  aria-checked={active}
                >
                  <Icon size={24} color={color} />
                  <Text style={[typeScale.wallSmall, styles.label, { flex: 1, color }]}>{v.label}</Text>
                  {active ? <Check size={22} color={color} /> : null}
                </Pressable>
              );
            })}
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: touch.wall, paddingHorizontal: spacing.xl, borderRadius: radius.pill, backgroundColor: colors.sage },
  label: { fontFamily: fonts.bodyMedium, fontSize: 18, lineHeight: 24, color: colors.text },
  menu: { position: 'absolute', width: 250, padding: spacing.sm, gap: spacing.xs, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: touch.wall - 4, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
});
