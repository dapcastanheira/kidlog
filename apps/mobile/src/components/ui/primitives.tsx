import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextProps as RNTextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, radius, shadow, spacing, touch, type as typeScale } from '@/theme/tokens';

// ---------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------
export type TextVariant = keyof typeof typeScale;

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function Text({ variant = 'body', color = colors.text, align, style, ...rest }: TextProps) {
  return <RNText {...rest} style={[typeScale[variant], { color, textAlign: align }, style]} />;
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------
export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  refreshControl,
  background = colors.canvas,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: ScrollViewProps['refreshControl'];
  background?: string;
}) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background }} edges={edges}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.screenContent, contentStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Row({
  children,
  gap = spacing.sm,
  align = 'center',
  justify,
  style,
  wrap,
}: {
  children: ReactNode;
  gap?: number;
  align?: ViewStyle['alignItems'];
  justify?: ViewStyle['justifyContent'];
  style?: StyleProp<ViewStyle>;
  wrap?: boolean;
}) {
  return (
    <View
      style={[{ flexDirection: 'row', alignItems: align, justifyContent: justify, gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}
    >
      {children}
    </View>
  );
}

export function Stack({ children, gap = spacing.md, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ gap }, style]}>{children}</View>;
}

export function Card({
  children,
  style,
  onPress,
  tone = 'surface',
  padded = true,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  tone?: 'surface' | 'muted' | 'sage' | 'lavender' | 'peach' | 'butter' | 'sky';
  padded?: boolean;
  accessibilityLabel?: string;
}) {
  const bg = {
    surface: colors.surface,
    muted: colors.surfaceMuted,
    sage: colors.sageTint,
    lavender: colors.lavenderTint,
    peach: colors.peachTint,
    butter: colors.butterTint,
    sky: colors.skyTint,
  }[tone];
  const base = [styles.card, { backgroundColor: bg }, padded && styles.cardPadded, tone === 'surface' && shadow.soft, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }]}
    >
      {children}
    </Pressable>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------
type ButtonTone = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  tone?: ButtonTone;
  loading?: boolean;
  icon?: ReactNode;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

export function Button({ label, tone = 'primary', loading, icon, size = 'md', style, disabled, fullWidth, ...rest }: ButtonProps) {
  const palette = {
    primary: { bg: colors.text, fg: colors.canvas, border: colors.text },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.text, border: 'transparent' },
    danger: { bg: colors.dangerTint, fg: colors.danger, border: colors.dangerTint },
  }[tone];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(isDisabled), busy: Boolean(loading) }}
      disabled={isDisabled}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        size === 'lg' && styles.buttonLg,
        { backgroundColor: palette.bg, borderColor: palette.border },
        fullWidth && { alignSelf: 'stretch' },
        pressed && { opacity: 0.8 },
        isDisabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : icon}
      <Text variant="bodyStrong" color={palette.fg}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'surface',
  size = 40,
}: {
  icon: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'surface' | 'muted' | 'clear';
  size?: number;
}) {
  const bg = tone === 'surface' ? colors.surface : tone === 'muted' ? colors.surfaceMuted : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' },
        tone === 'surface' && shadow.soft,
        pressed && { opacity: 0.7 },
      ]}
    >
      {icon}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Chips and segmented control
// ---------------------------------------------------------------------------
export function Chip({
  label,
  selected,
  onPress,
  color,
  leading,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
  leading?: ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected: Boolean(selected) }}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: selected ? (color ?? colors.sageTint) : colors.surface, borderColor: selected ? 'transparent' : colors.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      {leading}
      <Text variant="smallStrong" color={colors.text}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && [styles.segmentActive, shadow.soft]]}
          >
            <Text variant="smallStrong" color={active ? colors.text : colors.textMuted}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Section header
// ---------------------------------------------------------------------------
export function SectionHeader({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Row justify="space-between" style={{ marginTop: spacing.sm }}>
      <Text variant="heading">{title}</Text>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button">
          <Text variant="smallStrong" color={colors.sageDeep}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </Row>
  );
}

const styles = StyleSheet.create({
  screenContent: { padding: spacing.xl, paddingBottom: 120, gap: spacing.lg },
  card: { borderRadius: radius.lg },
  cardPadded: { padding: spacing.lg },
  button: {
    minHeight: touch.min,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  buttonLg: { minHeight: 54, paddingHorizontal: spacing.xxl },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    minHeight: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.pill,
    padding: 3,
  },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 34, borderRadius: radius.pill },
  segmentActive: { backgroundColor: colors.surface },
});
