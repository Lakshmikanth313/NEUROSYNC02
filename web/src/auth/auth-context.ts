import { createContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { AppRole, Consent, Profile } from '../lib/database.types';

type ConsentChoices = Omit<Consent, 'user_id'>;

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  consent: Consent | null;
  isLoading: boolean;
  configError: string | null;
  accountError: string | null;
  consentReviewed: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    name: string;
    email: string;
    password: string;
    role: AppRole;
  }) => Promise<boolean>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  saveConsent: (choices: ConsentChoices) => Promise<void>;
  refreshProfile: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
