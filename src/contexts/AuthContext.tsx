import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { fetchProfileById } from '@/services/authService';
import { supabase } from '@/services/supabase';
import type { UserProfile } from '@/types';

const ACCOUNT_NOTICE_KEY = 'uni-account-notice';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  accountNotice: string | null;
  clearAccountNotice: () => void;
  refreshProfile: (allowCreateFallback?: boolean) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isDeletedAuthError(err: { status?: number; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.status === 401 || err.status === 403 || err.status === 404) return true;
  const msg = (err.message ?? '').toLowerCase();
  return (
    msg.includes('does not exist') ||
    msg.includes('user_not_found') ||
    msg.includes('not found') ||
    msg.includes('invalid jwt') ||
    msg.includes('session_not_found')
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [accountNotice, setAccountNotice] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ACCOUNT_NOTICE_KEY);
    } catch {
      return null;
    }
  });

  const hadProfileRef = useRef(false);

  const clearAccountNotice = useCallback(() => {
    setAccountNotice(null);
    try {
      sessionStorage.removeItem(ACCOUNT_NOTICE_KEY);
    } catch {
      // ignore storage failure
    }
  }, []);

  const forceLogoutWithNotice = useCallback(async (notice: string) => {
    hadProfileRef.current = false;
    setAccountNotice(notice);
    try {
      sessionStorage.setItem(ACCOUNT_NOTICE_KEY, notice);
    } catch {
      // ignore storage failure
    }
    setUser(null);
    setSession(null);
    setProfile(null);
    if (supabase) {
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  }, []);

  const syncProfile = useCallback(
    async (
      userId: string,
      options?: { verifyServer?: boolean; allowCreateFallback?: boolean }
    ) => {
      try {
        if (options?.verifyServer && supabase) {
          const { data: userRes, error: userErr } = await supabase.auth.getUser();
          if (isDeletedAuthError(userErr) || (!userErr && !userRes.user)) {
            await forceLogoutWithNotice(
              'Your account has been deleted by an administrator. You have been signed out.'
            );
            return;
          }
        }

        let prof = await fetchProfileById(userId, Boolean(options?.allowCreateFallback));
        if (!prof && options?.allowCreateFallback) {
          for (let attempt = 0; !prof && attempt < 3; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 250));
            prof = await fetchProfileById(userId, true);
          }
        }

        if (!prof) {
          if (supabase) {
            const { data: authCheck, error: authErr } = await supabase.auth.getUser();
            const userRemoved =
              isDeletedAuthError(authErr) ||
              (!authErr && !authCheck.user) ||
              Boolean(authCheck.user?.email_confirmed_at && !options?.allowCreateFallback) ||
              hadProfileRef.current;
            if (userRemoved) {
              await forceLogoutWithNotice(
                'Your account has been deleted by an administrator. You have been signed out.'
              );
              return;
            }
          }
          setProfile(null);
          return;
        }

        if (prof.status === 'banned') {
          await forceLogoutWithNotice(
            'Your account has been banned by an administrator. Contact sesuba21@gmail.com for assistance.'
          );
          return;
        }
        if (prof.status === 'suspended') {
          await forceLogoutWithNotice(
            'Your account has been suspended by an administrator. Contact sesuba21@gmail.com for assistance.'
          );
          return;
        }

        hadProfileRef.current = true;
        setProfile(prof);
      } catch (err) {
        console.error('Failed to sync profile:', err);
      }
    },
    [forceLogoutWithNotice]
  );

  const refreshProfile = useCallback(
    async (allowCreateFallback = false) => {
      let targetId = user?.id;
      if (!targetId && supabase) {
        const { data } = await supabase.auth.getUser();
        targetId = data.user?.id;
      }
      if (!targetId) return;
      await syncProfile(targetId, { allowCreateFallback });
    },
    [syncProfile, user]
  );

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
        await syncProfile(data.session.user.id, { verifyServer: true });
      }
      if (active) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        clearAccountNotice();
        void syncProfile(nextSession.user.id);
      } else {
        hadProfileRef.current = false;
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [clearAccountNotice, syncProfile]);

  // Real-time + periodic enforcement when Admin deletes, bans, or suspends the active user
  useEffect(() => {
    if (!supabase || !user?.id) return;
    const uid = user.id;

    const channel = supabase
      .channel(`profile-guard-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            void forceLogoutWithNotice(
              'Your account has been deleted by an administrator. You have been signed out.'
            );
            return;
          }
          const updated = payload.new as Partial<UserProfile> | null;
          if (updated?.status === 'banned') {
            void forceLogoutWithNotice(
              'Your account has been banned by an administrator. Contact sesuba21@gmail.com for assistance.'
            );
            return;
          }
          if (updated?.status === 'suspended') {
            void forceLogoutWithNotice(
              'Your account has been suspended by an administrator. Contact sesuba21@gmail.com for assistance.'
            );
            return;
          }
          void syncProfile(uid);
        }
      )
      .subscribe();

    const checkNow = () => {
      void syncProfile(uid, { verifyServer: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkNow();
    };

    window.addEventListener('focus', checkNow);
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(checkNow, 12000);

    return () => {
      window.removeEventListener('focus', checkNow);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
      void supabase?.removeChannel(channel);
    };
  }, [forceLogoutWithNotice, syncProfile, user?.id]);

  const signOut = async () => {
    hadProfileRef.current = false;
    setUser(null);
    setSession(null);
    setProfile(null);
    if (supabase) {
      await supabase.auth.signOut();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        accountNotice,
        clearAccountNotice,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
