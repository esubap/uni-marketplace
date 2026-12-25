import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Mail,
  PenLine,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import { AvatarCropModal } from '@/components/common/AvatarCropModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import { checkPhoneAvailable, checkUsernameAvailable, updateOwnProfile, uploadOwnAvatar } from '@/services/authService';
import { cn } from '@/utils/cn';
import { extractEthiopianSubscriberDigits, validateEthiopianPhone } from '@/utils/phone';
import { hasMeaningfulBio, isSuperAdminEmail } from '@/utils/profile';
import { validateUsername } from '@/utils/username';

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, profile, refreshProfile } = useAuth();

  const [isEditing, setIsEditing] = useState(false);
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken'
  >('idle');
  const [department, setDepartment] = useState(profile?.department ?? '');
  const [yearOfStudy, setYearOfStudy] = useState(profile?.year_of_study ?? '1st Year');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [bio, setBio] = useState(
    hasMeaningfulBio(profile?.bio) ? (profile?.bio ?? '') : ''
  );
  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const resetFieldsFromProfile = () => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setUsername(profile.username ?? '');
    setDepartment(profile.department ?? '');
    setYearOfStudy(profile.year_of_study ?? '1st Year');
    setPhone(extractEthiopianSubscriberDigits(profile.phone ?? ''));
    setBio(hasMeaningfulBio(profile.bio) ? (profile.bio ?? '') : '');
    setUsernameStatus('idle');
  };

  // Sync loaded Supabase profile into form fields only when not actively editing
  useEffect(() => {
    if (!profile || isEditing) return;
    setFullName(profile.full_name ?? '');
    setUsername(profile.username ?? '');
    setDepartment(profile.department ?? '');
    setYearOfStudy(profile.year_of_study ?? '1st Year');
    setPhone(extractEthiopianSubscriberDigits(profile.phone ?? ''));
    setBio(hasMeaningfulBio(profile.bio) ? (profile.bio ?? '') : '');
  }, [isEditing, profile]);

  useEffect(() => {
    if (!isEditing) return;
    if (!username || username.trim().toLowerCase() === (profile?.username ?? '').toLowerCase()) {
      setUsernameStatus(validateUsername(username).valid ? 'idle' : username ? 'invalid' : 'idle');
      return;
    }
    if (!validateUsername(username).valid) {
      setUsernameStatus('invalid');
      return;
    }

    let active = true;
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailable(username, user?.id)
        .then((isFree) => {
          if (active) setUsernameStatus(isFree ? 'available' : 'taken');
        })
        .catch(() => {
          if (active) setUsernameStatus('idle');
        });
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isEditing, profile?.username, user?.id, username]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    setErrMsg(null);

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      setUsernameStatus('invalid');
      setErrMsg(
        usernameCheck.reason === 'spaces'
          ? t('auth.usernameInvalidSpaces')
          : usernameCheck.reason === 'startLetter'
            ? t('auth.usernameInvalidStart')
            : usernameCheck.reason === 'length'
              ? t('auth.usernameInvalidLength')
              : t('auth.usernameInvalidChars')
      );
      return;
    }

    const currentPhoneDigits = extractEthiopianSubscriberDigits(profile?.phone ?? '');
    const phoneChanged = phone !== currentPhoneDigits;
    let normalizedPhoneToSave: string | undefined;

    if (phoneChanged || !currentPhoneDigits) {
      const phoneCheck = validateEthiopianPhone(`+251${phone}`);
      if (!phoneCheck.valid) {
        setErrMsg(t('auth.phoneInvalid'));
        return;
      }
      normalizedPhoneToSave = phoneCheck.normalized;
    }

    const usernameChanged =
      username.trim().toLowerCase() !== (profile?.username ?? '').trim().toLowerCase();

    setBusy(true);
    try {
      const [isFree, phoneFree] = await Promise.all([
        usernameChanged ? checkUsernameAvailable(username, user.id) : Promise.resolve(true),
        normalizedPhoneToSave
          ? checkPhoneAvailable(normalizedPhoneToSave, user.id)
          : Promise.resolve(true),
      ]);
      if (!isFree) {
        setUsernameStatus('taken');
        setErrMsg(t('auth.usernameTaken'));
        setBusy(false);
        return;
      }
      if (!phoneFree) {
        setErrMsg(t('auth.phoneTaken'));
        setBusy(false);
        return;
      }

      await updateOwnProfile(user.id, {
        full_name: fullName.trim(),
        username: username.trim(),
        department: department.trim(),
        year_of_study: yearOfStudy,
        ...(normalizedPhoneToSave ? { phone: normalizedPhoneToSave } : {}),
        bio: bio.trim() || null,
      });
      await refreshProfile();
      setIsEditing(false);
      setMsg(t('common.saved'));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    setMsg(null);
    setErrMsg(null);
    setPendingAvatarFile(file);
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File) => {
    if (!user) return;
    setMsg(null);
    setErrMsg(null);
    setUploadingAvatar(true);
    try {
      await uploadOwnAvatar(user.id, croppedFile);
      await refreshProfile();
      setPendingAvatarFile(null);
      setMsg(t('profile.photoUpdated'));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleCancelEdit = () => {
    resetFieldsFromProfile();
    setErrMsg(null);
    setIsEditing(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.profile')} backTo="/" />

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {errMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errMsg}</span>
        </div>
      )}

      <div className="uni-card space-y-6 p-6">
        {/* Social-Media Style Profile Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-teal-600 text-2xl font-extrabold text-white shadow-sm">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.full_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (profile?.full_name?.[0] ?? user?.email?.[0] ?? 'U').toUpperCase()
                )}
              </div>
              {isEditing && (
                <label
                  title={t('profile.changePhoto')}
                  className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-md transition-colors hover:bg-teal-50 hover:text-teal-600 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:text-teal-400"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingAvatar}
                    className="hidden"
                    onChange={handleAvatarChange}
                  />
                </label>
              )}
            </div>

            <div className="min-w-0">
              <h2 className="flex flex-wrap items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
                <span>{profile?.full_name || user?.email}</span>
                <AdminBadge email={profile?.email ?? user?.email} />
              </h2>
              <p className="text-xs font-bold text-teal-600 dark:text-teal-400">
                @{profile?.username || 'member'}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {!isSuperAdminEmail(profile?.email ?? user?.email) && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-teal-600 dark:text-teal-300">
                    {profile?.role ?? 'student'}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[8.5px] font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-2.5 w-2.5" />
                  {t('profile.verifiedStudent')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditing ? (
              <button
                type="button"
                onClick={() => {
                  setMsg(null);
                  setErrMsg(null);
                  resetFieldsFromProfile();
                  setIsEditing(true);
                }}
                className="uni-btn-primary px-3.5 py-2 text-xs"
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>{t('profile.editProfile')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="uni-btn-secondary px-3 py-2 text-xs"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t('common.cancel')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Read-Only Social View OR Edit Profile Form */}
        {!isEditing ? (
          <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-navy-700">
            <div className="uni-surface rounded-xl p-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {t('profile.bioLabel')}
              </p>
              {hasMeaningfulBio(profile?.bio) ? (
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">
                  {profile?.bio?.trim()}
                </p>
              ) : (
                <p className="mt-1 select-none text-xs italic text-slate-400/65 dark:text-slate-500/75">
                  {t('profile.noBio')}
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="uni-surface flex items-center gap-3 rounded-xl p-3.5">
                <Mail className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-400">{t('auth.emailLabel')}</p>
                  <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {user?.email || profile?.email || t('profile.notSet')}
                  </p>
                </div>
              </div>

              <div className="uni-surface flex items-center gap-3 rounded-xl p-3.5">
                <Phone className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-400">{t('auth.phoneLabel')}</p>
                  <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {profile?.phone || t('profile.notSet')}
                  </p>
                </div>
              </div>

              <div className="uni-surface flex items-center gap-3 rounded-xl p-3.5">
                <BookOpen className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-400">{t('auth.departmentLabel')}</p>
                  <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {profile?.department || t('profile.notSet')}
                  </p>
                </div>
              </div>

              <div className="uni-surface flex items-center gap-3 rounded-xl p-3.5">
                <GraduationCap className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-400">{t('auth.yearLabel')}</p>
                  <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {profile?.year_of_study || '1st Year'}
                  </p>
                </div>
              </div>

              <div className="uni-surface flex items-center gap-3 rounded-xl p-3.5 sm:col-span-2">
                <Calendar className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <div>
                  <p className="text-[11px] font-bold text-slate-400">{t('profile.memberSince')}</p>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {profile?.created_at
                      ? new Date(profile.created_at).toLocaleDateString()
                      : '—'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="space-y-4 border-t border-slate-200 pt-5 dark:border-navy-700"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">{t('auth.fullNameLabel')}</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="uni-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('auth.usernameLabel')} *</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={cn(
                    'uni-input',
                    (usernameStatus === 'taken' || usernameStatus === 'invalid') && 'border-rose-500',
                    usernameStatus === 'available' && 'border-emerald-500'
                  )}
                />
                {usernameStatus === 'checking' && (
                  <p className="mt-1 text-[11px] text-teal-600">{t('auth.usernameChecking')}</p>
                )}
                {usernameStatus === 'available' && (
                  <p className="mt-1 text-[11px] text-emerald-600">{t('auth.usernameAvailable')}</p>
                )}
                {usernameStatus === 'taken' && (
                  <p className="mt-1 text-[11px] text-rose-600">{t('auth.usernameTaken')}</p>
                )}
                {usernameStatus === 'invalid' && (
                  <p className="mt-1 text-[11px] text-rose-600">{t('auth.usernameHint')}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('auth.departmentLabel')}</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="uni-input"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">{t('auth.yearLabel')}</label>
                <select
                  value={yearOfStudy}
                  onChange={(e) => setYearOfStudy(e.target.value)}
                  className="uni-input"
                >
                  <option value="1st Year">1st Year</option>
                  <option value="2nd Year">2nd Year</option>
                  <option value="3rd Year">3rd Year</option>
                  <option value="4th Year">4th Year</option>
                  <option value="5th Year">5th Year</option>
                  <option value="Postgraduate">Postgraduate</option>
                  <option value="Staff">Staff</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold">{t('auth.phoneLabel')} *</label>
                <div className="uni-input flex items-center gap-2 px-3 py-0">
                  <span className="shrink-0 select-none text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
                    +251
                  </span>
                  <span className="h-4 w-px shrink-0 bg-slate-300 dark:bg-navy-600" aria-hidden="true" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={14}
                    value={phone}
                    onChange={(e) => setPhone(extractEthiopianSubscriberDigits(e.target.value))}
                    placeholder={t('auth.phonePlaceholder')}
                    className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold">{t('profile.bioLabel')}</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t('profile.noBio')}
                  className="uni-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy} className="uni-btn-primary text-xs">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{t('common.save')}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="uni-btn-secondary text-xs"
              >
                {t('common.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>

      <AvatarCropModal
        file={pendingAvatarFile}
        busy={uploadingAvatar}
        onCancel={() => {
          if (!uploadingAvatar) setPendingAvatarFile(null);
        }}
        onConfirm={(croppedFile) => void handleConfirmCroppedAvatar(croppedFile)}
      />
    </div>
  );
}
