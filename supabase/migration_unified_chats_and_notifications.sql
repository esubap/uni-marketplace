-- 1) Merge existing duplicate conversations between the same pair of users into ONE unified chat
DO $$
DECLARE
  v_pair record;
  v_keep_id uuid;
  v_dup record;
BEGIN
  FOR v_pair IN
    SELECT
      LEAST(buyer_id, seller_id) AS u1,
      GREATEST(buyer_id, seller_id) AS u2
    FROM public.conversations
    GROUP BY LEAST(buyer_id, seller_id), GREATEST(buyer_id, seller_id)
    HAVING COUNT(*) > 1
  LOOP
    SELECT c.id INTO v_keep_id
    FROM public.conversations c
    LEFT JOIN LATERAL (
      SELECT MAX(m.created_at) AS last_msg_at
      FROM public.messages m
      WHERE m.conversation_id = c.id
    ) lm ON true
    WHERE LEAST(c.buyer_id, c.seller_id) = v_pair.u1
      AND GREATEST(c.buyer_id, c.seller_id) = v_pair.u2
    ORDER BY coalesce(lm.last_msg_at, c.updated_at) DESC, c.created_at ASC
    LIMIT 1;

    FOR v_dup IN
      SELECT id
      FROM public.conversations
      WHERE LEAST(buyer_id, seller_id) = v_pair.u1
        AND GREATEST(buyer_id, seller_id) = v_pair.u2
        AND id <> v_keep_id
    LOOP
      UPDATE public.messages
      SET conversation_id = v_keep_id
      WHERE conversation_id = v_dup.id;

      UPDATE public.notifications
      SET link = '/messages?conv=' || v_keep_id
      WHERE link = '/messages?conv=' || v_dup.id;

      DELETE FROM public.conversations
      WHERE id = v_dup.id;
    END LOOP;
  END LOOP;
END $$;

-- 2) Always reuse one 1-to-1 conversation per pair of users (regardless of product or direction)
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

-- 3) Merged purchase request notifications (insert) + buyer accept/decline/complete notifications (update)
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

-- 4) Avoid duplicate notification on auto-inquiry messages accompanying purchase requests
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

-- 5) Ensure Realtime is active for notifications and purchase_requests
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.purchase_requests;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
