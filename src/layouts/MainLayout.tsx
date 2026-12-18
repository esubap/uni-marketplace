import { useEffect, useState, type ReactNode } from 'react';
import { Ban, Info, LogOut, ShieldCheck, Wrench } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Footer } from '@/components/layout/Footer';
import { Navbar } from '@/components/layout/Navbar';
import { useAuth } from '@/contexts/AuthContext';
import { fetchSiteSettings } from '@/services/marketplaceService';
import { isSupabaseConfigured } from '@/services/supabase';
import { isSuperAdminEmail } from '@/utils/profile';

export function MainLayout({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user, profile, loading: authLoading, signOut } = useAuth();
  const [maintenanceMode, setMaintenanceMode] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSettings = () => {
      void fetchSiteSettings().then((settings) => {
        if (active) setMaintenanceMode(settings.maintenance_mode === 'true');
      });
    };
    loadSettings();

    const onUpdated = () => loadSettings();
    window.addEventListener('uni-site-settings-updated', onUpdated);
    const timer = window.setInterval(loadSettings, 15000);
    return () => {
      active = false;
      window.removeEventListener('uni-site-settings-updated', onUpdated);
      window.clearInterval(timer);
    };
  }, [pathname]);

  const isSuperAdmin = isSuperAdminEmail(profile?.email ?? user?.email);
  const isRestricted = profile && (profile.status === 'banned' || profile.status === 'suspended');
  const isHome = pathname === '/';
  const showMaintenanceGate =
    maintenanceMode && !authLoading && !isSuperAdmin && pathname !== '/auth';

  if (showMaintenanceGate) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center text-slate-900 dark:bg-navy-900 dark:text-slate-100">
        <div className="uni-card w-full max-w-md space-y-5 p-8 shadow-2xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-blue-600 text-white shadow-glow">
            <Wrench className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
              Uni Marketplace Is Updating
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              We are currently performing scheduled maintenance and improvements. Please check back soon.
            </p>
          </div>

          <div className="border-t border-slate-200/80 pt-4 dark:border-navy-700/70">
            {user ? (
              <div className="space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Signed in as <span className="font-bold">{user.email}</span>
                </p>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="uni-btn-secondary mx-auto px-4 py-2 text-xs"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('nav.logout')}</span>
                </button>
              </div>
            ) : (
              <Link
                to="/auth?mode=login"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition-colors hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Admin Access</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-navy-900 dark:text-slate-100">
      <Navbar />
      {maintenanceMode && isSuperAdmin && (
        <div className="border-b border-amber-400 bg-amber-50 px-4 py-2 text-center text-xs font-extrabold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
          <span className="inline-flex flex-wrap items-center justify-center gap-2">
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            <span>
              Maintenance Mode is ON — normal users are blocked while you (Super Admin) can still use and test the site.
            </span>
            <Link to="/admin" className="underline hover:opacity-80">
              Manage in Admin Panel
            </Link>
          </span>
        </div>
      )}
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
