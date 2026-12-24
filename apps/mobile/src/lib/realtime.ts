import NetInfo from '@react-native-community/netinfo';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { qk, queryClient } from './query';
import { supabase } from './supabase';

export type SyncStatus = 'connecting' | 'live' | 'offline';

interface ConnectionStore {
  online: boolean;
  realtime: SyncStatus;
  lastSyncedAt: number | null;
  set: (patch: Partial<Omit<ConnectionStore, 'set'>>) => void;
}

export const useConnection = create<ConnectionStore>((set) => ({
  online: true,
  realtime: 'connecting',
  lastSyncedAt: null,
  set: (patch) => set(patch),
}));

/** Tables whose changes every device listens for, mapped to query keys. */
const WATCHED: Record<string, (familyId: string) => readonly unknown[]> = {
  events: qk.eventsAll,
  event_exceptions: qk.eventsAll,
  event_attendees: qk.eventsAll,
  tasks: qk.tasks,
  task_assignments: qk.tasks,
  children: qk.children,
  family_members: qk.members,
  shopping_items: qk.shopping,
  medical_appointments: (f) => ['family', f, 'health'],
  vaccinations: (f) => ['family', f, 'health'],
  dashboard_configs: (f) => ['family', f, 'dashboard-config'],
  dashboard_widgets: (f) => ['family', f, 'dashboard-config'],
};

function refreshFamily(familyId: string) {
  queryClient.invalidateQueries({ queryKey: qk.family(familyId) });
  // Notice when this person or display was removed from the family.
  queryClient.invalidateQueries({ queryKey: ['memberships'] });
  useConnection.getState().set({ lastSyncedAt: Date.now() });
}

/** A connection has to last this long before retries start fast again. */
const STABLE_MS = 60_000;
const MAX_RETRY_MS = 60_000;
/** Live sync stops after the app has been out of view for this long. */
const HIDDEN_MS = 5 * 60_000;
/** Coming back to the app this soon after a sync doesn't refetch again. */
const FRESH_MS = 30_000;
/** Makes every channel name unique, see subscribe(). */
let channelSeq = 0;

/**
 * Keeps every device on the family in sync.
 *
 * - Subscribes to Postgres changes for the family (RLS applies).
 * - Re-subscribes and refetches everything when the network comes back, the
 *   app returns to the foreground, or the channel errors.
 * - Disconnects while the app is out of view, so a forgotten browser tab
 *   costs nothing.
 */
export function useFamilyRealtime(familyId: string | undefined) {
  useEffect(() => {
    if (!familyId) return;
    let channel: RealtimeChannel | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    let hiddenTimer: ReturnType<typeof setTimeout> | null = null;
    let paused = false;
    let attempt = 0;
    let disposed = false;
    const setConn = useConnection.getState().set;

    const clearTimers = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (stableTimer) clearTimeout(stableTimer);
      retryTimer = null;
      stableTimer = null;
    };

    const subscribe = () => {
      if (disposed || paused) return;
      clearTimers();
      const previous = channel;
      setConn({ realtime: 'connecting' });
      // Leaving a channel is asynchronous, and asking for the same name again
      // before it finishes returns the old, closing channel. So each attempt
      // gets its own name.
      channelSeq += 1;
      let ch = supabase.channel(`family:${familyId}:${channelSeq}`);
      for (const table of Object.keys(WATCHED)) {
        ch = ch.on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `family_id=eq.${familyId}` },
          () => {
            const key = WATCHED[table]?.(familyId);
            if (key) queryClient.invalidateQueries({ queryKey: key });
            setConn({ lastSyncedAt: Date.now() });
          },
        );
      }
      channel = ch;
      if (previous) supabase.removeChannel(previous);
      ch.subscribe((status) => {
        // Removing a channel reports CLOSED on it. Reacting to that for a
        // channel we replaced ourselves would reconnect forever.
        if (disposed || channel !== ch) return;
        if (stableTimer) clearTimeout(stableTimer);
        stableTimer = null;
        if (status === 'SUBSCRIBED') {
          if (retryTimer) clearTimeout(retryTimer);
          retryTimer = null;
          stableTimer = setTimeout(() => {
            attempt = 0;
          }, STABLE_MS);
          setConn({ realtime: 'live' });
          // Catch up on anything missed while disconnected.
          refreshFamily(familyId);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConn({ realtime: 'offline' });
          // Drop it now, or the client also rejoins on its own, faster schedule.
          channel = null;
          supabase.removeChannel(ch);
          if (retryTimer) clearTimeout(retryTimer);
          const delay = Math.min(1000 * 2 ** attempt, MAX_RETRY_MS);
          attempt += 1;
          retryTimer = setTimeout(subscribe, delay);
        }
      });
    };

    subscribe();

    const pause = () => {
      paused = true;
      clearTimers();
      const current = channel;
      channel = null;
      if (current) supabase.removeChannel(current);
      setConn({ realtime: 'connecting' });
    };

    const netSub = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected) && state.isInternetReachable !== false;
      const wasOnline = useConnection.getState().online;
      setConn({ online });
      if (online && !wasOnline) {
        attempt = 0;
        subscribe();
      }
    });

    const appSub = AppState.addEventListener('change', (s) => {
      if (hiddenTimer) clearTimeout(hiddenTimer);
      hiddenTimer = null;
      if (s === 'active') {
        paused = false;
        const { realtime, lastSyncedAt } = useConnection.getState();
        if (realtime !== 'live') subscribe();
        else if (!lastSyncedAt || Date.now() - lastSyncedAt > FRESH_MS) refreshFamily(familyId);
      } else if (s === 'background') {
        hiddenTimer = setTimeout(pause, HIDDEN_MS);
      }
    });

    return () => {
      disposed = true;
      clearTimers();
      if (hiddenTimer) clearTimeout(hiddenTimer);
      netSub();
      appSub.remove();
      if (channel) supabase.removeChannel(channel);
    };
  }, [familyId]);
}
