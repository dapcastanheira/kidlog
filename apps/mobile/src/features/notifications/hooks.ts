import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { pushSupported, refreshPushRegistration } from './push';

/**
 * Web build: keeps this browser subscribed and opens the right screen when a
 * notification is tapped while KIDLOG is open (public/sw.js sends the message;
 * when it is closed, the service worker opens the address itself).
 */
export function usePushNotifications(enabled: boolean): void {
  const active = pushSupported && enabled;

  useEffect(() => {
    if (!active) return;
    void refreshPushRegistration();
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: unknown } | null;
      if (data?.type !== 'kidlog:open') return;
      if (typeof data.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//')) {
        router.push(data.url as Href);
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [active]);
}
