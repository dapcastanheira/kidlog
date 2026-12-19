import type { Enums, Tables, TablesUpdate } from '@kidlog/shared';
import { supabase } from '@/lib/supabase';

export type DashboardMode = Enums<'dashboard_mode'>;
export type DashboardConfig = Omit<Tables<'dashboard_configs'>, never>;
export type DashboardWidget = Tables<'dashboard_widgets'>;
export type DashboardDevice = Tables<'dashboard_devices'> & {
  config: (DashboardConfig & { widgets: DashboardWidget[] }) | null;
};

function must<T>(result: { data: T; error: unknown }): NonNullable<T> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T>;
}

const CONFIG_COLUMNS =
  'id, family_id, device_id, mode, visible_member_ids, visible_child_ids, theme, night_starts, night_ends, dim_brightness, day_brightness, screensaver_after_minutes, photo_slideshow, photo_interval_seconds, privacy_mode, pin_enabled, created_at, updated_at';

export async function fetchDevices(familyId: string): Promise<DashboardDevice[]> {
  const rows = must(
    await supabase
      .from('dashboard_devices')
      .select(`*, config:dashboard_configs(${CONFIG_COLUMNS}, widgets:dashboard_widgets(*))`)
      .eq('family_id', familyId)
      .is('revoked_at', null)
      .order('created_at'),
  ) as unknown as (Tables<'dashboard_devices'> & { config: DashboardDevice['config'] | DashboardDevice['config'][] })[];
  return rows.map((r) => ({ ...r, config: Array.isArray(r.config) ? (r.config[0] ?? null) : r.config }));
}

/** The tablet's own config, found through its membership. */
export async function fetchOwnDevice(memberId: string): Promise<DashboardDevice | null> {
  const row = must(
    await supabase
      .from('dashboard_devices')
      .select(`*, config:dashboard_configs(${CONFIG_COLUMNS}, widgets:dashboard_widgets(*))`)
      .eq('member_id', memberId)
      .maybeSingle(),
  ) as unknown as (Tables<'dashboard_devices'> & { config: DashboardDevice['config'] | DashboardDevice['config'][] }) | null;
  if (!row) return null;
  return { ...row, config: Array.isArray(row.config) ? (row.config[0] ?? null) : row.config };
}

export async function createPairingCode(familyId: string, deviceName: string) {
  const rows = must(await supabase.rpc('create_pairing_code', { p_family_id: familyId, p_device_name: deviceName }));
  const row = rows[0];
  if (!row) throw new Error('Could not create a pairing code');
  return row;
}

export async function updateConfig(configId: string, patch: TablesUpdate<'dashboard_configs'>) {
  must(await supabase.from('dashboard_configs').update(patch).eq('id', configId));
}

export async function updateWidget(widgetId: string, patch: TablesUpdate<'dashboard_widgets'>) {
  must(await supabase.from('dashboard_widgets').update(patch).eq('id', widgetId));
}

export async function setPin(deviceId: string, pin: string | null) {
  must(await supabase.rpc('set_dashboard_pin', { p_device_id: deviceId, p_pin: pin as string }));
}

export async function verifyPin(pin: string): Promise<boolean> {
  return must(await supabase.rpc('verify_dashboard_pin', { p_pin: pin }));
}

export async function revokeDevice(deviceId: string) {
  must(await supabase.rpc('revoke_dashboard_device', { p_device_id: deviceId }));
}

export const WIDGET_LABELS: Record<string, string> = {
  clock: 'Clock',
  greeting: 'Greeting',
  today: "Today's schedule",
  upcoming: 'Upcoming events',
  appointments: 'Upcoming appointments',
  tasks: 'Family tasks',
  children: "Children's activities",
  reminders: 'Reminders',
  week: 'Week calendar',
  photos: 'Family photos',
  shopping: 'Shopping list',
};

export const MODE_LABELS: Record<DashboardMode, string> = {
  overview: 'Family Overview',
  calendar: 'Calendar Focus',
  wall: 'Family Wall',
};
