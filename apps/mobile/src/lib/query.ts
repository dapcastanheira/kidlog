import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Show cached data instantly (tablet after restart, phone offline),
      // then refresh in the background.
      networkMode: 'offlineFirst',
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24 * 7,
      retry: 3,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000),
    },
    mutations: {
      networkMode: 'online',
      retry: 1,
    },
  },
});

/** Persists the query cache so the dashboard survives restarts offline. */
export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'kidlog-query-cache-v1',
  throttleTime: 2000,
});

// TanStack Query learns about connectivity from NetInfo, and refetches stale
// queries when the app returns to the foreground.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => {
    setOnline(Boolean(state.isConnected) && state.isInternetReachable !== false);
  }),
);

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (status) => {
    focusManager.setFocused(status === 'active');
  });
}

export const qk = {
  memberships: (userId: string | undefined) => ['memberships', userId] as const,
  family: (familyId: string) => ['family', familyId] as const,
  members: (familyId: string) => ['family', familyId, 'members'] as const,
  children: (familyId: string) => ['family', familyId, 'children'] as const,
  child: (familyId: string, childId: string) => ['family', familyId, 'children', childId] as const,
  categories: (familyId: string) => ['family', familyId, 'categories'] as const,
  taskCategories: (familyId: string) => ['family', familyId, 'task-categories'] as const,
  events: (familyId: string, fromIso: string, toIso: string) => ['family', familyId, 'events', fromIso, toIso] as const,
  eventsAll: (familyId: string) => ['family', familyId, 'events'] as const,
  event: (familyId: string, eventId: string) => ['family', familyId, 'event', eventId] as const,
  tasks: (familyId: string) => ['family', familyId, 'tasks'] as const,
  health: (familyId: string, childId: string) => ['family', familyId, 'health', childId] as const,
  milestones: (familyId: string, childId: string) => ['family', familyId, 'milestones', childId] as const,
  shopping: (familyId: string) => ['family', familyId, 'shopping'] as const,
  invitations: (familyId: string) => ['family', familyId, 'invitations'] as const,
  notificationPrefs: (familyId: string) => ['family', familyId, 'notification-prefs'] as const,
  dashboardDevices: (familyId: string) => ['family', familyId, 'dashboard-devices'] as const,
  dashboardConfig: (familyId: string, deviceId: string) => ['family', familyId, 'dashboard-config', deviceId] as const,
};
