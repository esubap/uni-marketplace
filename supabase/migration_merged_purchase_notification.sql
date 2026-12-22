-- Merge purchase request notification + accompanying inquiry message into ONE unread notification

CREATE OR REPLACE FUNCTION public.notify_on_purchase_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_buyer_name text;
  v_prod_title text;
  v_prod_price numeric;
  v_price_text text;
BEGIN
  SELECT full_name INTO v_buyer_name FROM public.profiles WHERE id = NEW.buyer_id;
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
    INSERT INTO public.notifications (user_id, title, body, type, link)
    VALUES (
      NEW.buyer_id,
      'Purchase Request ' || initcap(NEW.status),
      'Your request for "' || coalesce(v_prod_title, 'item') || '" is now ' || NEW.status || '.',
      'purchase_request',
      '/requests'
    );
  END IF;
  RETURN NEW;
END;
$$;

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
  IF v_conv.product_id IS NOT NULL
     AND NEW.sender_id = v_conv.buyer_id
     AND (
       NEW.content LIKE 'Hi! I am interested in your %'
       OR NEW.content LIKE 'ሰላም! %'
       OR NEW.content LIKE 'Akkam! %'
     )
     AND EXISTS (
       SELECT 1 FROM public.purchase_requests pr
       WHERE pr.product_id = v_conv.product_id
         AND pr.buyer_id = NEW.sender_id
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
