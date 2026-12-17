import type { ReactNode } from 'react';
import { Ban, Info } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/services/supabase';

export function MainLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { profile } = useAuth();
  const isRestricted = profile && (profile.status === 'banned' || profile.status === 'suspended');
  const isHome = pathname === '/';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-navy-900 dark:text-slate-100">
      <Navbar />
      {!isSupabaseConfigured && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>{t('app.supabaseNotice')}</span>
          </span>
        </div>
      )}
      {isRestricted && (
        <div className="border-b border-rose-300 bg-rose-50 px-4 py-2 text-center text-xs font-bold text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <span className="inline-flex items-center gap-1.5">
            <Ban className="h-3.5 w-3.5 shrink-0" />
            <span>
              Your account is currently {profile.status}. Contact the administrator (sesuba21@gmail.com) for assistance.
            </span>
          </span>
        </div>
      )}
      <main className={isHome ? 'flex-1' : 'flex-1 pb-24 md:pb-0'}>{children}</main>
      <Footer />
    </div>
  );
}
