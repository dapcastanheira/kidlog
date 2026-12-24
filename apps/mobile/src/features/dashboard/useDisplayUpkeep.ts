import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

/** How often the display reports in. Settings shows "Online now" based on this. */
export const HEARTBEAT_MS = 5 * 60_000;
const CHECK_MS = 30 * 60_000;
/** Only reload when nobody has touched the screen for this long. */
const IDLE_MS = 5 * 60_000;
const RELOADED_FOR_KEY = 'kidlog.display.reloadedFor';

const isVisible = () => AppState.currentState !== 'background';

/** The version now on the site, or null when it can't be read. */
async function fetchPublishedBuild(): Promise<string | null> {
  try {
    const res = await fetch('/version.json', { cache: 'no-store' });
    const body = (await res.json()) as { build?: unknown };
    return res.ok && typeof body.build === 'string' && body.build ? body.build : null;
  } catch {
    return null;
  }
}

/**
 * Housekeeping for a screen that stays open for weeks: report that it is
 * alive, notice when a parent removed it, and move to new versions of the web
 * app by itself. Without this an old page keeps running until someone reloads
 * it by hand.
 */
export function useDisplayUpkeep() {
  useEffect(() => {
    const beat = () => {
      if (isVisible()) supabase.rpc('dashboard_heartbeat').then(() => undefined);
    };
    beat();
    const t = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, []);

  // A removed display loses its membership, and the app then returns to the
  // set-up screen, which also ends live sync.
  useEffect(() => {
    const t = setInterval(() => void queryClient.invalidateQueries({ queryKey: ['memberships'] }), CHECK_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const running = process.env.EXPO_PUBLIC_BUILD_ID;
    if (Platform.OS !== 'web' || !running) return;
    let lastTouch = Date.now();
    const touched = () => {
      lastTouch = Date.now();
    };
    window.addEventListener('pointerdown', touched, true);
    window.addEventListener('keydown', touched, true);
    const t = setInterval(async () => {
      const published = await fetchPublishedBuild();
      if (!published || published === running || Date.now() - lastTouch < IDLE_MS) return;
      // Try each version once, so a bad deploy can't cause a reload loop.
      if (sessionStorage.getItem(RELOADED_FOR_KEY) === published) return;
      sessionStorage.setItem(RELOADED_FOR_KEY, published);
      window.location.reload();
    }, CHECK_MS);
    return () => {
      clearInterval(t);
      window.removeEventListener('pointerdown', touched, true);
      window.removeEventListener('keydown', touched, true);
    };
  }, []);
}
