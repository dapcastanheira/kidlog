import { CloudOff, RefreshCw } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { useConnection } from '@/lib/realtime';
import { friendlyError } from '@/lib/supabase';
import { colors, radius, spacing } from '@/theme/tokens';
import { Button, Text } from './primitives';

export function EmptyState({
  icon,
  title,
  message,
  action,
  compact,
}: {
  icon?: ReactNode;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  compact?: boolean;
}) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: spacing.lg }]}>
      {icon ? <View style={styles.emptyIcon}>{icon}</View> : null}
      <Text variant="subheading" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="small" color={colors.textMuted} align="center" style={{ maxWidth: 300 }}>
          {message}
        </Text>
      ) : null}
      {action ? <Button label={action.label} tone="secondary" onPress={action.onPress} style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.empty} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.sageDeep} />
      <Text variant="small" color={colors.textMuted}>
        {label}
      </Text>
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <View style={styles.empty} accessibilityRole="alert">
      <Text variant="subheading" align="center">
        Couldn't load this
      </Text>
      <Text variant="small" color={colors.textMuted} align="center">
        {friendlyError(error)}
      </Text>
      {onRetry ? (
        <Button label="Try again" tone="secondary" icon={<RefreshCw size={16} color={colors.text} />} onPress={onRetry} />
      ) : null}
    </View>
  );
}

/** Thin banner shown whenever the device is offline or realtime is down. */
export function OfflineBanner() {
  const online = useConnection((s) => s.online);
  const realtime = useConnection((s) => s.realtime);
  if (online && realtime !== 'offline') return null;
  return (
    <Animated.View entering={FadeInDown} exiting={FadeOutUp} style={styles.banner} accessibilityLiveRegion="polite">
      <CloudOff size={16} color={colors.text} />
      <Text variant="smallStrong">{online ? 'Reconnecting… showing saved data' : "You're offline. Showing saved data."}</Text>
    </Animated.View>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text variant="small" color={colors.danger} accessibilityRole="alert">
      {message}
    </Text>
  );
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <View style={styles.formError} accessibilityRole="alert">
      <Text variant="small" color={colors.danger}>
        {friendlyError(error)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.huge, paddingHorizontal: spacing.xl },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.sageTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'center',
    backgroundColor: colors.butter,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  formError: { backgroundColor: colors.dangerTint, padding: spacing.md, borderRadius: radius.md },
});
