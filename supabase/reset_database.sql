-- ==============================================================================
-- UNI MARKETPLACE — STEP 1: CLEANLY REMOVE OLD DATABASE OBJECTS & TEST USERS
-- Run this FIRST in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- After this succeeds, run supabase/schema.sql in a New Query!
-- ==============================================================================

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

DROP TABLE IF EXISTS public.admin_logs CASCADE;
DROP TABLE IF EXISTS public.site_settings CASCADE;
DROP TABLE IF EXISTS public.announcements CASCADE;
DROP TABLE IF EXISTS public.reports CASCADE;
DROP TABLE IF EXISTS public.notifications CASCADE;
DROP TABLE IF EXISTS public.messages CASCADE;
DROP TABLE IF EXISTS public.conversations CASCADE;
DROP TABLE IF EXISTS public.purchase_requests CASCADE;
DROP TABLE IF EXISTS public.favorites CASCADE;
DROP TABLE IF EXISTS public.products CASCADE;
DROP TABLE IF EXISTS public.categories CASCADE;
DROP TABLE IF EXISTS public.profiles CASCADE;

DROP FUNCTION IF EXISTS public.admin_delete_user(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.admin_update_user(uuid, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.notify_on_message() CASCADE;
DROP FUNCTION IF EXISTS public.notify_on_purchase_request() CASCADE;
DROP FUNCTION IF EXISTS public.get_or_create_marketplace_conversation(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.increment_product_views(uuid) CASCADE;
DROP FUNCTION IF EXISTS public.check_phone_available(text, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.is_valid_ethiopian_phone(text) CASCADE;
DROP FUNCTION IF EXISTS public.normalize_ethiopian_phone(text) CASCADE;
DROP FUNCTION IF EXISTS public.guard_profile_phone() CASCADE;
DROP FUNCTION IF EXISTS public.check_username_available(text, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.guard_profile_privilege_fields() CASCADE;
DROP FUNCTION IF EXISTS public.is_active_user() CASCADE;
DROP FUNCTION IF EXISTS public.is_staff() CASCADE;
DROP FUNCTION IF EXISTS public.is_admin() CASCADE;
DROP FUNCTION IF EXISTS public.set_updated_at() CASCADE;

DROP POLICY IF EXISTS "Public read marketplace images" ON storage.objects;
DROP POLICY IF EXISTS "Users upload own marketplace images" ON storage.objects;
DROP POLICY IF EXISTS "Users update own marketplace images" ON storage.objects;
DROP POLICY IF EXISTS "Users delete own marketplace images" ON storage.objects;

DELETE FROM auth.users;
