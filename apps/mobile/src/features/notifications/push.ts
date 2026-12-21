import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

/** Native builds on real devices. The web build uses push.web.ts instead. */
export const pushSupported = Platform.OS !== 'web';

const TOKEN_KEY = 'kidlog.pushToken';

if (pushSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** `needs-install`: iPhone Safari, before KIDLOG is added to the Home Screen. */
export type PushStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable' | 'needs-install';

export async function getPushStatus(): Promise<PushStatus> {
  if (!pushSupported || !Device.isDevice) return 'unavailable';
  const { status } = await Notifications.getPermissionsAsync();
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('reminders', {
    name: 'Reminders and family updates',
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#A9BDAA',
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function register(): Promise<void> {
  await ensureAndroidChannel();
  const id = projectId();
  if (!id) {
    // Set by `eas init`; without it Expo cannot issue a push token.
    console.warn('Push notifications need an EAS project id (run `eas init`).');
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    p_device_name: Device.deviceName ?? Device.modelName ?? undefined,
  });
  if (error) throw error;
  await AsyncStorage.setItem(TOKEN_KEY, token);
}

/** Asks for permission (if not decided yet) and registers this phone. */
export async function enablePush(): Promise<PushStatus> {
  const current = await getPushStatus();
  if (current === 'unavailable') return current;
  let status = current;
  if (status !== 'granted') {
    await ensureAndroidChannel(); // Android 13+ shows the prompt once a channel exists.
    const res = await Notifications.requestPermissionsAsync();
    status = res.status === 'granted' ? 'granted' : res.status === 'denied' ? 'denied' : 'undetermined';
  }
  if (status === 'granted') await register();
  return status;
}

/** Re-registers silently on launch when permission was already given. */
export async function refreshPushRegistration(): Promise<void> {
  if ((await getPushStatus()) !== 'granted') return;
  try {
    await register();
  } catch (err) {
    console.warn('Push registration failed', err);
  }
}

/** Call before signing out so the next person on this phone isn't notified as you. */
export async function unregisterPush(): Promise<void> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token }).then(
    () => undefined,
    () => undefined,
  );
  await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function signOutEverywhereOnThisPhone(): Promise<void> {
  await unregisterPush();
  await supabase.auth.signOut();
}
