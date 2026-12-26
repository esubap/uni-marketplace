import { useState, type FormEvent } from 'react';
import {
  BellRing,
  ChevronRight,
  ClipboardList,
  Globe,
  Heart,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Package,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { PasswordInput } from '@/components/common/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import i18n, { saveLanguagePreference } from '@/locales/i18n';
import { updateOwnProfile, verifyCurrentPasswordAndUpdate } from '@/services/authService';
import type { LanguageCode } from '@/types';
import { cn } from '@/utils/cn';
import {
  getDeviceNotificationPermission,
  requestDeviceNotificationPermission,
  showDeviceNotification,
  type DeviceNotifPermission,
} from '@/utils/deviceNotifications';

export function SettingsPage() {
  const { t } = useTranslation();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [currentPassError, setCurrentPassError] = useState(false);
  const [newPassError, setNewPassError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [notifPerm, setNotifPerm] = useState<DeviceNotifPermission>(() =>
    getDeviceNotificationPermission()
  );

  const isStaff = Boolean(
    (profile && ['admin', 'moderator'].includes(profile.role)) ||
      user?.email?.trim().toLowerCase() === 'sesuba21@gmail.com'
  );

  const changeLanguage = async (code: LanguageCode) => {
    void i18n.changeLanguage(code);
    saveLanguagePreference(code);
    if (user) {
      await updateOwnProfile(user.id, { preferred_language: code }).catch(() => undefined);
      await refreshProfile();
    }
  };

  const changeTheme = async (mode: 'light' | 'dark') => {
    setTheme(mode);
    if (user) {
      await updateOwnProfile(user.id, { preferred_theme: mode }).catch(() => undefined);
      await refreshProfile();
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setCurrentPassError(false);
    setNewPassError(false);

    if (!user?.email) {
      showToast('Please sign in first.', { variant: 'warning' });
      return;
    }
    if (!currentPass) {
      setCurrentPassError(true);
      showToast('Please enter your current password.', { variant: 'error' });
      return;
    }
    if (newPass.length < 6) {
      setNewPassError(true);
      setNewPass('');
      setConfirmPass('');
      showToast(t('auth.passwordMinLength'), { variant: 'error' });
      return;
    }
    if (newPass !== confirmPass) {
      setNewPassError(true);
      setNewPass('');
      setConfirmPass('');
      showToast(t('auth.passwordMismatch'), { variant: 'error' });
      return;
    }

    setBusy(true);
    try {
      await verifyCurrentPasswordAndUpdate(user.email, currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      showToast('Password updated successfully!', { variant: 'success' });
    } catch (e2) {
      const m = e2 instanceof Error ? e2.message : t('common.errorGeneric');
      if (m.toLowerCase().includes('current password')) {
        setCurrentPassError(true);
        setCurrentPass('');
      }
      showToast(m, { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth?mode=login', { replace: true });
  };

  const menuItems = [
    ...(user
      ? [
          { to: '/profile', label: t('nav.profile'), icon: User },
          { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
          { to: '/my-products', label: t('nav.myProducts'), icon: Package },
          { to: '/requests', label: t('nav.requests'), icon: ClipboardList },
          { to: '/favorites', label: t('nav.favorites'), icon: Heart },
          { to: '/messages', label: t('nav.messages'), icon: MessageSquare },
        ]
      : []),
    { to: '/how-it-works', label: t('nav.howItWorks'), icon: HelpCircle },
    { to: '/safety-tips', label: t('nav.safetyTips'), icon: ShieldCheck },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.settings')} backTo="/" />

      {/* Account & Marketplace Menu */}
      <div className="uni-card space-y-4 p-6">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t('settings.accountMenuTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t('settings.accountMenuSub')}
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="uni-surface flex items-center justify-between rounded-xl px-4 py-3 text-xs font-bold text-slate-800 transition-colors hover:border-teal-500 hover:bg-teal-50/50 dark:text-slate-100 dark:hover:bg-navy-800"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>{item.label}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>
            );
          })}
          {isStaff && (
            <Link
              to="/admin"
              className="uni-btn-admin justify-between sm:col-span-2"
            >
              <span className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5" />
                <span>{t('nav.admin')}</span>
              </span>
              <ChevronRight className="h-5 w-5" />
            </Link>
          )}
        </div>
      </div>

      {/* Language */}
      <div className="uni-card space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          <Globe className="h-4 w-4 text-teal-600" />
          <span>{t('language.label')}</span>
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {([
            { code: 'en', label: t('language.en') },
            { code: 'am', label: t('language.am') },
            { code: 'om', label: t('language.om') },
          ] as const).map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => void changeLanguage(item.code)}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors',
                i18n.language === item.code
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Theme */}
      <div className="uni-card space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-base font-extrabold">
          {theme === 'dark' ? (
            <Moon className="h-4 w-4 text-amber-400" />
          ) : (
            <Sun className="h-4 w-4 text-amber-500" />
          )}
          <span>{t('theme.label')}</span>
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void changeTheme('light')}
            className={cn(
              'rounded-xl border px-4 py-3 text-xs font-bold',
              theme === 'light'
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-200 dark:border-navy-700'
            )}
          >
            {t('theme.light')}
          </button>
          <button
            type="button"
            onClick={() => void changeTheme('dark')}
            className={cn(
              'rounded-xl border px-4 py-3 text-xs font-bold',
              theme === 'dark'
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-200 dark:border-navy-700'
            )}
          >
            {t('theme.dark')}
          </button>
        </div>
      </div>

      {/* Device Control Panel Notifications */}
      {notifPerm !== 'unsupported' && (
        <div className="uni-card flex flex-wrap items-center justify-between gap-3 p-6">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-extrabold">
              <BellRing className="h-4 w-4 text-teal-600" />
              <span>Phone & Control Panel Alerts</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {notifPerm === 'granted'
                ? 'Active — new chat messages & purchase alerts appear in your notification panel with the Uni Marketplace logo.'
                : notifPerm === 'denied'
                  ? 'Blocked in browser settings. Allow notifications for this site in Chrome/browser settings to receive control panel alerts.'
                  : 'Get Telegram-style chat & purchase alerts in your notification panel while Uni Marketplace is open in the background.'}
            </p>
          </div>
          {notifPerm === 'default' ? (
            <button
              type="button"
              onClick={() => {
                void requestDeviceNotificationPermission().then((perm) => {
                  setNotifPerm(perm);
                  if (perm === 'granted') {
                    void showDeviceNotification({
                      title: 'Uni Marketplace Alerts Enabled',
                      body: 'New chat messages and purchase updates will appear here.',
                      url: '/messages',
                      tag: 'uni-test',
                    });
                    showToast('Control panel alerts enabled!', { variant: 'success' });
                  } else if (perm === 'denied') {
                    showToast('Notifications blocked in browser settings.', { variant: 'warning' });
                  }
                });
              }}
              className="uni-btn-primary text-xs"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>Enable Alerts</span>
            </button>
          ) : notifPerm === 'granted' ? (
            <button
              type="button"
              onClick={() => {
                void showDeviceNotification({
                  title: 'Uni Marketplace',
                  body: 'Control panel notifications are working with your Uni Marketplace logo.',
                  url: '/messages',
                  tag: 'uni-test',
                });
                showToast('Test notification sent to your notification bar!', { variant: 'info' });
              }}
              className="uni-btn-secondary text-xs"
            >
              Test Alert
            </button>
          ) : null}
        </div>
      )}

      {/* Security & Password Update */}
      {user && (
        <form onSubmit={handlePasswordChange} className="uni-card space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <KeyRound className="h-4 w-4 text-teal-600" />
            <span>{t('settings.securityTitle')}</span>
          </h2>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold">
                {t('auth.currentPasswordLabel')} *
              </label>
              <PasswordInput
                required
                error={currentPassError}
                value={currentPass}
                onChange={(e) => {
                  setCurrentPass(e.target.value);
                  setCurrentPassError(false);
                }}
                placeholder={t('auth.currentPasswordLabel')}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {t('auth.newPasswordLabel')} *
                </label>
                <PasswordInput
                  required
                  minLength={6}
                  error={newPassError}
                  value={newPass}
                  onChange={(e) => {
                    setNewPass(e.target.value);
                    setNewPassError(false);
                  }}
                  placeholder={t('auth.newPasswordLabel')}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">
                  {t('auth.confirmPasswordLabel')} *
                </label>
                <PasswordInput
                  required
                  minLength={6}
                  error={newPassError}
                  value={confirmPass}
                  onChange={(e) => {
                    setConfirmPass(e.target.value);
                    setNewPassError(false);
                  }}
                  placeholder={t('auth.confirmPasswordLabel')}
                />
              </div>
            </div>
          </div>
          <button type="submit" disabled={busy} className="uni-btn-primary text-xs">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{t('settings.changePasswordBtn')}</span>
          </button>
        </form>
      )}

      {/* Account Overview & Sign Out */}
      {user && (
        <div className="uni-card flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t('settings.accountInfoTitle')}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('settings.signedInAs')}: <span className="font-bold text-slate-800 dark:text-slate-200">{user.email}</span>
              {profile?.username ? ` (@${profile.username})` : ''} ·{' '}
              <span className="uppercase">{profile?.role ?? 'student'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSignOutConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
            <span>{t('nav.logout')}</span>
          </button>
        </div>
      )}

      <ConfirmModal
        open={signOutConfirmOpen}
        title="Are you sure you want to sign out?"
        message="You will need to sign in again to access your account and messages."
        confirmLabel="Yes"
        cancelLabel="No"
        variant="danger"
        busy={signingOut}
        onConfirm={() => {
          setSigningOut(true);
          void handleSignOut().finally(() => {
            setSigningOut(false);
            setSignOutConfirmOpen(false);
          });
        }}
        onCancel={() => setSignOutConfirmOpen(false)}
      />
    </div>
  );
}
