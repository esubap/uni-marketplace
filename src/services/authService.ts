import { supabase } from '@/services/supabase';
import type { LanguageCode, RegisterPayload, ThemeMode, UserProfile } from '@/types';
import { compressImageToWebp, validateImageFile } from '@/utils/image';
import { validateUsername } from '@/utils/username';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured in uni-marketplace/.env yet.');
  }
  return supabase;
}

export async function checkUsernameAvailable(
  rawUsername: string,
  excludeUserId?: string
): Promise<boolean> {
  const clean = rawUsername.trim();
  if (!validateUsername(clean).valid) return false;
  if (!supabase) return true;

  const { data, error } = await supabase.rpc('check_username_available', {
    p_username: clean,
    p_exclude_user_id: excludeUserId ?? null,
  });

  if (error) {
    console.warn('Username availability RPC fallback:', error.message);
    return true;
  }
  return Boolean(data);
}

export async function signUpStudent(payload: RegisterPayload): Promise<{ needsOtp: boolean }> {
  const client = requireClient();
  const cleanUsername = payload.username.trim();
  const check = validateUsername(cleanUsername);
  if (!check.valid) {
    throw new Error('Please choose a valid username (3-30 characters, no spaces).');
  }

  const available = await checkUsernameAvailable(cleanUsername);
  if (!available) {
    throw new Error('This username is already taken. Please choose a different username.');
  }

  const { data, error } = await client.auth.signUp({
    email: payload.email.trim(),
    password: payload.password,
    options: {
      data: {
        full_name: payload.fullName.trim(),
        username: cleanUsername,
        department: payload.department.trim(),
        year_of_study: payload.yearOfStudy,
        phone: payload.phone.trim(),
        preferred_language: payload.preferredLanguage,
        preferred_theme: payload.preferredTheme,
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }
  return { needsOtp: !data.session };
}

export async function verifySignupOtp(email: string, token: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'signup',
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function resendSignupOtp(email: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.resend({
    type: 'signup',
    email: email.trim(),
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function sendPasswordResetOtp(email: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim());
  if (error) {
    throw new Error(error.message);
  }
}

export async function verifyResetOtpAndSetPassword(
  email: string,
  token: string,
  newPassword: string
): Promise<void> {
  const client = requireClient();
  const { error: otpError } = await client.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: 'recovery',
  });
  if (otpError) {
    throw new Error(otpError.message);
  }

  const { error: passError } = await client.auth.updateUser({
    password: newPassword,
  });
  if (passError) {
    throw new Error(passError.message);
  }
  await client.auth.signOut();
}

export async function updateOwnPassword(newPassword: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function verifyCurrentPasswordAndUpdate(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const client = requireClient();
  const { error: checkErr } = await client.auth.signInWithPassword({
    email: email.trim(),
    password: currentPassword,
  });
  if (checkErr) {
    throw new Error('Current password is incorrect. Please try again.');
  }

  const { error } = await client.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    throw new Error(error.message);
  }
}

async function buildFallbackUsername(email: string, userId: string): Promise<string> {
  const base = email
    .split('@')[0]
    .replace(/[^A-Za-z0-9_.]/g, '')
    .slice(0, 18) || 'student';
  const suffix = userId.replace(/-/g, '').slice(0, 4);
  return `${base}_${suffix}`;
}

export async function ensureProfileForUser(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data: authData } = await supabase.auth.getUser();
  const authUser = authData.user;
  if (!authUser || authUser.id !== userId) return null;

  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  const email = authUser.email ?? '';
  const metaUsername = (meta.username ?? '').trim();
  const username = validateUsername(metaUsername).valid
    ? metaUsername
    : await buildFallbackUsername(email, userId);

  const row = {
    id: userId,
    full_name: meta.full_name?.trim() || email.split('@')[0] || 'Student',
    username,
    department: meta.department?.trim() || '',
    year_of_study: meta.year_of_study?.trim() || '1st Year',
    email,
    phone: meta.phone?.trim() || '',
    role: email.toLowerCase() === 'sesuba21@gmail.com' ? 'admin' : 'student',
    status: 'active',
    preferred_language: meta.preferred_language === 'am' || meta.preferred_language === 'om' ? meta.preferred_language : 'en',
    preferred_theme: meta.preferred_theme === 'light' ? 'light' : 'dark',
  };

  const { data, error } = await supabase
    .from('profiles')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .maybeSingle();

  if (error || !data) return null;
  return data as UserProfile;
}

export async function fetchProfileById(userId: string): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (!error && data) {
    return data as UserProfile;
  }
  return ensureProfileForUser(userId);
}

export async function updateOwnProfile(
  userId: string,
  updates: Partial<{
    full_name: string;
    username: string;
    department: string;
    year_of_study: string;
    phone: string;
    bio: string | null;
    preferred_language: LanguageCode;
    preferred_theme: ThemeMode;
  }>
): Promise<UserProfile> {
  const client = requireClient();
  const { data: existing } = await client
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (!existing) {
    await ensureProfileForUser(userId);
  }

  const { data, error } = await client
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select('*')
    .maybeSingle();

  if (error || !data) {
    throw new Error(error?.message ?? 'Could not save profile.');
  }
  return data as UserProfile;
}

export async function uploadOwnAvatar(userId: string, file: File): Promise<string> {
  const client = requireClient();
  const check = validateImageFile(file, 3);
  if (!check.valid) throw new Error(check.error ?? 'Invalid image');

  const compressed = await compressImageToWebp(file, 512);
  const path = `${userId}/avatar_${Date.now()}.webp`;

  const { error: upErr } = await client.storage
    .from('avatars')
    .upload(path, compressed, { contentType: 'image/webp', upsert: true });

  if (upErr) {
    throw new Error(upErr.message);
  }

  const { data: existing } = await client
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .maybeSingle();

  if (!existing) {
    await ensureProfileForUser(userId);
  }

  const publicUrl = client.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  const { error: dbErr } = await client
    .from('profiles')
    .update({ avatar_url: publicUrl })
    .eq('id', userId);
  if (dbErr) {
    throw new Error(dbErr.message);
  }
  return publicUrl;
}
