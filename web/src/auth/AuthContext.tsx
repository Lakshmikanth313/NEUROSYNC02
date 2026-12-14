import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { AppRole, Consent, Profile } from '../lib/database.types';
import { getSupabaseClient } from '../lib/supabase';
import { friendlyAuthError } from './errors';
import { AuthContext, type AuthContextValue } from './auth-context';

type ConsentChoices = Omit<Consent, 'user_id'>;

function consentReviewKey(userId: string): string {
  return `neurosync-consent-reviewed:${userId}`;
}

function hasReviewedConsent(userId: string): boolean {
  try {
    return window.localStorage.getItem(consentReviewKey(userId)) === 'true';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [configuration] = useState(() => {
    try {
      return { client: getSupabaseClient(), error: null as string | null };
    } catch (error) {
      return {
        client: null,
        error: error instanceof Error
          ? error.message
          : 'Supabase is not configured. Add the website environment variables and reload.',
      };
    }
  });
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [consentReviewed, setConsentReviewed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const client = configuration.client;
  const appBaseUrl = `${window.location.origin}${import.meta.env.BASE_URL}`;

  useEffect(() => {
    if (!client) {
      setIsLoading(false);
      return;
    }

    let active = true;
    let requestVersion = 0;
    setIsLoading(true);

    const loadAccount = async (userId: string) => {
      const currentRequest = ++requestVersion;
      setAccountError(null);
      try {
        const [profileResult, consentResult] = await Promise.all([
          client
            .from('profiles')
            .select('id, full_name, role')
            .eq('id', userId)
            .maybeSingle(),
          client
            .from('consents')
            .select('user_id, health_data, analysis, sharing_with_care_team, notifications')
            .eq('user_id', userId)
            .maybeSingle(),
        ]);

        if (profileResult.error) throw profileResult.error;
        if (consentResult.error) throw consentResult.error;
        if (!profileResult.data || !consentResult.data) {
          throw new Error('The signed-in account is missing its profile or consent record.');
        }

        if (!active || currentRequest !== requestVersion) return;
        setProfile(profileResult.data);
        setConsent(consentResult.data);
        setConsentReviewed(hasReviewedConsent(userId));
      } catch (error) {
        if (!active || currentRequest !== requestVersion) return;
        setProfile(null);
        setConsent(null);
        setConsentReviewed(false);
        setAccountError(
          friendlyAuthError(
            error,
            'Your NeuroSync account details could not be loaded.',
          ),
        );
      } finally {
        if (active && currentRequest === requestVersion) setIsLoading(false);
      }
    };

    const clearAccount = () => {
      requestVersion += 1;
      setSession(null);
      setUser(null);
      setProfile(null);
      setConsent(null);
      setConsentReviewed(false);
      setAccountError(null);
      setIsLoading(false);
    };

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (!nextSession?.user) {
        clearAccount();
        return;
      }

      if (event !== 'TOKEN_REFRESHED') {
        setIsLoading(true);
        queueMicrotask(() => {
          if (active) void loadAccount(nextSession.user.id);
        });
      }
    });

    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setAccountError(
          friendlyAuthError(error, 'Your saved session could not be restored.'),
        );
        setIsLoading(false);
        return;
      }

      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        void loadAccount(data.session.user.id);
      } else {
        clearAccount();
      }
    });

    return () => {
      active = false;
      requestVersion += 1;
      subscription.unsubscribe();
    };
  }, [client, refreshVersion]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    },
    [appBaseUrl, client],
  );

  const signUp = useCallback(
    async (input: { name: string; email: string; password: string; role: AppRole }) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { data, error } = await client.auth.signUp({
        email: input.email.trim(),
        password: input.password,
        options: {
          data: { full_name: input.name.trim(), role: input.role },
          emailRedirectTo: `${appBaseUrl}login`,
        },
      });
      if (error) throw error;
      return !data.session;
    },
    [appBaseUrl, client],
  );

  const signOut = useCallback(async () => {
    if (!client) throw new Error('Supabase is not configured.');
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }, [client]);

  const requestPasswordReset = useCallback(
    async (email: string) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${appBaseUrl}reset-password`,
      });
      if (error) throw error;
    },
    [appBaseUrl, client],
  );

  const updatePassword = useCallback(
    async (password: string) => {
      if (!client) throw new Error('Supabase is not configured.');
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
    },
    [client],
  );

  const saveConsent = useCallback(
    async (choices: ConsentChoices) => {
      if (!client || !user) throw new Error('Sign in before saving consent settings.');
      const { data, error } = await client
        .from('consents')
        .upsert({ user_id: user.id, ...choices }, { onConflict: 'user_id' })
        .select('user_id, health_data, analysis, sharing_with_care_team, notifications')
        .single();
      if (error) throw error;

      setConsent(data);
      try {
        window.localStorage.setItem(consentReviewKey(user.id), 'true');
      } catch (storageError) {
        console.error('Could not remember the consent review on this browser:', storageError);
      }
      setConsentReviewed(true);
    },
    [client, user],
  );

  const refreshProfile = useCallback(() => {
    setRefreshVersion((current) => current + 1);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      profile,
      consent,
      isLoading,
      configError: configuration.error,
      accountError,
      consentReviewed,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      saveConsent,
      refreshProfile,
    }),
    [
      user,
      session,
      profile,
      consent,
      isLoading,
      configuration.error,
      accountError,
      consentReviewed,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      updatePassword,
      saveConsent,
      refreshProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
