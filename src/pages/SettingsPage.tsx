import { useState, type FormEvent } from 'react';
import { CheckCircle2, Globe, KeyRound, Loader2, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { PasswordInput } from '@/components/common/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import i18n, { saveLanguagePreference } from '@/locales/i18n';
import { updateOwnProfile, verifyCurrentPasswordAndUpdate } from '@/services/authService';
import type { LanguageCode } from '@/types';
import { cn } from '@/utils/cn';

export function SettingsPage() {
  const { t } = useTranslation();
  const { user, refreshProfile } = useAuth();
  const { theme, setTheme } = useTheme();

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [currentPassError, setCurrentPassError] = useState(false);
  const [newPassError, setNewPassError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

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
    setErr(null);
    setMsg(null);
    setCurrentPassError(false);
    setNewPassError(false);

    if (!user?.email) {
      setErr('Please sign in first.');
      return;
    }
    if (!currentPass) {
      setCurrentPassError(true);
      setErr('Please enter your current password.');
      return;
    }
    if (newPass.length < 6) {
      setNewPassError(true);
      setNewPass('');
      setConfirmPass('');
      setErr(t('auth.passwordMinLength'));
      return;
    }
    if (newPass !== confirmPass) {
      setNewPassError(true);
      setNewPass('');
      setConfirmPass('');
      setErr(t('auth.passwordMismatch'));
      return;
    }

    setBusy(true);
    try {
      await verifyCurrentPasswordAndUpdate(user.email, currentPass, newPass);
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      setMsg('Password updated successfully!');
    } catch (e2) {
      const m = e2 instanceof Error ? e2.message : t('common.errorGeneric');
      if (m.toLowerCase().includes('current password')) {
        setCurrentPassError(true);
        setCurrentPass('');
      }
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.settings')} backTo="/dashboard" />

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
          {theme === 'dark' ? <Moon className="h-4 w-4 text-amber-400" /> : <Sun className="h-4 w-4 text-amber-500" />}
          <span>{t('theme.label')}</span>
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void changeTheme('light')}
            className={cn(
              'rounded-xl border px-4 py-3 text-xs font-bold',
              theme === 'light' ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 dark:border-navy-700'
            )}
          >
            {t('theme.light')}
          </button>
          <button
            type="button"
            onClick={() => void changeTheme('dark')}
            className={cn(
              'rounded-xl border px-4 py-3 text-xs font-bold',
              theme === 'dark' ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 dark:border-navy-700'
            )}
          >
            {t('theme.dark')}
          </button>
        </div>
      </div>

      {/* Password Update */}
      {user && (
        <form onSubmit={handlePasswordChange} className="uni-card space-y-4 p-6">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <KeyRound className="h-4 w-4 text-teal-600" />
            <span>Change Password</span>
          </h2>
          {err && (
            <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
              {err}
            </p>
          )}
          {msg && (
            <p className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" /> {msg}
            </p>
          )}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-bold">{t('auth.currentPasswordLabel')} *</label>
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
                <label className="mb-1 block text-xs font-bold">{t('auth.newPasswordLabel')} *</label>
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
                <label className="mb-1 block text-xs font-bold">{t('auth.confirmPasswordLabel')} *</label>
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
            <span>{t('common.save')}</span>
          </button>
        </form>
      )}
    </div>
  );
}
