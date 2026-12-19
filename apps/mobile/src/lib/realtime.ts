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
  useConnection.getState().set({ lastSyncedAt: Date.now() });
}

/**
 * Keeps every device on the family in sync.
 *
 * - Subscribes to Postgres changes for the family (RLS applies).
 * - Re-subscribes and refetches everything when the network comes back, the
 *   app returns to the foreground, or the channel errors.
 */
export function useFamilyRealtime(familyId: string | undefined) {
  useEffect(() => {
    if (!familyId) return;
    let channel: RealtimeChannel | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let disposed = false;
    const setConn = useConnection.getState().set;

    const subscribe = () => {
      if (disposed) return;
      if (channel) supabase.removeChannel(channel);
      setConn({ realtime: 'connecting' });
      let ch = supabase.channel(`family:${familyId}`);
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
      channel = ch.subscribe((status) => {
        if (disposed) return;
        if (status === 'SUBSCRIBED') {
          attempt = 0;
          setConn({ realtime: 'live' });
          // Catch up on anything missed while disconnected.
          refreshFamily(familyId);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConn({ realtime: 'offline' });
          if (retryTimer) clearTimeout(retryTimer);
          const delay = Math.min(1000 * 2 ** attempt, 30_000);
          attempt += 1;
          retryTimer = setTimeout(subscribe, delay);
        }
      });
    };

    subscribe();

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
      if (s === 'active') {
        if (useConnection.getState().realtime !== 'live') subscribe();
        else refreshFamily(familyId);
      }
    });

    return () => {
      disposed = true;
      if (retryTimer) clearTimeout(retryTimer);
      netSub();
      appSub.remove();
      if (channel) supabase.removeChannel(channel);
    };
  }, [familyId]);
}
