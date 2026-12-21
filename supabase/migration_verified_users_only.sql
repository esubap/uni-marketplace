-- ==============================================================================
-- UNI MARKETPLACE — VERIFIED-ONLY PROFILES + NEW USER ADMIN NOTIFICATION
-- Safe incremental migration (keeps all verified users, products, and chats).
-- Run once in Supabase SQL Editor.
-- ==============================================================================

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
  v_profile_exists boolean := false;
BEGIN
  -- Do NOT create a profile or show in Admin Panel until the user verifies their 6-digit OTP.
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
    coalesce(trim(v_meta ->> 'phone'), ''),
    v_role,
    'active',
    CASE WHEN (v_meta ->> 'preferred_language') IN ('en', 'am', 'om') THEN (v_meta ->> 'preferred_language') ELSE 'en' END,
    CASE WHEN (v_meta ->> 'preferred_theme') = 'light' THEN 'light' ELSE 'dark' END
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = CASE WHEN public.profiles.full_name IS NULL OR trim(public.profiles.full_name) = '' THEN EXCLUDED.full_name ELSE public.profiles.full_name END;

  -- Notify active Admins when a brand-new verified account finishes OTP confirmation.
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

-- Remove any unconfirmed profiles whose users never verified their 6-digit OTP.
-- If they verify their OTP later, on_auth_user_updated automatically creates their profile and notifies Admin.
DELETE FROM public.profiles p
USING auth.users u
WHERE p.id = u.id
  AND u.email_confirmed_at IS NULL;
