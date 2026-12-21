-- ==============================================================================
-- UNI MARKETPLACE — ETHIOPIAN PHONE VALIDATION & UNIQUENESS +
-- REAL-TIME ACCOUNT BAN / SUSPEND / DELETE ENFORCEMENT + VERIFIED-ONLY PROFILES
-- Safe incremental migration (keeps all existing verified users, products, chats).
-- Run once in Supabase Dashboard -> SQL Editor -> New Query -> Run.
-- ==============================================================================

-- 1. Ethiopian Phone Normalization, Format Validation & Duplicate Check
CREATE OR REPLACE FUNCTION public.normalize_ethiopian_phone(p_phone text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean text := regexp_replace(trim(coalesce(p_phone, '')), '[\s\-()]', '', 'g');
BEGIN
  IF v_clean LIKE '+251%' THEN
    RETURN '0' || substr(v_clean, 5);
  ELSIF v_clean LIKE '251%' AND char_length(v_clean) = 12 THEN
    RETURN '0' || substr(v_clean, 4);
  END IF;
  RETURN v_clean;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_valid_ethiopian_phone(p_phone text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_norm text := public.normalize_ethiopian_phone(p_phone);
  v_after_zero text;
  v_tail text;
BEGIN
  IF v_norm !~ '^0[79][0-9]{8}$' THEN
    RETURN false;
  END IF;
  v_after_zero := substr(v_norm, 2);
  v_tail := substr(v_norm, 3);
  IF v_after_zero ~ '^([0-9])\1{8}$' OR v_tail ~ '^([0-9])\1{7}$' THEN
    RETURN false;
  END IF;
  IF v_tail IN ('01234567', '12345678', '23456789', '87654321', '98765432', '01010101', '10101010') THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.check_phone_available(
  p_phone text,
  p_exclude_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_norm text := public.normalize_ethiopian_phone(p_phone);
BEGIN
  IF NOT public.is_valid_ethiopian_phone(v_norm) THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE public.normalize_ethiopian_phone(p.phone) = v_norm
      AND (p_exclude_user_id IS NULL OR p.id <> p_exclude_user_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_phone_available(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_phone_available(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_profile_phone()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_norm text := public.normalize_ethiopian_phone(NEW.phone);
BEGIN
  NEW.phone := v_norm;

  IF lower(coalesce(NEW.email, '')) = 'sesuba21@gmail.com' AND v_norm = '' THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_valid_ethiopian_phone(v_norm) THEN
    RAISE EXCEPTION 'Invalid phone number. Please enter a valid 10-digit Ethiopian number (09..., 07..., +2519..., or +2517...).';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE public.normalize_ethiopian_phone(p.phone) = v_norm
      AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'This phone number is already registered. Please try another one.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_validate_phone ON public.profiles;
CREATE TRIGGER trg_profiles_validate_phone
  BEFORE INSERT OR UPDATE OF phone ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_phone();

-- 2. Verified-Only Profile Creation + Admin Notification
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_meta jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
  v_role text := 'student';
  v_full_name text;
  v_username text;
  v_phone text;
  v_profile_exists boolean := false;
BEGIN
  IF NEW.email_confirmed_at IS NULL THEN
    RETURN NEW;
  END IF;

  IF lower(coalesce(NEW.email, '')) = 'sesuba21@gmail.com' THEN
    v_role := 'admin';
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = NEW.id) INTO v_profile_exists;

  v_full_name := coalesce(
    nullif(trim(v_meta ->> 'full_name'), ''),
    split_part(coalesce(NEW.email, 'Student'), '@', 1)
  );

  v_username := trim(coalesce(v_meta ->> 'username', ''));
  IF char_length(v_username) < 3
     OR char_length(v_username) > 30
     OR v_username ~ '\s'
     OR v_username ~ '-'
     OR v_username !~ '^[A-Za-z0-9_.@!#$%&*+~^]+$' THEN
    v_username := left(
      coalesce(nullif(regexp_replace(split_part(coalesce(NEW.email, 'user'), '@', 1), '[^A-Za-z0-9_.]', '', 'g'), ''), 'student'),
      20
    ) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 4);
  END IF;

  IF NOT v_profile_exists AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE lower(p.username) = lower(v_username)
      AND p.id <> NEW.id
  ) THEN
    v_username := left(v_username, 24) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 4);
  END IF;

  v_phone := public.normalize_ethiopian_phone(v_meta ->> 'phone');

  INSERT INTO public.profiles (
    id, full_name, username, department, year_of_study,
    email, phone, role, status, preferred_language, preferred_theme
  )
  VALUES (
    NEW.id,
    v_full_name,
    v_username,
    coalesce(trim(v_meta ->> 'department'), ''),
    coalesce(nullif(trim(v_meta ->> 'year_of_study'), ''), '1st Year'),
    coalesce(NEW.email, ''),
    v_phone,
    v_role,
    'active',
    CASE WHEN (v_meta ->> 'preferred_language') IN ('en', 'am', 'om') THEN (v_meta ->> 'preferred_language') ELSE 'en' END,
    CASE WHEN (v_meta ->> 'preferred_theme') = 'light' THEN 'light' ELSE 'dark' END
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = CASE WHEN public.profiles.full_name IS NULL OR trim(public.profiles.full_name) = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END;

  IF NOT v_profile_exists THEN
    INSERT INTO public.notifications (user_id, title, body, type, link)
    SELECT
      adm.id,
      'New Verified Student',
      v_full_name || ' (@' || v_username || ') verified their email and joined Uni Marketplace.',
      'user_registered',
      '/admin'
    FROM public.profiles adm
    WHERE adm.role = 'admin'
      AND adm.status = 'active'
      AND adm.id <> NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF raw_user_meta_data, email_confirmed_at ON auth.users
  FOR EACH ROW
  WHEN (
    (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
    OR (OLD.raw_user_meta_data IS DISTINCT FROM NEW.raw_user_meta_data)
  )
  EXECUTE FUNCTION public.handle_new_user();

-- 3. Notify user automatically when Admin bans, suspends, or reactivates their account
CREATE OR REPLACE FUNCTION public.admin_update_user(
  p_target_id uuid,
  p_role text,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_email text;
  v_target_role text;
  v_prev_status text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.';
  END IF;
  IF p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot modify your own admin role or status.';
  END IF;

  SELECT email, role, status INTO v_target_email, v_target_role, v_prev_status
  FROM public.profiles
  WHERE id = p_target_id;

  IF lower(coalesce(v_target_email, '')) = 'sesuba21@gmail.com' THEN
    RAISE EXCEPTION 'The Super Admin account is permanently protected.';
  END IF;

  IF NOT public.is_super_admin() THEN
    IF v_target_role = 'admin' THEN
      RAISE EXCEPTION 'Only the Super Admin can modify another Admin account.';
    END IF;
    IF p_role = 'admin' THEN
      RAISE EXCEPTION 'Only the Super Admin can assign the Admin role.';
    END IF;
  END IF;

  PERFORM set_config('app.admin_override', 'true', true);

  UPDATE public.profiles
  SET role = p_role, status = p_status
  WHERE id = p_target_id;

  IF v_prev_status IS DISTINCT FROM p_status THEN
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      p_target_id,
      CASE
        WHEN p_status = 'banned' THEN 'Account Banned'
        WHEN p_status = 'suspended' THEN 'Account Suspended'
        ELSE 'Account Reactivated'
      END,
      CASE
        WHEN p_status = 'banned' THEN 'Your account has been banned by an administrator. Contact sesuba21@gmail.com for assistance.'
        WHEN p_status = 'suspended' THEN 'Your account has been suspended by an administrator. Contact sesuba21@gmail.com for assistance.'
        ELSE 'Your account status has been restored to active by an administrator.'
      END,
      'account_status',
      '/auth?mode=login'
    );
  END IF;

  INSERT INTO public.admin_logs (actor_id, action, target_user_id, description)
  VALUES (auth.uid(), 'ADMIN_UPDATE_USER', p_target_id, 'Updated user role to ' || p_role || ' and status to ' || p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_user(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_user(uuid, text, text) TO authenticated;

-- 4. Enable Realtime on profiles for instant ban/suspend/delete logout
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 5. Clean up unconfirmed profiles
DELETE FROM public.profiles p
USING auth.users u
WHERE p.id = u.id
  AND u.email_confirmed_at IS NULL;
