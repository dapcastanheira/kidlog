import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useActiveMembership } from '@/features/family/hooks';
import { useFamilyRealtime } from '@/lib/realtime';
import { supabase } from '@/lib/supabase';

export default function DashboardLayout() {
  const { membership } = useActiveMembership();
  useFamilyRealtime(membership?.family.id);

  // Lets parents see that the display is alive (Settings > Family display).
  useEffect(() => {
    const beat = () => supabase.rpc('dashboard_heartbeat').then(() => undefined);
    beat();
    const t = setInterval(beat, 60_000);
    return () => clearInterval(t);
  }, []);

  return <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />;
}
