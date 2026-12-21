import type { Tables, TablesUpdate } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type NotificationPreferences = Tables<'notification_preferences'>;

export async function fetchPreferences(familyId: string): Promise<NotificationPreferences | null> {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('family_id', familyId)
    .eq('user_id', auth.user?.id ?? '')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updatePreferences(id: string, patch: TablesUpdate<'notification_preferences'>) {
  const { error } = await supabase.from('notification_preferences').update(patch).eq('id', id);
  if (error) throw error;
}

/** Sends a notification to all of your own devices, right away. */
export async function sendTestNotification(familyId: string) {
  const { error } = await supabase.rpc('send_test_notification', { p_family_id: familyId });
  if (error) throw error;
}

export const QUIET_HOURS = [
  { value: 'off', label: 'Off', start: null, end: null },
  { value: '21-07', label: '21–07', start: '21:00', end: '07:00' },
  { value: '22-07', label: '22–07', start: '22:00', end: '07:00' },
  { value: '23-08', label: '23–08', start: '23:00', end: '08:00' },
] as const;

export type QuietHoursValue = (typeof QUIET_HOURS)[number]['value'];

export function quietHoursValue(p: Pick<NotificationPreferences, 'quiet_hours_start' | 'quiet_hours_end'>): QuietHoursValue {
  const match = QUIET_HOURS.find(
    (q) => (q.start ?? null) === (p.quiet_hours_start?.slice(0, 5) ?? null) && (q.end ?? null) === (p.quiet_hours_end?.slice(0, 5) ?? null),
  );
  return match?.value ?? 'off';
}
