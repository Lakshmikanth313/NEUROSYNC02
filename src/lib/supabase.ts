import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('https://') &&
  !supabaseAnonKey.includes('your-supabase-anon-key');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are missing.',
    );
  }
  return supabase;
}

export function formatHumanError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  console.error('[NeuroSync]', error);
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('invalid login credentials')) {
      return 'Incorrect email or password. Please check your credentials and try again.';
    }
    if (msg.includes('email not confirmed')) {
      return 'Please verify your email address using the link sent to your inbox before signing in.';
    }
    if (msg.includes('user already registered')) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (msg.includes('row-level security') || msg.includes('permission denied')) {
      return 'You do not have permission to view or update this record.';
    }
    if (msg.includes('failed to fetch') || msg.includes('network')) {
      return 'Network connection unavailable. Check your internet connection and retry.';
    }
    if (msg.includes('jwt') || msg.includes('session')) {
      return 'Your session expired. Please sign in again.';
    }
    return error.message;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return formatHumanError(new Error(String((error as { message: unknown }).message)), fallback);
  }
  return fallback;
}
