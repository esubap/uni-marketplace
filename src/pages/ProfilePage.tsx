import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, Camera, CheckCircle2, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import { checkUsernameAvailable, updateOwnProfile, uploadOwnAvatar } from '@/services/authService';
import { cn } from '@/utils/cn';
import { validateUsername } from '@/utils/username';

export function ProfilePage() {
  const { t } = useTranslation();
  const { user, profile, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'invalid' | 'checking' | 'available' | 'taken'
  >('idle');
  const [department, setDepartment] = useState(profile?.department ?? '');
  const [yearOfStudy, setYearOfStudy] = useState(profile?.year_of_study ?? '1st Year');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [busy, setBusy] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Sync loaded Supabase profile into form fields whenever profile hydrates or refreshes
  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name ?? '');
    setUsername(profile.username ?? '');
    setDepartment(profile.department ?? '');
    setYearOfStudy(profile.year_of_study ?? '1st Year');
    setPhone(profile.phone ?? '');
    setBio(profile.bio ?? '');
  }, [profile]);

  useEffect(() => {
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
  }, [profile?.username, user?.id, username]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    setErrMsg(null);

    if (!validateUsername(username).valid) {
      setUsernameStatus('invalid');
      setErrMsg(t('auth.usernameInvalidChars'));
      return;
    }

    setBusy(true);
    try {
      const isFree = await checkUsernameAvailable(username, user.id);
      if (!isFree) {
        setUsernameStatus('taken');
        setErrMsg(t('auth.usernameTaken'));
        setBusy(false);
        return;
      }

      await updateOwnProfile(user.id, {
        full_name: fullName,
        username: username.trim(),
        department,
        year_of_study: yearOfStudy,
        phone,
        bio: bio.trim() || null,
      });
      await refreshProfile();
      setMsg(t('common.saved'));
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setMsg(null);
    setErrMsg(null);
    setUploadingAvatar(true);
    try {
      await uploadOwnAvatar(user.id, file);
      await refreshProfile();
      setMsg('Profile photo updated successfully!');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not upload profile photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.profile')} backTo="/dashboard" />

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4" />
          <span>{msg}</span>
        </div>
      )}
      {errMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <AlertCircle className="h-4 w-4" />
          <span>{errMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="uni-card space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-teal-600 text-xl font-extrabold text-white">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.full_name} className="h-full w-full object-cover" />
              ) : (
                (profile?.full_name?.[0] ?? user?.email?.[0] ?? 'U').toUpperCase()
              )}
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {profile?.full_name || user?.email}
              </p>
              <p className="text-xs text-slate-500">
                @{profile?.username || 'member'} · {user?.email}
              </p>
              <span className="mt-1 inline-block rounded-full bg-teal-500/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-teal-600 dark:text-teal-300">
                {profile?.role ?? 'student'}
              </span>
            </div>
          </div>

          <label className="uni-btn-secondary cursor-pointer text-xs">
            {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            <span>{uploadingAvatar ? 'Uploading...' : 'Change Photo'}</span>
            <input type="file" accept="image/*" disabled={uploadingAvatar} className="hidden" onChange={handleAvatarChange} />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold">{t('auth.fullNameLabel')}</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="uni-input" />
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
            <input type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className="uni-input" />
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
          <div>
            <label className="mb-1 block text-xs font-bold">{t('auth.phoneLabel')}</label>
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="uni-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">Bio</label>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="uni-input" />
          </div>
        </div>

        <button type="submit" disabled={busy} className="uni-btn-primary text-xs">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{t('common.save')}</span>
        </button>
      </form>
    </div>
  );
}
