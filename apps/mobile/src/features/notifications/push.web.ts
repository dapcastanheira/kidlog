import { supabase } from '@/lib/supabase';
import type { PushStatus } from './push';

/**
 * Web push for the browser version. On iPhone and iPad it exists only once
 * KIDLOG is on the Home Screen (iOS 16.4+), so Safari reports `needs-install`.
 */
export type { PushStatus } from './push';

export const pushSupported =
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function isAppleTouchDevice(): boolean {
  // iPadOS presents itself as a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (isAppleTouchDevice()) return 'iPad';
  if (/Android/.test(ua)) return 'Android';
  return 'Computer';
}

export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === 'undefined') return 'unavailable';
  if (!pushSupported) return isAppleTouchDevice() && !isInstalled() ? 'needs-install' : 'unavailable';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'undetermined';
  // Permission alone isn't enough: without a subscription nothing arrives.
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ? 'granted' : 'undetermined';
}

function decodeKey(base64url: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  return new Uint8Array(a).every((v, i) => v === b[i]);
}

async function register(): Promise<void> {
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;

  const { data: publicKey, error: keyError } = await supabase.rpc('web_push_public_key');
  if (keyError) throw keyError;
  if (!publicKey) throw new Error('Notifications are not set up on the server yet. Please try again in a minute.');
  const applicationServerKey = decodeKey(publicKey);

  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });

  const { endpoint, keys } = subscription.toJSON();
  const { error } = await supabase.rpc('register_web_push', {
    p_endpoint: endpoint ?? '',
    p_p256dh: keys?.p256dh ?? '',
    p_auth: keys?.auth ?? '',
    p_device_name: deviceName(),
  });
  if (error) throw error;
}

/** Asks for permission (if not decided yet) and registers this browser. */
export async function enablePush(): Promise<PushStatus> {
  if (!pushSupported) return getPushStatus();
  // Must be the first thing awaited: Safari only shows the prompt during a tap.
  const permission = await Notification.requestPermission();
  if (permission === 'granted') await register();
  return getPushStatus();
}

/** Re-registers silently on launch when notifications are already on. */
export async function refreshPushRegistration(): Promise<void> {
  if (!pushSupported || Notification.permission !== 'granted') return;
  try {
    await register();
  } catch (err) {
    console.warn('Push registration failed', err);
  }
}

/** Call before signing out so the next person in this browser isn't notified as you. */
export async function unregisterPush(): Promise<void> {
  if (!pushSupported) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await supabase.rpc('unregister_web_push', { p_endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  } catch (err) {
    console.warn('Push unregistration failed', err);
  }
}

export async function signOutEverywhereOnThisPhone(): Promise<void> {
  await unregisterPush();
  await supabase.auth.signOut();
}
