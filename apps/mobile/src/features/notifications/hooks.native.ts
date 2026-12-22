import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { pushSupported, refreshPushRegistration } from './push';

function openFromNotification(response: Notifications.NotificationResponse | null | undefined) {
  const url = response?.notification.request.content.data?.url;
  // Only follow in-app paths; never open arbitrary links from a payload.
  if (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) {
    router.push(url as Href);
  }
}

/**
 * Keeps this phone registered for push and opens the right screen when a
 * notification is tapped, including the tap that launched the app.
 */
export function usePushNotifications(enabled: boolean) {
  const active = pushSupported && enabled;
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (!active || !last) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    openFromNotification(last);
    void Notifications.clearLastNotificationResponseAsync();
  }, [active, last]);

  useEffect(() => {
    if (!active) return;
    void refreshPushRegistration();
    const appState = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refreshPushRegistration();
    });
    return () => appState.remove();
  }, [active]);
}
