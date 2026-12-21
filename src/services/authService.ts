import { supabase } from '@/services/supabase';
import type { LanguageCode, RegisterPayload, ThemeMode, UserProfile } from '@/types';
import { compressImageToWebp, validateImageFile } from '@/utils/image';
import { validateEthiopianPhone } from '@/utils/phone';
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

export async function checkPhoneAvailable(
  rawPhone: string,
  excludeUserId?: string
): Promise<boolean> {
  const check = validateEthiopianPhone(rawPhone);
  if (!check.valid) return false;
  if (!supabase) return true;

  const { data, error } = await supabase.rpc('check_phone_available', {
    p_phone: check.normalized,
    p_exclude_user_id: excludeUserId ?? null,
  });

  if (error) {
    console.warn('Phone availability RPC fallback:', error.message);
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

  const phoneCheck = validateEthiopianPhone(payload.phone);
  if (!phoneCheck.valid) {
    throw new Error(
      'Invalid phone number. Please enter a valid 10-digit Ethiopian number (09..., 07..., +2519..., or +2517...) and try another one.'
    );
  }

  const [available, phoneAvailable] = await Promise.all([
    checkUsernameAvailable(cleanUsername),
    checkPhoneAvailable(phoneCheck.normalized),
  ]);
  if (!available) {
    throw new Error('This username is already taken. Please choose a different username.');
  }
  if (!phoneAvailable) {
    throw new Error('This phone number is already registered. Please try another one.');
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
        phone: phoneCheck.normalized,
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
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) {
    throw new Error(error.message);
  }

  if (data.user) {
    const { data: prof } = await client
      .from('profiles')
      .select('id, status')
      .eq('id', data.user.id)
      .maybeSingle();

    if (!prof) {
      await client.auth.signOut({ scope: 'local' });
      throw new Error('This account has been removed or is not activated.');
    }
    if (prof.status === 'banned') {
      await client.auth.signOut({ scope: 'local' });
      throw new Error('Your account has been banned by an administrator. Contact sesuba21@gmail.com for assistance.');
    }
    if (prof.status === 'suspended') {
      await client.auth.signOut({ scope: 'local' });
      throw new Error('Your account has been suspended by an administrator. Contact sesuba21@gmail.com for assistance.');
    }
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
  const { data: authData, error: authErr } = await supabase.auth.getUser();
  const authUser = authData.user;
  if (authErr || !authUser || authUser.id !== userId || !authUser.email_confirmed_at) return null;

  const meta = (authUser.user_metadata ?? {}) as Record<string, string | undefined>;
  const email = authUser.email ?? '';
  const metaUsername = (meta.username ?? '').trim();
  const username = validateUsername(metaUsername).valid
    ? metaUsername
    : await buildFallbackUsername(email, userId);

  const phoneCheck = validateEthiopianPhone(meta.phone ?? '');

  const row = {
    id: userId,
    full_name: meta.full_name?.trim() || email.split('@')[0] || 'Student',
    username,
    department: meta.department?.trim() || '',
    year_of_study: meta.year_of_study?.trim() || '1st Year',
    email,
    phone: phoneCheck.valid ? phoneCheck.normalized : '',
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

export async function fetchProfileById(
  userId: string,
  allowCreateFallback = false
): Promise<UserProfile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (!error && data) {
    return data as UserProfile;
  }
  if (!allowCreateFallback) {
    return null;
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
  const nextUpdates = { ...updates };

  if (nextUpdates.phone !== undefined) {
    const phoneCheck = validateEthiopianPhone(nextUpdates.phone);
    if (!phoneCheck.valid) {
      throw new Error(
        'Invalid phone number. Please enter a valid 10-digit Ethiopian number (09..., 07..., +2519..., or +2517...) and try another one.'
      );
    }
    const phoneAvailable = await checkPhoneAvailable(phoneCheck.normalized, userId);
    if (!phoneAvailable) {
      throw new Error('This phone number is already registered. Please try another one.');
    }
    nextUpdates.phone = phoneCheck.normalized;
  }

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
    .update(nextUpdates)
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
