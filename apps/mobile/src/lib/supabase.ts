import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Database } from '@kidlog/shared';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { env } from './env';

export const supabase = createClient<Database>(
  env.supabaseUrl || 'http://127.0.0.1:54321',
  env.supabaseKey || 'missing-key',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      // The tablet must keep its session across restarts: persisted always.
      persistSession: true,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 10 },
    },
  },
);

// Refresh tokens only while the app is in the foreground (Supabase guidance
// for React Native), and resume immediately when it returns.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

/** Turns a Supabase/PostgREST error into a sentence a parent can read. */
export function friendlyError(error: unknown): string {
  if (!error) return 'Something went wrong. Please try again.';
  const message =
    typeof error === 'object' && error && 'message' in error ? String((error as { message: unknown }).message) : String(error);
  if (/Failed to fetch|Network request failed|network/i.test(message)) {
    return 'You seem to be offline. Check your connection and try again.';
  }
  if (/Invalid login credentials/i.test(message)) return 'That email and password do not match.';
  if (/User already registered/i.test(message)) return 'An account with this email already exists. Try signing in.';
  if (/row-level security|42501|Not allowed/i.test(message)) return "You don't have permission to do that.";
  return message;
}
