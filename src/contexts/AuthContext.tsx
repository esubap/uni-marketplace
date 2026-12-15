import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import i18n, { saveLanguagePreference } from '@/locales/i18n';
import { fetchProfileById } from '@/services/authService';
import { supabase } from '@/services/supabase';
import type { UserProfile } from '@/types';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  const syncProfile = useCallback(async (userId: string) => {
    try {
      let prof = await fetchProfileById(userId);
      // Right after 6-digit OTP signup, the profile trigger row may take a moment to be visible
      for (let attempt = 0; !prof && attempt < 3; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        prof = await fetchProfileById(userId);
      }
      setProfile(prof);
      if (prof) {
        if (prof.preferred_language && prof.preferred_language !== i18n.language) {
          void i18n.changeLanguage(prof.preferred_language);
          saveLanguagePreference(prof.preferred_language);
        }
      }
    } catch (err) {
      console.error('Failed to sync profile:', err);
      setProfile(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    let targetId = user?.id;
    if (!targetId && supabase) {
      const { data } = await supabase.auth.getUser();
      targetId = data.user?.id;
    }
    if (!targetId) return;
    await syncProfile(targetId);
  }, [syncProfile, user]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      setUser(data.session?.user ?? null);
      if (data.session?.user) {
        await syncProfile(data.session.user.id);
      }
      if (active) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        void syncProfile(nextSession.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [syncProfile]);

  const signOut = async () => {
    setUser(null);
    setSession(null);
    setProfile(null);
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, refreshProfile, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
