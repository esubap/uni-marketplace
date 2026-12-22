-- ==============================================================================
-- UNI MARKETPLACE — COMPLETE SUPABASE POSTGRESQL + RLS + STORAGE SCHEMA
-- Paste into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Helper: Updated Timestamp Trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Profiles Table (Linked 1:1 with Supabase Auth users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
  username text NOT NULL CONSTRAINT chk_profiles_username_format CHECK (
    char_length(username) BETWEEN 3 AND 30
    AND username !~ '\s'
    AND username !~ '-'
    AND username ~ '^[A-Za-z0-9_.@!#$%&*+~^]+$'
  ),
  department text NOT NULL DEFAULT '',
  year_of_study text NOT NULL DEFAULT '1st Year',
  email text NOT NULL UNIQUE,
  phone text NOT NULL DEFAULT '',
  avatar_url text,
  bio text,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'moderator', 'admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'banned')),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'am', 'om')),
  preferred_theme text NOT NULL DEFAULT 'dark' CHECK (preferred_theme IN ('light', 'dark')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles(lower(username));
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON public.profiles(status);

-- Public RPC to check whether a username is untaken before registration / profile save.
-- Ignores abandoned unconfirmed signups (email_confirmed_at IS NULL) so failed registrations never lock a username.
CREATE OR REPLACE FUNCTION public.check_username_available(
  p_username text,
  p_exclude_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_clean text := trim(coalesce(p_username, ''));
BEGIN
  IF char_length(v_clean) < 3 OR char_length(v_clean) > 30 THEN
    RETURN false;
  END IF;
  IF v_clean ~ '\s' OR v_clean ~ '-' OR v_clean !~ '^[A-Za-z0-9_.@!#$%&*+~^]+$' THEN
    RETURN false;
  END IF;

  RETURN NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE lower(p.username) = lower(v_clean)
      AND u.email_confirmed_at IS NOT NULL
      AND (p_exclude_user_id IS NULL OR p.id <> p_exclude_user_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_username_available(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_username_available(text, uuid) TO anon, authenticated;

-- Ethiopian Mobile Number Normalization, Validation & Uniqueness (09/07 10-digit or +2519/+2517)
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

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Role Helpers (Security Definer so RLS never recurses)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
      AND lower(email) = 'sesuba21@gmail.com'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'moderator') AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND status = 'active'
  );
$$;

-- Prevent self-escalation of role or account status from client inserts/updates
CREATE OR REPLACE FUNCTION public.guard_profile_privilege_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('app.admin_override', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF lower(coalesce(NEW.email, '')) = 'sesuba21@gmail.com' THEN
      NEW.role := 'admin';
      NEW.status := 'active';
    ELSIF NOT public.is_admin() THEN
      NEW.role := 'student';
      NEW.status := 'active';
    END IF;
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    NEW.role := CASE WHEN lower(coalesce(NEW.email, '')) = 'sesuba21@gmail.com' THEN 'admin' ELSE OLD.role END;
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_privileges ON public.profiles;
CREATE TRIGGER trg_guard_profile_privileges
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_privilege_fields();

-- Auto-create / sync profile row ONLY after 6-digit OTP email verification completes,
-- and notify active Admins when a new verified student joins.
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

  -- If another confirmed user already claimed this username while this signup was pending OTP, disambiguate cleanly.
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
    public.normalize_ethiopian_phone(v_meta ->> 'phone'),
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

-- 4. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
  id serial PRIMARY KEY,
  name_en text NOT NULL,
  name_am text NOT NULL,
  name_om text NOT NULL,
  slug text NOT NULL UNIQUE,
  icon text NOT NULL DEFAULT 'tag',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.categories (name_en, name_am, name_om, slug, icon) VALUES
  ('Academic Textbooks & Handouts', U&'\12E8\1275\121D\1205\122D\1275 \1218\133B\1215\134D\1275 \12A5\1293 \121B\1235\1273\12C8\123B\12CE\127D', 'Kitaabota Barnootaa fi Qophii', 'textbooks', 'book'),
  ('Electronics & Laptops', U&'\12A4\120C\12AD\1275\122E\1292\12AD\1235 \12A5\1293 \120B\1355\1276\1356\127D', 'Meeshaalee Elektirooniksii', 'electronics', 'laptop'),
  ('Dorm & Living Essentials', U&'\12E8\1218\129D\1273 \12AD\134D\120D \12A5\1243\12CE\127D', 'Meeshaalee Kutaa Ciisichaa', 'dorm-gear', 'home'),
  ('Stationery & Study Tools', U&'\12E8\133D\1215\1348\1275 \1218\1233\122A\12EB\12CE\127D', 'Meeshaalee Barreessaa', 'stationery', 'pen'),
  ('Campus Fashion & Sportswear', U&'\12E8\130D\1262 \12A0\120D\1263\1233\1275 \12A5\1293 \132B\121B\12CE\127D', 'Uffata fi Kophee Kaampaasii', 'fashion', 'shirt'),
  ('Other', U&'\120C\120E\127D', 'Kan Biraa', 'other', 'tag')
ON CONFLICT (slug) DO UPDATE SET
  name_en = EXCLUDED.name_en,
  name_am = EXCLUDED.name_am,
  name_om = EXCLUDED.name_om,
  icon = EXCLUDED.icon;

-- Upgrade legacy lab-gear row in existing databases to Other
UPDATE public.categories
SET
  name_en = 'Other',
  name_am = U&'\120C\120E\127D',
  name_om = 'Kan Biraa',
  slug = 'other',
  icon = 'tag'
WHERE slug = 'lab-gear'
  AND NOT EXISTS (SELECT 1 FROM public.categories WHERE slug = 'other');

-- 5. Products Table
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id integer NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 180),
  description text NOT NULL,
  price numeric(12, 2) NOT NULL CHECK (price >= 0),
  condition text NOT NULL CHECK (condition IN ('Brand New', 'Like New', 'Good', 'Used', 'Needs Repair')),
  location text NOT NULL DEFAULT '',
  image_urls text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'rejected', 'sold', 'hidden')),
  views_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_user ON public.products(user_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status, created_at DESC);

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.increment_product_views(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products
  SET views_count = views_count + 1
  WHERE id = p_product_id;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_product_views(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_product_views(uuid) TO anon, authenticated;

-- 6. Favorites Table
CREATE TABLE IF NOT EXISTS public.favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

-- 7. Purchase Requests Table
CREATE TABLE IF NOT EXISTS public.purchase_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  offered_price numeric(12, 2) NOT NULL DEFAULT 0,
  message text,
  meeting_location text,
  preferred_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pr_buyer ON public.purchase_requests(buyer_id);
CREATE INDEX IF NOT EXISTS idx_pr_seller ON public.purchase_requests(seller_id);

DROP TRIGGER IF EXISTS trg_pr_updated_at ON public.purchase_requests;
CREATE TRIGGER trg_pr_updated_at
  BEFORE UPDATE ON public.purchase_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Conversations & Real-time Messages
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  buyer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, buyer_id, seller_id)
);

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  deleted_for uuid[] NOT NULL DEFAULT '{}',
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS deleted_for uuid[] NOT NULL DEFAULT '{}';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS edited_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_messages_conv ON public.messages(conversation_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.blocked_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocked_users_pair ON public.blocked_users(blocker_id, blocked_id);

CREATE OR REPLACE FUNCTION public.is_blocked_between(p_user_a uuid, p_user_b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.blocked_users b
    WHERE (b.blocker_id = p_user_a AND b.blocked_id = p_user_b)
       OR (b.blocker_id = p_user_b AND b.blocked_id = p_user_a)
  );
$$;

CREATE OR REPLACE FUNCTION public.get_or_create_marketplace_conversation(
  p_product_id uuid,
  p_seller_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF auth.uid() = p_seller_id THEN
    RAISE EXCEPTION 'Cannot start a chat with yourself.';
  END IF;

  SELECT id INTO v_conv_id
  FROM public.conversations
  WHERE (buyer_id = auth.uid() AND seller_id = p_seller_id)
     OR (buyer_id = p_seller_id AND seller_id = auth.uid())
  ORDER BY updated_at DESC, created_at ASC
  LIMIT 1;

  IF v_conv_id IS NOT NULL THEN
    IF p_product_id IS NOT NULL THEN
      UPDATE public.conversations
      SET product_id = p_product_id, updated_at = now()
      WHERE id = v_conv_id;
    END IF;
    RETURN v_conv_id;
  END IF;

  INSERT INTO public.conversations (product_id, buyer_id, seller_id)
  VALUES (p_product_id, auth.uid(), p_seller_id)
  RETURNING id INTO v_conv_id;

  RETURN v_conv_id;
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_create_marketplace_conversation(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_or_create_marketplace_conversation(uuid, uuid) TO authenticated;

-- 9. Notifications Table + Automatic Triggers
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  type text NOT NULL DEFAULT 'general',
  link text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

CREATE OR REPLACE FUNCTION public.notify_on_purchase_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer_name text;
  v_seller_name text;
  v_prod_title text;
  v_prod_price numeric;
  v_price_text text;
  v_conv_id uuid;
BEGIN
  SELECT full_name INTO v_buyer_name FROM public.profiles WHERE id = NEW.buyer_id;
  SELECT full_name INTO v_seller_name FROM public.profiles WHERE id = NEW.seller_id;
  SELECT title, price INTO v_prod_title, v_prod_price FROM public.products WHERE id = NEW.product_id;

  IF TG_OP = 'INSERT' THEN
    v_price_text := trim(to_char(coalesce(NEW.offered_price, v_prod_price, 0), 'FM999,999,999'));
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      NEW.seller_id,
      'New Purchase Request from ' || coalesce(v_buyer_name, 'Student'),
      'Hi! I am interested in your "' || coalesce(v_prod_title, 'item') || '" (' || v_price_text || ' ETB) and would like to buy it if it is still available.',
      'purchase_request',
      '/requests'
    );
  ELSIF TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM NEW.status THEN
    IF NEW.status = 'accepted' THEN
      SELECT id INTO v_conv_id
      FROM public.conversations
      WHERE (buyer_id = NEW.buyer_id AND seller_id = NEW.seller_id)
         OR (buyer_id = NEW.seller_id AND seller_id = NEW.buyer_id)
      ORDER BY updated_at DESC
      LIMIT 1;

      INSERT INTO public.notifications (user_id, title, body, type, link)
      VALUES (
        NEW.buyer_id,
        'Purchase Request Accepted',
        'Your purchase request for "' || coalesce(v_prod_title, 'item') || '" was accepted by ' || coalesce(v_seller_name, 'the seller') || '. You can now chat with the seller.',
        'purchase_request',
        CASE
          WHEN v_conv_id IS NOT NULL THEN '/messages?conv=' || v_conv_id
          ELSE '/messages?user=' || NEW.seller_id
        END
      );
    ELSIF NEW.status = 'declined' THEN
      INSERT INTO public.notifications (user_id, title, body, type, link)
      VALUES (
        NEW.buyer_id,
        'Purchase Request Declined',
        'Your purchase request for "' || coalesce(v_prod_title, 'item') || '" was declined by ' || coalesce(v_seller_name, 'the seller') || '.',
        'purchase_request',
        '/requests'
      );
    ELSIF NEW.status = 'completed' THEN
      INSERT INTO public.notifications (user_id, title, body, type, link)
      VALUES (
        NEW.buyer_id,
        'Purchase Completed',
        'Your purchase of "' || coalesce(v_prod_title, 'item') || '" with ' || coalesce(v_seller_name, 'the seller') || ' has been marked as completed.',
        'purchase_request',
        '/requests'
      );
    ELSIF NEW.status = 'cancelled' THEN
      INSERT INTO public.notifications (user_id, title, body, type, link)
      VALUES (
        NEW.seller_id,
        'Purchase Request Cancelled',
        coalesce(v_buyer_name, 'The buyer') || ' cancelled their purchase request for "' || coalesce(v_prod_title, 'item') || '".',
        'purchase_request',
        '/requests'
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_pr ON public.purchase_requests;
CREATE TRIGGER trg_notify_pr
  AFTER INSERT OR UPDATE ON public.purchase_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_purchase_request();

CREATE OR REPLACE FUNCTION public.notify_on_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conv public.conversations%ROWTYPE;
  v_recipient uuid;
  v_sender_name text;
BEGIN
  SELECT * INTO v_conv FROM public.conversations WHERE id = NEW.conversation_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  v_recipient := CASE WHEN NEW.sender_id = v_conv.buyer_id THEN v_conv.seller_id ELSE v_conv.buyer_id END;

  -- Skip duplicate notification when an auto-inquiry message accompanies a just-submitted purchase request
  IF (
       NEW.content LIKE 'Hi! I am interested in your %'
       OR NEW.content LIKE 'ሰላም! %'
       OR NEW.content LIKE 'Akkam! %'
     )
     AND EXISTS (
       SELECT 1 FROM public.purchase_requests pr
       WHERE pr.buyer_id = NEW.sender_id
         AND pr.seller_id = v_recipient
         AND pr.created_at >= now() - interval '20 seconds'
     ) THEN
    RETURN NEW;
  END IF;

  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;

  INSERT INTO public.notifications (user_id, title, body, type, link)
  VALUES (
    v_recipient,
    'New message from ' || coalesce(v_sender_name, 'Student'),
    CASE
      WHEN NEW.content LIKE '[img]%' THEN 'Sent a photo'
      WHEN NEW.content LIKE '[voice]%' THEN 'Sent a voice message'
      WHEN NEW.content LIKE '[video]%' THEN 'Sent a video message'
      WHEN NEW.content LIKE '[file]%' THEN 'Sent a document'
      ELSE left(NEW.content, 200)
    END,
    'message',
    '/messages?conv=' || NEW.conversation_id
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_message ON public.messages;
CREATE TRIGGER trg_notify_message
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message();

-- 10. Reports, Announcements, Site Settings & Admin Logs
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reported_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  reason text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
  admin_notes text,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.site_settings (key, value) VALUES
  ('site_name', 'Uni Marketplace'),
  ('maintenance_mode', 'false'),
  ('contact_email', 'sesuba21@gmail.com'),
  ('contact_phone', '+251903974728'),
  ('telegram_url', 'https://t.me/esubap'),
  ('whatsapp_url', 'https://wa.me/251903974728'),
  ('instagram_url', 'https://instagram.com/esubap'),
  ('linkedin_url', 'https://linkedin.com/in/esubap'),
  ('facebook_url', 'https://facebook.com/esubap')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  description text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Admin Control RPCs (Super Admin > Admin > Moderator > Student)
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

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_target_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
  v_role text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required.';
  END IF;
  IF p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own administrator account.';
  END IF;

  SELECT email, role INTO v_email, v_role FROM public.profiles WHERE id = p_target_id;

  IF lower(coalesce(v_email, '')) = 'sesuba21@gmail.com' THEN
    RAISE EXCEPTION 'The Super Admin account is permanently protected and cannot be deleted.';
  END IF;

  IF NOT public.is_super_admin() AND v_role = 'admin' THEN
    RAISE EXCEPTION 'Only the Super Admin can delete another Admin account.';
  END IF;

  INSERT INTO public.admin_logs (actor_id, action, target_user_id, description)
  VALUES (
    auth.uid(),
    'ADMIN_DELETE_USER',
    NULL,
    'Permanently removed user ' || coalesce(v_email, p_target_id::text)
  );

  DELETE FROM auth.users WHERE id = p_target_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

-- 11. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "Public view active profiles" ON public.profiles;
CREATE POLICY "Public view active profiles"
  ON public.profiles FOR SELECT
  USING (status = 'active' OR auth.uid() = id OR public.is_staff());

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    auth.uid() = id
    OR (
      public.is_admin()
      AND lower(email) <> 'sesuba21@gmail.com'
      AND (public.is_super_admin() OR role <> 'admin')
    )
  )
  WITH CHECK (
    auth.uid() = id
    OR (
      public.is_admin()
      AND lower(email) <> 'sesuba21@gmail.com'
      AND (public.is_super_admin() OR role <> 'admin')
    )
  );

-- Categories policies
DROP POLICY IF EXISTS "Public view categories" ON public.categories;
CREATE POLICY "Public view categories"
  ON public.categories FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin manage categories" ON public.categories;
CREATE POLICY "Admin manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Products policies
DROP POLICY IF EXISTS "Public view active products" ON public.products;
CREATE POLICY "Public view active products"
  ON public.products FOR SELECT
  USING (status IN ('active', 'sold') OR auth.uid() = user_id OR public.is_staff());

DROP POLICY IF EXISTS "Users create own products" ON public.products;
CREATE POLICY "Users create own products"
  ON public.products FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND (public.is_active_user() OR public.is_staff()));

DROP POLICY IF EXISTS "Owners or staff update products" ON public.products;
CREATE POLICY "Owners or staff update products"
  ON public.products FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_staff())
  WITH CHECK (auth.uid() = user_id OR public.is_staff());

DROP POLICY IF EXISTS "Owners or staff delete products" ON public.products;
CREATE POLICY "Owners or staff delete products"
  ON public.products FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_staff());

-- Favorites policies
DROP POLICY IF EXISTS "Users manage own favorites" ON public.favorites;
CREATE POLICY "Users manage own favorites"
  ON public.favorites FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Purchase Requests policies
DROP POLICY IF EXISTS "Participants view own purchase requests" ON public.purchase_requests;
CREATE POLICY "Participants view own purchase requests"
  ON public.purchase_requests FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id) OR public.is_staff());

DROP POLICY IF EXISTS "Buyers create purchase requests" ON public.purchase_requests;
CREATE POLICY "Buyers create purchase requests"
  ON public.purchase_requests FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = buyer_id AND buyer_id <> seller_id);

DROP POLICY IF EXISTS "Participants update purchase requests" ON public.purchase_requests;
CREATE POLICY "Participants update purchase requests"
  ON public.purchase_requests FOR UPDATE TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id) OR public.is_staff())
  WITH CHECK (auth.uid() IN (buyer_id, seller_id) OR public.is_staff());

-- Conversations & Messages policies
DROP POLICY IF EXISTS "Participants view own conversations" ON public.conversations;
CREATE POLICY "Participants view own conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (auth.uid() IN (buyer_id, seller_id));

DROP POLICY IF EXISTS "Participants view messages" ON public.messages;
CREATE POLICY "Participants view messages"
  ON public.messages FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );

DROP POLICY IF EXISTS "Participants send messages" ON public.messages;
CREATE POLICY "Participants send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND auth.uid() IN (c.buyer_id, c.seller_id)
        AND NOT public.is_blocked_between(c.buyer_id, c.seller_id)
    )
  );

DROP POLICY IF EXISTS "Users view own blocks" ON public.blocked_users;
CREATE POLICY "Users view own blocks"
  ON public.blocked_users FOR SELECT TO authenticated
  USING (auth.uid() IN (blocker_id, blocked_id));

DROP POLICY IF EXISTS "Users create own blocks" ON public.blocked_users;
CREATE POLICY "Users create own blocks"
  ON public.blocked_users FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = blocker_id AND blocker_id <> blocked_id);

DROP POLICY IF EXISTS "Users remove own blocks" ON public.blocked_users;
CREATE POLICY "Users remove own blocks"
  ON public.blocked_users FOR DELETE TO authenticated
  USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "Participants mark messages read" ON public.messages;
CREATE POLICY "Participants mark messages read"
  ON public.messages FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );

DROP POLICY IF EXISTS "Participants delete messages" ON public.messages;
CREATE POLICY "Participants delete messages"
  ON public.messages FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );

CREATE OR REPLACE FUNCTION public.delete_message_for_me(p_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  UPDATE public.messages m
  SET deleted_for = array_append(coalesce(m.deleted_for, '{}'), auth.uid())
  FROM public.conversations c
  WHERE m.id = p_message_id
    AND c.id = m.conversation_id
    AND auth.uid() IN (c.buyer_id, c.seller_id)
    AND NOT (auth.uid() = ANY (coalesce(m.deleted_for, '{}')));
END;
$$;

REVOKE ALL ON FUNCTION public.delete_message_for_me(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_message_for_me(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_message_for_everyone(p_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  DELETE FROM public.messages m
  USING public.conversations c
  WHERE m.id = p_message_id
    AND c.id = m.conversation_id
    AND auth.uid() IN (c.buyer_id, c.seller_id);
END;
$$;

REVOKE ALL ON FUNCTION public.delete_message_for_everyone(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_message_for_everyone(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.edit_message(p_message_id uuid, p_content text)
RETURNS public.messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated public.messages;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF length(trim(coalesce(p_content, ''))) = 0 THEN
    RAISE EXCEPTION 'Message cannot be empty.';
  END IF;

  UPDATE public.messages m
  SET content = trim(p_content), edited_at = now()
  WHERE m.id = p_message_id
    AND m.sender_id = auth.uid()
  RETURNING m.* INTO v_updated;

  IF v_updated.id IS NULL THEN
    RAISE EXCEPTION 'Only the sender can edit this message.';
  END IF;

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.edit_message(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.edit_message(uuid, text) TO authenticated;

-- Notifications policies
DROP POLICY IF EXISTS "Users manage own notifications" ON public.notifications;
CREATE POLICY "Users manage own notifications"
  ON public.notifications FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Reports policies
DROP POLICY IF EXISTS "Users submit own reports" ON public.reports;
CREATE POLICY "Users submit own reports"
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Reporters or staff view reports" ON public.reports;
CREATE POLICY "Reporters or staff view reports"
  ON public.reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.is_staff());

DROP POLICY IF EXISTS "Staff update reports" ON public.reports;
CREATE POLICY "Staff update reports"
  ON public.reports FOR UPDATE TO authenticated
  USING (public.is_staff());

-- Announcements, Settings, Logs policies
DROP POLICY IF EXISTS "Public view active announcements" ON public.announcements;
CREATE POLICY "Public view active announcements"
  ON public.announcements FOR SELECT
  USING (is_active = true OR public.is_staff());

DROP POLICY IF EXISTS "Staff manage announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admin manage announcements" ON public.announcements;
CREATE POLICY "Admin manage announcements"
  ON public.announcements FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public view settings" ON public.site_settings;
CREATE POLICY "Public view settings"
  ON public.site_settings FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admin update settings" ON public.site_settings;
CREATE POLICY "Admin update settings"
  ON public.site_settings FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Staff view admin logs" ON public.admin_logs;
CREATE POLICY "Staff view admin logs"
  ON public.admin_logs FOR SELECT TO authenticated
  USING (public.is_staff());

DROP POLICY IF EXISTS "Staff insert admin logs" ON public.admin_logs;
CREATE POLICY "Staff insert admin logs"
  ON public.admin_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_staff());

-- 12. Storage Buckets (avatars, product-images & chat-media)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('product-images', 'product-images', true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('chat-media', 'chat-media', true, 15728640, NULL)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public read marketplace images" ON storage.objects;
CREATE POLICY "Public read marketplace images"
  ON storage.objects FOR SELECT
  USING (bucket_id IN ('avatars', 'product-images', 'chat-media'));

DROP POLICY IF EXISTS "Users upload own marketplace images" ON storage.objects;
CREATE POLICY "Users upload own marketplace images"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('avatars', 'product-images', 'chat-media')
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users update own marketplace images" ON storage.objects;
CREATE POLICY "Users update own marketplace images"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('avatars', 'product-images', 'chat-media')
    AND auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id IN ('avatars', 'product-images', 'chat-media')
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users delete own marketplace images" ON storage.objects;
CREATE POLICY "Users delete own marketplace images"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id IN ('avatars', 'product-images', 'chat-media')
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_staff())
  );

-- 13. CRITICAL GRANTS (Required whenever public tables are recreated in Supabase)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

-- 14. Enable Realtime
ALTER TABLE public.profiles REPLICA IDENTITY FULL;
ALTER TABLE public.messages REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;
ALTER TABLE public.purchase_requests REPLICA IDENTITY FULL;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.purchase_requests; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 15. Backfill any existing verified auth.users missing from public.profiles (and ensure admin role for sesuba21@gmail.com)
INSERT INTO public.profiles (
  id, full_name, username, department, year_of_study,
  email, phone, role, status, preferred_language, preferred_theme
)
SELECT
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(u.email, 'User'), '@', 1)),
  CASE
    WHEN char_length(trim(coalesce(u.raw_user_meta_data ->> 'username', ''))) BETWEEN 3 AND 30
      AND trim(coalesce(u.raw_user_meta_data ->> 'username', '')) !~ '\s'
      AND trim(coalesce(u.raw_user_meta_data ->> 'username', '')) !~ '-'
      AND trim(coalesce(u.raw_user_meta_data ->> 'username', '')) ~ '^[A-Za-z0-9_.@!#$%&*+~^]+$'
    THEN trim(u.raw_user_meta_data ->> 'username')
    ELSE left(coalesce(nullif(regexp_replace(split_part(coalesce(u.email, 'user'), '@', 1), '[^A-Za-z0-9_.]', '', 'g'), ''), 'student'), 20) || '_' || substr(replace(u.id::text, '-', ''), 1, 4)
  END,
  coalesce(trim(u.raw_user_meta_data ->> 'department'), ''),
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'year_of_study'), ''), '1st Year'),
  coalesce(u.email, ''),
  public.normalize_ethiopian_phone(u.raw_user_meta_data ->> 'phone'),
  CASE WHEN lower(coalesce(u.email, '')) = 'sesuba21@gmail.com' THEN 'admin' ELSE 'student' END,
  'active',
  'en',
  'dark'
FROM auth.users u
WHERE u.email_confirmed_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = u.id)
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles SET role = 'admin', status = 'active' WHERE lower(email) = 'sesuba21@gmail.com';
