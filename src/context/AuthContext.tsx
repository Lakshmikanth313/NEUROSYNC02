import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { formatHumanError, isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabase';
import type {
  AffectedSide,
  ConsentRow,
  PatientProfileRow,
  ProfileRow,
  StrokeType,
  UserRole,
} from '../types/database';

interface SignUpParams {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
}

interface SavePatientProfileParams {
  strokeDate: string;
  affectedSide: AffectedSide;
  strokeType: StrokeType;
  goals: string;
}

interface SaveConsentParams {
  health_data: boolean;
  analysis: boolean;
  sharing_with_care_team: boolean;
  notifications: boolean;
}

function appRedirectUrl(route: string): string {
  const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
  return new URL(route.replace(/^\/+/, ''), baseUrl).toString();
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileRow | null;
  patientProfile: PatientProfileRow | null;
  consent: ConsentRow | null;
  accountDataError: string | null;
  loading: boolean;
  isConfigured: boolean;
  isPasswordRecovery: boolean;
  signUp: (params: SignUpParams) => Promise<{ needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  saveConsent: (values: SaveConsentParams) => Promise<void>;
  savePatientProfile: (values: SavePatientProfileParams) => Promise<void>;
  refreshUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [patientProfile, setPatientProfile] = useState<PatientProfileRow | null>(null);
  const [consent, setConsent] = useState<ConsentRow | null>(null);
  const [accountDataError, setAccountDataError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState<boolean>(false);

  const loadUserRecords = useCallback(async (activeUser: User | null) => {
    if (!activeUser || !supabase) {
      setProfile(null);
      setPatientProfile(null);
      setConsent(null);
      setAccountDataError(null);
      return;
    }

    const { data: profileData, error: profileErr } = await supabase
      .from('profiles')
      .select('id, full_name, role, created_at, updated_at')
      .eq('id', activeUser.id)
      .maybeSingle();

    if (profileErr) {
      console.error('[NeuroSync] Failed loading profiles:', profileErr);
      setProfile(null);
      setPatientProfile(null);
      setConsent(null);
      setAccountDataError(formatHumanError(profileErr));
      return;
    }

    let resolvedProfile = profileData as ProfileRow | null;

    // Fallback insert if handle_new_user metadata wasn't populated yet
    if (!resolvedProfile) {
      const meta = activeUser.user_metadata ?? {};
      const fallbackRole: UserRole =
        meta.role === 'therapist' || meta.role === 'caregiver' ? meta.role : 'patient';
      const fallbackName =
        typeof meta.full_name === 'string' && meta.full_name.trim()
          ? meta.full_name.trim()
          : activeUser.email?.split('@')[0] ?? 'NeuroSync User';

      const { data: insertedProfile, error: insertProfileError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: activeUser.id,
            full_name: fallbackName,
            role: fallbackRole,
          },
          { onConflict: 'id' },
        )
        .select('id, full_name, role, created_at, updated_at')
        .maybeSingle();

      if (insertProfileError) {
        console.error('[NeuroSync] Failed creating the missing profile:', insertProfileError);
        setProfile(null);
        setPatientProfile(null);
        setConsent(null);
        setAccountDataError(formatHumanError(insertProfileError));
        return;
      }

      if (insertedProfile) {
        resolvedProfile = insertedProfile as ProfileRow;
      } else {
        setAccountDataError(
          'Your account profile is missing and could not be created. Apply the NeuroSync base schema and profile trigger in Supabase.',
        );
        setProfile(null);
        setPatientProfile(null);
        setConsent(null);
        return;
      }
    }

    setProfile(resolvedProfile);

    if (resolvedProfile?.role === 'patient') {
      const [consentResult, patientResult] = await Promise.all([
        supabase
          .from('consents')
          .select('user_id, health_data, analysis, sharing_with_care_team, notifications, created_at, updated_at')
          .eq('user_id', activeUser.id)
          .maybeSingle(),
        supabase
          .from('patient_profiles')
          .select('user_id, stroke_date, affected_side, stroke_type, goals, created_at, updated_at')
          .eq('user_id', activeUser.id)
          .maybeSingle(),
      ]);

      setConsent((consentResult.data as ConsentRow | null) ?? null);
      setPatientProfile((patientResult.data as PatientProfileRow | null) ?? null);
      const loadError = consentResult.error ?? patientResult.error;
      if (loadError) {
        console.error('[NeuroSync] Failed loading consent or patient profile:', loadError);
        setAccountDataError(formatHumanError(loadError));
      } else {
        setAccountDataError(null);
      }
    } else {
      setConsent(null);
      setPatientProfile(null);
      setAccountDataError(null);
    }
  }, []);

  const refreshUserData = useCallback(async () => {
    await loadUserRecords(user);
  }, [loadUserRecords, user]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;
        if (error) {
          console.error('[NeuroSync] getSession error:', error);
        }
        const nextSession = data.session ?? null;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        await loadUserRecords(nextSession?.user ?? null);
        if (mounted) setLoading(false);
      })
      .catch((err) => {
        console.error('[NeuroSync] Unexpected auth init error:', err);
        setAccountDataError(formatHumanError(err));
        if (mounted) setLoading(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      }
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(true);
      void loadUserRecords(nextSession?.user ?? null)
        .catch((err) => {
          console.error('[NeuroSync] Failed loading account records:', err);
          setAccountDataError(formatHumanError(err));
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadUserRecords]);

  useEffect(() => {
    if (!user || !supabase) return;

    const client = supabase;
    const channel = client
      .channel(`account-records-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'consents',
          filter: `user_id=eq.${user.id}`,
        },
        () => void loadUserRecords(user),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'patient_profiles',
          filter: `user_id=eq.${user.id}`,
        },
        () => void loadUserRecords(user),
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [loadUserRecords, user]);

  const signUp = async ({ fullName, email, password, role }: SignUpParams) => {
    const client = requireSupabase();
    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role,
        },
        emailRedirectTo: appRedirectUrl('login'),
      },
    });
    if (error) {
      throw new Error(formatHumanError(error));
    }
    return { needsEmailConfirmation: !data.session };
  };

  const signIn = async (email: string, password: string) => {
    const client = requireSupabase();
    const { error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      throw new Error(formatHumanError(error));
    }
  };

  const signOut = async () => {
    const client = requireSupabase();
    const { error } = await client.auth.signOut();
    if (error) {
      throw new Error(formatHumanError(error));
    }
    setProfile(null);
    setPatientProfile(null);
    setConsent(null);
    setAccountDataError(null);
    setIsPasswordRecovery(false);
  };

  const sendPasswordReset = async (email: string) => {
    const client = requireSupabase();
    const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: appRedirectUrl('reset-password'),
    });
    if (error) {
      throw new Error(formatHumanError(error));
    }
  };

  const updatePassword = async (newPassword: string) => {
    const client = requireSupabase();
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      throw new Error(formatHumanError(error));
    }
    setIsPasswordRecovery(false);
  };

  const saveConsent = async (values: SaveConsentParams) => {
    if (!user) throw new Error('You must be signed in to save consent settings.');
    const client = requireSupabase();
    const { data, error } = await client
      .from('consents')
      .upsert(
        {
          user_id: user.id,
          ...values,
        },
        { onConflict: 'user_id' },
      )
      .select('user_id, health_data, analysis, sharing_with_care_team, notifications, created_at, updated_at')
      .single();

    if (error) {
      throw new Error(formatHumanError(error));
    }
    setConsent(data as ConsentRow);
  };

  const savePatientProfile = async (values: SavePatientProfileParams) => {
    if (!user) throw new Error('You must be signed in to save your patient profile.');
    const client = requireSupabase();
    const { data, error } = await client
      .from('patient_profiles')
      .upsert(
        {
          user_id: user.id,
          stroke_date: values.strokeDate || null,
          affected_side: values.affectedSide,
          stroke_type: values.strokeType,
          goals: values.goals.trim() || null,
        },
        { onConflict: 'user_id' },
      )
      .select('user_id, stroke_date, affected_side, stroke_type, goals, created_at, updated_at')
      .single();

    if (error) {
      throw new Error(formatHumanError(error));
    }
    setPatientProfile(data as PatientProfileRow);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        patientProfile,
        consent,
        accountDataError,
        loading,
        isConfigured: isSupabaseConfigured,
        isPasswordRecovery,
        signUp,
        signIn,
        signOut,
        sendPasswordReset,
        updatePassword,
        saveConsent,
        savePatientProfile,
        refreshUserData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
