import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  AtSign,
  Camera,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  User,
  UserPlus,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AvatarCropModal } from '@/components/common/AvatarCropModal';
import { OtpInput } from '@/components/common/OtpInput';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { PasswordInput } from '@/components/common/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import {
  checkPhoneAvailable,
  checkUsernameAvailable,
  resendSignupOtp,
  sendPasswordResetOtp,
  signInWithEmail,
  signUpStudent,
  updateOwnProfile,
  uploadOwnAvatar,
  verifyResetOtpAndSetPassword,
  verifySignupOtp,
} from '@/services/authService';
import { supabase } from '@/services/supabase';
import type { LanguageCode } from '@/types';
import { cn } from '@/utils/cn';
import { extractEthiopianSubscriberDigits, validateEthiopianPhone } from '@/utils/phone';
import { validateUsername } from '@/utils/username';

type AuthMode = 'login' | 'register' | 'verify-otp' | 'forgot' | 'reset-otp';

export function AuthPage() {
  const { t, i18n } = useTranslation();
  const {
    user,
    loading: authLoading,
    accountNotice,
    clearAccountNotice,
    refreshProfile,
  } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialMode = (searchParams.get('mode') as AuthMode | null) ?? 'login';
  const nextPath = searchParams.get('next') ?? '/';
  const reasonParam = searchParams.get('reason');
  const reasonNotice =
    reasonParam === 'request'
      ? t('auth.signInRequiredRequest')
      : reasonParam === 'contact'
        ? t('auth.signInRequiredContact')
        : reasonParam === 'favorite'
          ? t('auth.signInRequiredFavorite')
          : null;

  const [mode, setMode] = useState<AuthMode>(
    initialMode === 'register' || initialMode === 'forgot'
      ? initialMode
      : initialMode === ('reset' as AuthMode)
        ? 'reset-otp'
        : 'login'
  );

  useEffect(() => {
    const m = searchParams.get('mode');
    if (m === 'login' || m === 'register' || m === 'forgot') {
      setMode(m);
    } else if (m === 'reset') {
      setMode('reset-otp');
    } else if (m) {
      setMode('login');
    }
  }, [searchParams]);

  // Once signed in, immediately leave AuthPage so Login/Register never linger after sign-in
  useEffect(() => {
    if (authLoading || !user) return;
    navigate(nextPath, { replace: true });
  }, [authLoading, navigate, nextPath, user]);

  // Shared state
  const [busy, setBusy] = useState(false);
  const [errorMsg, _setErrorMsg] = useState<string | null>(null);
  const [successMsg, _setSuccessMsg] = useState<string | null>(null);

  const setErrorMsg = useCallback(
    (value: string | null) => {
      _setErrorMsg(value);
      if (value) showToast(value, { variant: 'error', durationMs: 4200 });
    },
    [showToast]
  );

  const setSuccessMsg = useCallback(
    (value: string | null) => {
      _setSuccessMsg(value);
      if (value) showToast(value, { variant: 'success', durationMs: 3600 });
    },
    [showToast]
  );

  useEffect(() => {
    if (!errorMsg) return;
    const tId = window.setTimeout(() => _setErrorMsg(null), 4200);
    return () => window.clearTimeout(tId);
  }, [errorMsg]);

  useEffect(() => {
    if (!successMsg) return;
    const tId = window.setTimeout(() => _setSuccessMsg(null), 3600);
    return () => window.clearTimeout(tId);
  }, [successMsg]);

  useEffect(() => {
    if (reasonNotice) {
      showToast(reasonNotice, { variant: 'warning', durationMs: 4500 });
    }
  }, [reasonNotice, showToast]);
  const [passwordError, setPasswordError] = useState(false);
  const [otpError, setOtpError] = useState(false);
  const [otpResentInline, setOtpResentInline] = useState(false);

  // Login / Forgot state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register state (Username with live availability check + optional Profile Photo)
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken'
  >('idle');
  const [usernameHintError, setUsernameHintError] = useState<string | null>(null);
  const [department, setDepartment] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneStatus, setPhoneStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken'
  >('idle');
  const [phoneHintError, setPhoneHintError] = useState<string | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  const handleAvatarSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    setPendingAvatarFile(file);
  };

  useEffect(() => {
    if (mode !== 'register') return;
    if (!username) {
      setUsernameStatus('idle');
      setUsernameHintError(null);
      return;
    }

    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameStatus('invalid');
      setUsernameHintError(
        validation.reason === 'spaces'
          ? t('auth.usernameInvalidSpaces')
          : validation.reason === 'startLetter'
            ? t('auth.usernameInvalidStart')
            : validation.reason === 'length'
              ? t('auth.usernameInvalidLength')
              : t('auth.usernameInvalidChars')
      );
      return;
    }

    let active = true;
    setUsernameStatus('checking');
    setUsernameHintError(null);

    const timer = window.setTimeout(() => {
      void checkUsernameAvailable(username)
        .then((isFree) => {
          if (!active) return;
          if (isFree) {
            setUsernameStatus('available');
            setUsernameHintError(null);
          } else {
            setUsernameStatus('taken');
            setUsernameHintError(t('auth.usernameTaken'));
          }
        })
        .catch(() => {
          if (active) setUsernameStatus('idle');
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, t, username]);

  useEffect(() => {
    if (mode !== 'register') return;
    // Stay silent while the user is still typing their 9 digits after +251
    if (phone.length < 9) {
      setPhoneStatus('idle');
      setPhoneHintError(null);
      return;
    }

    const phoneCheck = validateEthiopianPhone(`+251${phone}`);
    if (!phoneCheck.valid) {
      setPhoneStatus('invalid');
      setPhoneHintError(t('auth.phoneInvalid'));
      return;
    }

    let active = true;
    setPhoneStatus('checking');
    setPhoneHintError(null);

    const timer = window.setTimeout(() => {
      void checkPhoneAvailable(phoneCheck.normalized)
        .then((isFree) => {
          if (!active) return;
          if (isFree) {
            setPhoneStatus('available');
            setPhoneHintError(null);
          } else {
            setPhoneStatus('taken');
            setPhoneHintError(t('auth.phoneTaken'));
          }
        })
        .catch(() => {
          if (active) setPhoneStatus('idle');
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, phone, t]);

  // OTP state (30-minute expiration countdown + 60-second resend cooldown)
  const OTP_EXPIRY_SECONDS = 30 * 60;
  const RESEND_COOLDOWN_SECONDS = 60;
  const [pendingEmail, setPendingEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    if ((mode !== 'verify-otp' && mode !== 'reset-otp') || otpSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setOtpSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, otpSecondsLeft]);

  useEffect(() => {
    if (mode !== 'verify-otp' || resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, resendCooldownSec]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const switchMode = (next: AuthMode, preserveFields = false) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    clearAccountNotice();
    setPasswordError(false);
    setOtpError(false);
    setOtpResentInline(false);
    if (!preserveFields) {
      setEmail('');
      setPassword('');
      setConfirmPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
    setMode(next);
  };

  const formatAuthError = (rawMessage: string, context: 'login' | 'otp' | 'other') => {
    const lower = rawMessage.toLowerCase();
    if (
      lower.includes('rate limit') ||
      lower.includes('too many') ||
      lower.includes('only request this after') ||
      lower.includes('over_email_send_rate_limit') ||
      lower.includes('over_request_rate_limit') ||
      lower.includes('exceeded') ||
      lower.includes('429')
    ) {
      const match = lower.match(/after\s+(\d+)\s+second/);
      if (match) {
        const waitSec = Number(match[1]);
        if (Number.isFinite(waitSec) && waitSec > 0) {
          setResendCooldownSec((prev) => Math.max(prev, waitSec));
          return `Too many OTP attempts. Please wait ${waitSec} seconds and try again later.`;
        }
      }
      return 'Too many OTP attempts for this email. Please wait a few minutes and try again later.';
    }
    if (context === 'login' && (lower.includes('invalid login') || lower.includes('invalid credentials'))) {
      return t('auth.invalidCredentials');
    }
    if (context === 'otp' && (lower.includes('token') || lower.includes('otp') || lower.includes('expired') || lower.includes('invalid'))) {
      return t('auth.invalidOtp');
    }
    return rawMessage || t('common.errorGeneric');
  };

  const handleStudentLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    clearAccountNotice();
    setPasswordError(false);
    setBusy(true);
    try {
      await signInWithEmail(email, password);
      await refreshProfile(true);
      navigate(nextPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setPasswordError(true);
      setPassword('');
      setErrorMsg(formatAuthError(msg, 'login'));
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setPasswordError(false);

    const validation = validateUsername(username);
    if (!validation.valid) {
      setUsernameStatus('invalid');
      const msg =
        validation.reason === 'spaces'
          ? t('auth.usernameInvalidSpaces')
          : validation.reason === 'startLetter'
            ? t('auth.usernameInvalidStart')
            : validation.reason === 'length'
              ? t('auth.usernameInvalidLength')
              : t('auth.usernameInvalidChars');
      setUsernameHintError(msg);
      setErrorMsg(msg);
      return;
    }

    const phoneCheck = validateEthiopianPhone(`+251${phone}`);
    if (!phoneCheck.valid) {
      setPhoneStatus('invalid');
      const phoneErr = t('auth.phoneInvalid');
      setPhoneHintError(phoneErr);
      setErrorMsg(phoneErr);
      phoneInputRef.current?.focus();
      return;
    }

    if (password.length < 6) {
      setPasswordError(true);
      setPassword('');
      setConfirmPassword('');
      setErrorMsg(t('auth.passwordMinLength'));
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError(true);
      setPassword('');
      setConfirmPassword('');
      setErrorMsg(t('auth.passwordMismatch'));
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg(t('auth.termsRequired'));
      return;
    }

    setBusy(true);
    try {
      const [isFree, phoneFree] = await Promise.all([
        checkUsernameAvailable(username),
        checkPhoneAvailable(phoneCheck.normalized),
      ]);
      if (!isFree) {
        setUsernameStatus('taken');
        setUsernameHintError(t('auth.usernameTaken'));
        setErrorMsg(t('auth.usernameTaken'));
        setBusy(false);
        return;
      }
      if (!phoneFree) {
        setPhoneStatus('taken');
        setPhoneHintError(t('auth.phoneTaken'));
        setErrorMsg(t('auth.phoneTaken'));
        phoneInputRef.current?.focus();
        setBusy(false);
        return;
      }

      const lang = (['en', 'am', 'om'].includes(i18n.language) ? i18n.language : 'en') as LanguageCode;
      const res = await signUpStudent({
        fullName,
        username,
        department,
        yearOfStudy,
        phone: phoneCheck.normalized,
        email,
        password,
        preferredLanguage: lang,
        preferredTheme: theme,
      });

      if (res.needsOtp) {
        setPendingEmail(email.trim());
        setOtpCode('');
        setOtpError(false);
        setOtpResentInline(false);
        setOtpSecondsLeft(OTP_EXPIRY_SECONDS);
        setResendCooldownSec(RESEND_COOLDOWN_SECONDS);
        setSuccessMsg(null);
        setMode('verify-otp');
      } else {
        if (avatarFile && supabase) {
          const { data: sess } = await supabase.auth.getUser();
          if (sess.user) {
            await uploadOwnAvatar(sess.user.id, avatarFile).catch(() => undefined);
          }
        }
        await refreshProfile(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(formatAuthError(msg, 'other'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySignupOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setOtpError(false);

    if (otpCode.trim().length !== 6) {
      setOtpError(true);
      setOtpCode('');
      setErrorMsg(t('auth.otpIncomplete'));
      return;
    }

    setBusy(true);
    try {
      await verifySignupOtp(pendingEmail, otpCode);
      if (supabase) {
        const { data: sess } = await supabase.auth.getUser();
        if (sess.user) {
          if (fullName.trim() && username.trim()) {
            const normalizedPhone = validateEthiopianPhone(`+251${phone}`).normalized;
            await updateOwnProfile(sess.user.id, {
              full_name: fullName.trim(),
              username: username.trim(),
              department: department.trim(),
              year_of_study: yearOfStudy,
              phone: normalizedPhone,
            }).catch(() => undefined);
          }
          if (avatarFile) {
            await uploadOwnAvatar(sess.user.id, avatarFile).catch(() => undefined);
          }
        }
      }
      await refreshProfile(true);
      navigate(nextPath, { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setOtpError(true);
      setOtpCode('');
      setErrorMsg(formatAuthError(msg, 'otp'));
    } finally {
      setBusy(false);
    }
  };

  const handleSendResetOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const targetEmail = email.trim();
      await sendPasswordResetOtp(targetEmail);
      setPendingEmail(targetEmail);
      setOtpCode('');
      setOtpError(false);
      setPasswordError(false);
      setNewPassword('');
      setConfirmNewPassword('');
      setOtpResentInline(false);
      setOtpSecondsLeft(OTP_EXPIRY_SECONDS);
      setSuccessMsg(null);
      setMode('reset-otp');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(formatAuthError(msg, 'other'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordWithOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setOtpError(false);
    setPasswordError(false);

    if (otpCode.trim().length !== 6) {
      setOtpError(true);
      setOtpCode('');
      setErrorMsg(t('auth.otpIncomplete'));
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError(true);
      setNewPassword('');
      setConfirmNewPassword('');
      setErrorMsg(t('auth.passwordMinLength'));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(true);
      setNewPassword('');
      setConfirmNewPassword('');
      setErrorMsg(t('auth.passwordMismatch'));
      return;
    }

    setBusy(true);
    try {
      await verifyResetOtpAndSetPassword(pendingEmail, otpCode, newPassword);
      setSuccessMsg(t('auth.passwordResetSuccess'));
      setPassword('');
      setMode('login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setOtpError(true);
      setOtpCode('');
      setErrorMsg(formatAuthError(msg, 'otp'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader
        title={
          mode === 'register'
            ? t('auth.registerTitle')
            : mode === 'forgot' || mode === 'reset-otp'
              ? t('auth.forgotTitle')
              : mode === 'verify-otp'
                ? t('auth.verifyOtpTitle')
                : t('auth.studentLoginTitle')
        }
        subtitle="Uni Marketplace — All Universities Student Exchange"
        onBack={
          mode === 'verify-otp'
            ? () => switchMode('register', true)
            : mode === 'reset-otp'
              ? () => switchMode('forgot', true)
              : undefined
        }
      />

      {/* Mode Switch Tabs (Only Login and Register visible) */}
      <div className="mx-auto flex max-w-md rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-navy-700 dark:bg-navy-850">
        {[
          { key: 'login' as const, label: t('nav.login') },
          { key: 'register' as const, label: t('nav.register') },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => switchMode(tab.key, tab.key === 'register' && mode === 'verify-otp')}
            className={cn(
              'flex-1 rounded-xl py-2.5 text-xs font-extrabold transition-all',
              mode === tab.key
                ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main Auth Card */}
      <div className={cn('uni-card mx-auto overflow-hidden shadow-glow', mode === 'register' ? 'max-w-2xl' : 'max-w-md')}>
        <div className="bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 px-6 py-6 text-center text-white">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            {mode === 'register' ? (
              <UserPlus className="h-6 w-6" />
            ) : mode === 'forgot' || mode === 'reset-otp' ? (
              <KeyRound className="h-6 w-6" />
            ) : (
              <Lock className="h-6 w-6" />
            )}
          </div>
          <h2 className="text-xl font-extrabold">
            {mode === 'register'
              ? t('auth.registerTitle')
              : mode === 'forgot' || mode === 'reset-otp'
                ? t('auth.forgotTitle')
                : mode === 'verify-otp'
                  ? t('auth.verifyOtpTitle')
                  : t('auth.studentLoginTitle')}
          </h2>
          <p className="mt-1 text-xs text-teal-50">
            {mode === 'register'
              ? t('auth.registerSub')
              : mode === 'forgot'
                ? t('auth.forgotSub')
                : t('auth.studentLoginSub')}
          </p>
        </div>

        <div className="space-y-4 p-6">
          {(errorMsg || accountNotice) && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-semibold leading-snug text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
              {errorMsg ?? accountNotice}
            </div>
          )}

          {reasonNotice && !errorMsg && !accountNotice && !successMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-snug text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{reasonNotice}</span>
            </div>
          )}

          {successMsg && !errorMsg && !accountNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-semibold leading-snug text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* 1. STUDENT LOGIN */}
          {mode === 'login' && (
            <form onSubmit={handleStudentLogin} autoComplete="off" className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t('auth.emailLabel')} *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    name="uni_login_email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder={t('auth.emailPlaceholder')}
                    className="uni-input pl-10"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.passwordLabel')} *
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-teal-600 hover:underline dark:text-teal-400"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{t('auth.forgotLink')}</span>
                  </button>
                </div>
                <PasswordInput
                  name="uni_login_password"
                  autoComplete="new-password"
                  required
                  error={passwordError}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setPasswordError(false);
                  }}
                  placeholder={t('auth.passwordLabel')}
                />
              </div>

              <button type="submit" disabled={busy} className="uni-btn-primary w-full py-3">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('auth.signInBtn')}</span>
              </button>

              <p className="pt-2 text-center text-xs text-slate-600 dark:text-slate-300">
                {t('auth.noAccount')}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-extrabold text-teal-600 hover:underline dark:text-teal-400"
                >
                  {t('nav.register')}
                </button>
              </p>
            </form>
          )}

          {/* 2. STUDENT REGISTRATION (Username with live availability + Gmail OTP) */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} autoComplete="off" className="space-y-4">
              {/* Optional Profile Photo Upload on Registration */}
              <div className="uni-surface flex flex-wrap items-center gap-4 p-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-teal-600 to-blue-600 text-lg font-extrabold text-white">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Avatar preview" className="h-full w-full object-cover" />
                  ) : (
                    (fullName?.[0] ?? 'U').toUpperCase()
                  )}
                </div>
                <div className="flex-1 space-y-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {t('auth.profilePhotoLabel')}
                  </p>
                  <label className="uni-btn-secondary inline-flex cursor-pointer px-3 py-1.5 text-xs">
                    <Camera className="h-3.5 w-3.5" />
                    <span>{avatarFile ? avatarFile.name : 'Choose Photo'}</span>
                    <input type="file" accept="image/*" onChange={handleAvatarSelect} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.fullNameLabel')} *
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t('auth.fullNamePlaceholder')}
                      className="uni-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.usernameLabel')} *
                  </label>
                  <div className="relative">
                    <AtSign className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        setErrorMsg(null);
                      }}
                      placeholder={t('auth.usernamePlaceholder')}
                      className={cn(
                        'uni-input pl-10 pr-9',
                        (usernameStatus === 'taken' || usernameStatus === 'invalid') &&
                          'border-rose-500 ring-2 ring-rose-500/20 focus:border-rose-500',
                        usernameStatus === 'available' &&
                          'border-emerald-500 ring-2 ring-emerald-500/20 focus:border-emerald-500'
                      )}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                      {usernameStatus === 'checking' && (
                        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                      )}
                      {usernameStatus === 'available' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {(usernameStatus === 'taken' || usernameStatus === 'invalid') && (
                        <AlertCircle className="h-4 w-4 text-rose-500" />
                      )}
                    </span>
                  </div>
                  {usernameStatus === 'checking' && (
                    <p className="mt-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                      {t('auth.usernameChecking')}
                    </p>
                  )}
                  {usernameStatus === 'available' && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      {t('auth.usernameAvailable')}
                    </p>
                  )}
                  {(usernameStatus === 'taken' || usernameStatus === 'invalid') && usernameHintError && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {usernameHintError}
                    </p>
                  )}
                  {usernameStatus === 'idle' && (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {t('auth.usernameHint')}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.departmentLabel')} *
                  </label>
                  <div className="relative">
                    <GraduationCap className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder={t('auth.departmentPlaceholder')}
                      className="uni-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.yearLabel')} *
                  </label>
                  <select
                    required
                    value={yearOfStudy}
                    onChange={(e) => setYearOfStudy(e.target.value)}
                    className={cn('uni-input', !yearOfStudy && 'text-slate-400 dark:text-slate-500')}
                  >
                    <option value="" disabled>
                      {t('auth.yearPlaceholder')}
                    </option>
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="5th Year">5th Year</option>
                    <option value="Postgraduate">Postgraduate</option>
                    <option value="Staff">Staff</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.phoneLabel')} *
                  </label>
                  <div
                    className={cn(
                      'uni-input flex items-center gap-2 px-3 py-0',
                      (phoneStatus === 'invalid' || phoneStatus === 'taken') &&
                        'border-rose-500 ring-2 ring-rose-500/20 focus-within:border-rose-500',
                      phoneStatus === 'available' &&
                        'border-emerald-500 ring-2 ring-emerald-500/20 focus-within:border-emerald-500'
                    )}
                  >
                    <span className="shrink-0 select-none text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                      +251
                    </span>
                    <span className="h-4 w-px shrink-0 bg-slate-300 dark:bg-navy-600" aria-hidden="true" />
                    <input
                      ref={phoneInputRef}
                      type="tel"
                      inputMode="numeric"
                      required
                      maxLength={14}
                      value={phone}
                      onChange={(e) => {
                        const next = extractEthiopianSubscriberDigits(e.target.value);
                        setPhone(next);
                        setErrorMsg(null);
                        if (next.length < 9) {
                          setPhoneStatus('idle');
                          setPhoneHintError(null);
                        }
                      }}
                      placeholder={t('auth.phonePlaceholder')}
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                    />
                    <span className="shrink-0">
                      {phoneStatus === 'checking' && (
                        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                      )}
                      {phoneStatus === 'available' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      )}
                      {(phoneStatus === 'invalid' || phoneStatus === 'taken') && (
                        <AlertCircle className="h-4 w-4 text-rose-500" />
                      )}
                    </span>
                  </div>
                  {(phoneStatus === 'invalid' || phoneStatus === 'taken') && phoneHintError && (
                    <p className="mt-1 text-[10.5px] font-semibold leading-tight text-rose-600 dark:text-rose-400">
                      {phoneHintError}
                    </p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.emailLabel')} *
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      name="uni_reg_email"
                      autoComplete="off"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('auth.emailPlaceholder')}
                      className="uni-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.passwordLabel')} *
                  </label>
                  <PasswordInput
                    name="uni_reg_password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    error={passwordError}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setPasswordError(false);
                    }}
                    placeholder={t('auth.createPasswordPlaceholder')}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.confirmPasswordLabel')} *
                  </label>
                  <PasswordInput
                    name="uni_reg_confirm_password"
                    autoComplete="new-password"
                    required
                    minLength={6}
                    error={passwordError}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordError(false);
                    }}
                    placeholder={t('auth.confirmPasswordLabel')}
                  />
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-teal-600"
                />
                <span>{t('auth.termsLabel')}</span>
              </label>

              <button type="submit" disabled={busy} className="uni-btn-primary w-full py-3">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('auth.registerBtn')}</span>
              </button>

              <p className="pt-1 text-center text-xs text-slate-600 dark:text-slate-300">
                {t('auth.haveAccount')}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-extrabold text-teal-600 hover:underline dark:text-teal-400"
                >
                  {t('nav.login')}
                </button>
              </p>
            </form>
          )}

          {/* 3. VERIFY SIGNUP OTP (6-digit Gmail OTP) */}
          {mode === 'verify-otp' && (
            <form onSubmit={handleVerifySignupOtp} className="space-y-3.5">
              <p className="text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {t('auth.verifyOtpSub', { email: pendingEmail })}
              </p>
              <OtpInput
                value={otpCode}
                error={otpError}
                onChange={(val) => {
                  setOtpCode(val);
                  setOtpError(false);
                }}
                disabled={busy}
              />
              <p className="px-1 text-center text-[9.5px] font-medium leading-tight text-amber-700/90 dark:text-amber-300/80">
                {t('auth.otpSpamHint')}
              </p>
              <button type="submit" disabled={busy} className="uni-btn-primary w-full py-3">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('auth.verifyOtpBtn')}</span>
              </button>
              <p
                className={cn(
                  'text-center text-[10.5px] font-semibold',
                  otpSecondsLeft === 0
                    ? 'text-rose-500 dark:text-rose-400'
                    : otpSecondsLeft <= 60
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {otpSecondsLeft > 0
                  ? `Code expires in ${formatCountdown(otpSecondsLeft)}`
                  : 'Code expired — tap Resend OTP Code'}
              </p>
              <div className="flex justify-between text-xs">
                <button
                  type="button"
                  disabled={busy || resendCooldownSec > 0}
                  onClick={() => {
                    setErrorMsg(null);
                    setSuccessMsg(null);
                    setOtpError(false);
                    setOtpCode('');
                    setOtpResentInline(false);
                    void resendSignupOtp(pendingEmail)
                      .then(() => {
                        setOtpResentInline(true);
                        setOtpSecondsLeft(OTP_EXPIRY_SECONDS);
                        setResendCooldownSec(RESEND_COOLDOWN_SECONDS);
                      })
                      .catch((err) => {
                        setOtpResentInline(false);
                        const msg = err instanceof Error ? err.message : '';
                        setErrorMsg(formatAuthError(msg, 'other'));
                      });
                  }}
                  className="font-bold text-teal-600 hover:underline disabled:cursor-not-allowed disabled:opacity-55 dark:text-teal-400"
                >
                  {resendCooldownSec > 0
                    ? `${t('auth.resendOtp')} (${resendCooldownSec}s)`
                    : otpResentInline
                      ? `${t('auth.resendOtp')} ✓`
                      : t('auth.resendOtp')}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register', true)}
                  className="font-semibold text-slate-500 hover:underline"
                >
                  {t('nav.back')}
                </button>
              </div>
            </form>
          )}

          {/* 4. FORGOT PASSWORD (Request 6-digit Reset OTP) */}
          {mode === 'forgot' && (
            <form onSubmit={handleSendResetOtp} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t('auth.emailLabel')} *
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="uni-input pl-10"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className="uni-btn-primary w-full py-3">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('auth.sendOtpBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="uni-btn-secondary w-full justify-center text-xs"
              >
                {t('nav.back')}
              </button>
            </form>
          )}

          {/* 5. RESET PASSWORD WITH 6-DIGIT OTP */}
          {mode === 'reset-otp' && (
            <form onSubmit={handleResetPasswordWithOtp} className="space-y-3.5">
              <p className="text-center text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                {t('auth.resetOtpSub', { email: pendingEmail || t('auth.emailPlaceholder') })}
              </p>
              {!pendingEmail && (
                <input
                  type="email"
                  required
                  value={pendingEmail}
                  onChange={(e) => setPendingEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  className="uni-input"
                />
              )}
              <OtpInput
                value={otpCode}
                error={otpError}
                onChange={(val) => {
                  setOtpCode(val);
                  setOtpError(false);
                }}
                disabled={busy}
              />
              <p className="px-1 text-center text-[9.5px] font-medium leading-tight text-amber-700/90 dark:text-amber-300/80">
                {t('auth.otpSpamHint')}
              </p>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t('auth.newPasswordLabel')} *
                </label>
                  <PasswordInput
                    required
                    minLength={6}
                    error={passwordError}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordError(false);
                    }}
                    placeholder={t('auth.newPasswordLabel')}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                    {t('auth.confirmPasswordLabel')} *
                  </label>
                  <PasswordInput
                    required
                    minLength={6}
                    error={passwordError}
                    value={confirmNewPassword}
                    onChange={(e) => {
                      setConfirmNewPassword(e.target.value);
                      setPasswordError(false);
                    }}
                    placeholder={t('auth.confirmPasswordLabel')}
                  />
              </div>
              <button type="submit" disabled={busy} className="uni-btn-primary w-full py-3">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('auth.resetPasswordBtn')}</span>
              </button>
              <p
                className={cn(
                  'text-center text-[10.5px] font-semibold',
                  otpSecondsLeft === 0
                    ? 'text-rose-500 dark:text-rose-400'
                    : otpSecondsLeft <= 60
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {otpSecondsLeft > 0
                  ? `Code expires in ${formatCountdown(otpSecondsLeft)}`
                  : 'Code expired — go Back to request a new code'}
              </p>
              <button
                type="button"
                onClick={() => switchMode('forgot', true)}
                className="uni-btn-secondary w-full justify-center text-xs"
              >
                {t('nav.back')}
              </button>
            </form>
          )}
        </div>
      </div>

      <AvatarCropModal
        file={pendingAvatarFile}
        onCancel={() => setPendingAvatarFile(null)}
        onConfirm={(croppedFile, previewUrl) => {
          setAvatarFile(croppedFile);
          setAvatarPreview(previewUrl);
          setPendingAvatarFile(null);
        }}
      />
    </div>
  );
}
