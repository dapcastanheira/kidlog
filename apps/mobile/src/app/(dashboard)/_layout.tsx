import { Stack } from 'expo-router';
import { useDisplayUpkeep } from '@/features/dashboard/useDisplayUpkeep';
import { useActiveMembership } from '@/features/family/hooks';
import { useFamilyRealtime } from '@/lib/realtime';

export default function DashboardLayout() {
  const { membership } = useActiveMembership();
  useFamilyRealtime(membership?.family.id);

  useDisplayUpkeep();

  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
