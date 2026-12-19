/**
 * Environment configuration. Values come from EXPO_PUBLIC_* variables
 * (.env.local in development, EAS environment variables in builds).
 * Nothing secret belongs here: the publishable key is designed to be public
 * and all data access is enforced by Row Level Security.
 */
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const env = {
  supabaseUrl: url ?? '',
  supabaseKey: key ?? '',
  isConfigured: Boolean(url && key),
} as const;
