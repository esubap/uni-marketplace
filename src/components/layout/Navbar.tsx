import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Globe,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PlusCircle,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { NotificationsBell } from '@/components/common/NotificationsBell';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import i18n, { saveLanguagePreference } from '@/locales/i18n';
import { updateOwnProfile } from '@/services/authService';
import type { LanguageCode } from '@/types';
import { cn } from '@/utils/cn';

const LANGUAGES: Array<{ code: LanguageCode; label: string; fullName: string }> = [
  { code: 'en', label: 'EN', fullName: 'English' },
  { code: 'am', label: 'አማ', fullName: 'አማርኛ' },
  { code: 'om', label: 'ORO', fullName: 'Afaan Oromoo' },
];

export function Navbar() {
  const { t } = useTranslation();
  const { user, profile, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [mobileLangOpen, setMobileLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement | null>(null);
  const mobileLangRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langOpen && !mobileLangOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (langOpen && langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
      if (mobileLangOpen && mobileLangRef.current && !mobileLangRef.current.contains(e.target as Node)) {
        setMobileLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [langOpen, mobileLangOpen]);

  const activeLang = LANGUAGES.find((l) => l.code === i18n.language) ?? LANGUAGES[0];

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      setMobileOpen(false);
      await signOut();
      setSignOutConfirmOpen(false);
      navigate('/auth?mode=login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const isStaff = Boolean(
    (profile && ['admin', 'moderator'].includes(profile.role)) ||
      user?.email?.trim().toLowerCase() === 'sesuba21@gmail.com'
  );

  const changeLang = (code: LanguageCode) => {
    void i18n.changeLanguage(code);
    saveLanguagePreference(code);
    setLangOpen(false);
    setMobileLangOpen(false);
    if (user) {
      void updateOwnProfile(user.id, { preferred_language: code }).catch(() => undefined);
    }
  };

  const desktopLinks = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/products', label: t('nav.browse'), icon: ShoppingBag },
    { to: '/how-it-works', label: t('nav.howItWorks'), icon: Globe },
    { to: '/safety-tips', label: t('nav.safetyTips'), icon: ShieldCheck },
  ];

  const mobileBottomLinks = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/products', label: t('nav.products'), icon: ShoppingBag },
    { to: '/sell', label: t('nav.sell'), icon: PlusCircle },
    { to: '/messages', label: t('nav.messages'), icon: MessageSquare },
    { to: user ? '/profile' : '/auth?mode=login', label: user ? t('nav.profile') : t('nav.login'), icon: User },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white dark:border-navy-700/80 dark:bg-navy-900 md:bg-white/95 md:backdrop-blur-md md:dark:bg-navy-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2 shrink-0 sm:gap-2.5" onClick={() => setMobileOpen(false)}>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-blue-600 text-white shadow-sm sm:h-9 sm:w-9">
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="leading-tight">
              <p className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-base">
                Uni <span className="text-teal-600 dark:text-teal-400">Marketplace</span>
              </p>
              <p className="hidden text-[10px] font-semibold text-slate-500 dark:text-slate-400 sm:block">
                All Universities Student Hub
              </p>
            </div>
          </Link>

          {/* Desktop Center Navigation */}
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {desktopLinks.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors',
                      isActive
                        ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-navy-800 dark:hover:text-white'
                    )
                  }
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Front Right-Side Controls (Easy Sign In / Register or Authenticated Quick Actions) */}
          <div className="hidden items-center gap-2 md:flex">
            {/* Collapsible Language Dropdown (only current code shown; expands vertically on click) */}
            <div ref={langRef} className="relative">
              <button
                type="button"
                onClick={() => setLangOpen((p) => !p)}
                aria-expanded={langOpen}
                aria-label={t('language.label')}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-3 text-xs font-extrabold text-slate-700 transition-colors hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100 dark:hover:bg-navy-700"
              >
                <span>{activeLang.label}</span>
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform', langOpen && 'rotate-180')}
                />
              </button>
              {langOpen && (
                <div className="absolute right-0 z-50 mt-2 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-navy-700 dark:bg-navy-900">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => changeLang(l.code)}
                      className={cn(
                        'flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-bold transition-colors',
                        i18n.language === l.code
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800'
                      )}
                    >
                      <span>{l.label}</span>
                      <span className="text-[11px] font-medium opacity-75">{l.fullName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <>
                <Link to="/sell" className="uni-btn-primary px-3.5 py-2 text-xs">
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>{t('nav.sell')}</span>
                </Link>
                <Link
                  to="/messages"
                  title={t('nav.messages')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
                >
                  <MessageSquare className="h-4 w-4" />
                </Link>
                <NotificationsBell />
                <Link
                  to="/settings"
                  title={t('nav.settings')}
                  aria-label={t('nav.settings')}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
                >
                  <Settings className="h-4 w-4" />
                </Link>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-navy-700 dark:text-slate-200 dark:hover:bg-navy-800"
                >
                  <LayoutDashboard className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{t('nav.dashboard')}</span>
                </Link>
                {isStaff && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 px-4 py-2 text-xs font-extrabold text-white shadow-md shadow-amber-500/20 ring-1 ring-amber-300/50 transition-all hover:brightness-110"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{profile?.role === 'moderator' ? t('nav.moderator') : t('nav.admin')}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-rose-50 hover:text-rose-700 dark:border-navy-700 dark:text-slate-200 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{t('nav.logout')}</span>
                </button>
              </>
            ) : (
              /* Prominent Front-Right Sign In & Register Box */
              <div className="flex items-center gap-2 rounded-2xl border border-teal-200/80 bg-teal-50/60 p-1 dark:border-teal-500/30 dark:bg-navy-800">
                <Link
                  to="/auth?mode=login"
                  className="rounded-xl px-3.5 py-1.5 text-xs font-extrabold text-teal-700 transition-colors hover:bg-white dark:text-teal-300 dark:hover:bg-navy-700"
                >
                  {t('nav.login')}
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="uni-btn-primary px-4 py-1.5 text-xs shadow-none"
                >
                  {t('nav.register')}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Top Controls (Language dropdown directly before Sign In!) */}
          <div className="flex items-center gap-1.5 md:hidden">
            <div ref={mobileLangRef} className="relative">
              <button
                type="button"
                onClick={() => setMobileLangOpen((p) => !p)}
                aria-expanded={mobileLangOpen}
                aria-label={t('language.label')}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-2.5 text-[11px] font-extrabold text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-100"
              >
                <span>{activeLang.label}</span>
                <ChevronDown
                  className={cn('h-3 w-3 transition-transform', mobileLangOpen && 'rotate-180')}
                />
              </button>
              {mobileLangOpen && (
                <div className="absolute right-0 z-50 mt-2 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-navy-700 dark:bg-navy-900">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => changeLang(l.code)}
                      className={cn(
                        'flex w-full items-center justify-between px-3.5 py-2 text-left text-xs font-bold transition-colors',
                        i18n.language === l.code
                          ? 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800'
                      )}
                    >
                      <span>{l.label}</span>
                      <span className="text-[11px] font-medium opacity-75">{l.fullName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileLangOpen(false);
                toggleTheme();
              }}
              aria-label={theme === 'dark' ? t('theme.switchToLight') : t('theme.switchToDark')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
            <NotificationsBell />
            <button
              type="button"
              onClick={() => {
                setMobileLangOpen(false);
                setMobileOpen((p) => !p);
              }}
              aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.menu')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer (only items not already duplicated on Home / Top / Bottom bars) */}
        {mobileOpen && (
          <div className="max-h-[78vh] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 animate-fade-up dark:border-navy-700 dark:bg-navy-900 md:hidden">
            {user && (
              <div className="mb-3 flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-navy-850">
                <span className="truncate font-extrabold text-slate-900 dark:text-white">
                  {profile?.full_name || user.email}
                </span>
                <span className="shrink-0 font-bold text-teal-600 dark:text-teal-400">
                  @{profile?.username || user.email?.split('@')[0] || 'member'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              {[
                { to: '/settings', label: t('nav.settings'), icon: Settings },
                { to: '/how-it-works', label: t('nav.howItWorks'), icon: Globe },
                { to: '/safety-tips', label: t('nav.safetyTips'), icon: ShieldCheck },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex items-center gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-800 dark:bg-navy-850 dark:text-slate-200"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 dark:border-navy-700">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setSignOutConfirmOpen(true);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-extrabold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{t('nav.logout')}</span>
                </button>
              ) : (
                <>
                  <Link
                    to="/auth?mode=login"
                    onClick={() => setMobileOpen(false)}
                    className="uni-btn-secondary flex-1 justify-center px-3 py-2.5 text-xs"
                  >
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/auth?mode=register"
                    onClick={() => setMobileOpen(false)}
                    className="uni-btn-primary flex-1 justify-center px-3 py-2.5 text-xs"
                  >
                    {t('nav.register')}
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Sticky Bottom Quick Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white dark:border-navy-700 dark:bg-navy-900 md:hidden"
      >
        {mobileBottomLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold',
                  isActive
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                )
              }
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate px-0.5">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <ConfirmModal
        open={signOutConfirmOpen}
        title="Are you sure you want to sign out?"
        message="You will need to sign in again to access your account and messages."
        confirmLabel="Yes"
        cancelLabel="No"
        variant="danger"
        busy={signingOut}
        onConfirm={() => void handleSignOut()}
        onCancel={() => setSignOutConfirmOpen(false)}
      />
    </>
  );
}
