import { Stack } from 'expo-router';
import { isParentRole, useActiveMembership } from '@/features/family/hooks';
import { usePushNotifications } from '@/features/notifications/hooks';
import { useFamilyRealtime } from '@/lib/realtime';
import { colors } from '@/theme/tokens';

export default function AppLayout() {
  const { membership } = useActiveMembership();
  useFamilyRealtime(membership?.family.id);
  usePushNotifications(isParentRole(membership?.member.role));

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="quick-add" options={{ presentation: 'transparentModal', animation: 'fade' }} />
      <Stack.Screen name="event/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="event/[id]" />
      <Stack.Screen name="child/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="child/[id]" />
      <Stack.Screen name="task/new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="health/appointment" options={{ presentation: 'modal' }} />
      <Stack.Screen name="health/vaccination" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings/invite" options={{ presentation: 'modal' }} />
      <Stack.Screen name="settings/display" />
      <Stack.Screen name="settings/notifications" />
    </Stack>
  );
}
