import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

type WakeLockSentinelLike = { release: () => Promise<void> };

/**
 * Kiosk mode for the web display: browser fullscreen plus a screen wake lock
 * so the tablet doesn't sleep. Unsupported (native app, iPhone Safari) means
 * `supported` is false and the button is hidden.
 */
export function useFullscreen() {
  const doc = typeof document !== 'undefined' ? document : null;
  const supported = Platform.OS === 'web' && Boolean(doc?.documentElement?.requestFullscreen);
  const [active, setActive] = useState(() => Boolean(doc?.fullscreenElement));

  useEffect(() => {
    if (!supported || !doc) return;
    let lock: WakeLockSentinelLike | null = null;
    const requestLock = async () => {
      try {
        const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
        if (wl && doc.fullscreenElement && doc.visibilityState === 'visible') lock = await wl.request('screen');
      } catch {
        lock = null;
      }
    };
    const onChange = () => {
      const on = Boolean(doc.fullscreenElement);
      setActive(on);
      if (on) void requestLock();
      else {
        lock?.release().catch(() => undefined);
        lock = null;
      }
    };
    const onVisible = () => {
      if (doc.visibilityState === 'visible') void requestLock();
    };
    doc.addEventListener('fullscreenchange', onChange);
    doc.addEventListener('visibilitychange', onVisible);
    return () => {
      doc.removeEventListener('fullscreenchange', onChange);
      doc.removeEventListener('visibilitychange', onVisible);
      lock?.release().catch(() => undefined);
    };
  }, [supported, doc]);

  const toggle = useCallback(() => {
    if (!supported || !doc) return;
    if (doc.fullscreenElement) doc.exitFullscreen().catch(() => undefined);
    else doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
  }, [supported, doc]);

  return { supported, active, toggle };
}
