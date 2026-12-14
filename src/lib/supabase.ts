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

type SupabaseErrorDetails = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
  status?: unknown;
};

function isSupabaseErrorDetails(error: unknown): error is SupabaseErrorDetails {
  return typeof error === 'object' && error !== null;
}

export function assertRpcSuccess(data: unknown, error: unknown): unknown {
  if (error) {
    throw new Error(formatHumanError(error));
  }

  if (typeof data === 'object' && data !== null && 'success' in data && data.success === false) {
    const responseError =
      'error' in data && typeof data.error === 'string' && data.error.trim()
        ? data.error
        : 'The server could not complete this request. Please try again.';
    throw new Error(responseError);
  }

  return data;
}

export function isMissingRpcFunctionError(error: unknown): boolean {
  if (!isSupabaseErrorDetails(error)) return false;
  return error.code === 'PGRST202' || error.code === '42883';
}

export async function refreshRecoveryIndex(
  client: SupabaseClient,
  patientId: string,
): Promise<string | null> {
  try {
    const { data, error } = await client.rpc('recompute_recovery_index', {
      patient_uuid: patientId,
    });
    assertRpcSuccess(data, error);
    return null;
  } catch (error) {
    console.error('[NeuroSync] Recovery index refresh failed after saving patient data:', error);
    return `Your entry was saved, but the recovery summary could not be refreshed. ${formatHumanError(error)}`;
  }
}

export function formatHumanError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  console.error('[NeuroSync]', error);
  const details = isSupabaseErrorDetails(error) ? error : null;
  const code = typeof details?.code === 'string' ? details.code : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof details?.message === 'string'
        ? details.message
        : '';
  const diagnostic = [
    message,
    typeof details?.details === 'string' ? details.details : '',
    typeof details?.hint === 'string' ? details.hint : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  if (code === '42501' || diagnostic.includes('row-level security') || diagnostic.includes('permission denied')) {
    if (diagnostic.includes('row-level security')) {
      return 'The database rejected this record under its privacy rules. Confirm you are using the correct account and, for shared records, that care-team sharing is enabled.';
    }
    return 'The signed-in database role is missing access for this operation. The Supabase administrator must apply the NeuroSync database migrations; do not disable row-level security.';
  }
  if (code === 'PGRST202' || code === '42883' || diagnostic.includes('function') && diagnostic.includes('does not exist')) {
    return 'A required database function is missing. Apply the NeuroSync recovery and care-privacy migrations in Supabase.';
  }
  if (code === 'PGRST205' || code === '42P01') {
    return 'A required database table is missing. Apply the NeuroSync base schema and migrations in Supabase.';
  }
  if (code === 'PGRST204' || code === '42703') {
    return 'The database schema is out of date. Apply the latest NeuroSync migrations in Supabase.';
  }
  if (code === '23505') {
    return 'This record already exists. Refresh the page and try again.';
  }
  if (code === '23503') {
    return 'This record depends on another record that is missing or no longer available.';
  }
  if (code === '23514' || code === '22P02') {
    return 'Some entered values are not accepted. Review the fields and try again.';
  }

  const msg = message.toLowerCase();
  if (msg.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (msg.includes('email not confirmed')) {
    return 'Please verify your email address using the link sent to your inbox before signing in.';
  }
  if (msg.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Network connection unavailable. Check your internet connection and retry.';
  }
  if (msg.includes('jwt') || msg.includes('session')) {
    return 'Your session expired. Please sign in again.';
  }
  return message || fallback;
}
