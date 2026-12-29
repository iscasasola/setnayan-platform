-- A MOVED DATE IS ALWAYS SAID IN THE CHAT
--
-- "Event date changed · Apr 29, 2027 → May 15, 2027" holds the digits 9 2027 15 202…, which the chat's phone rule reads
-- as a Philippine mobile number (9 and nine more digits). The guard refused the app's own line, chat_record_post_line
-- swallowed the refusal, and the supplier was never told: every move FROM the 9th, the 19th or the 29th. Payment dates
-- at the end of the line, and a schedule line that crosses a day, could trip it the same way.
--
-- The fix is only for lines nobody wrote. Their days ("Apr 29, 2027" · "Apr 29, 10:00 AM") are taken out before the
-- same rules read the rest, so a number beside a date is still caught. What a person types is screened as before.
-- Both functions below are their latest versions word for word, except the lines marked CHANGED.
-- SAFE TO RE-RUN: CREATE OR REPLACE only. No table, no row, no policy is touched.

CREATE OR REPLACE FUNCTION public.chat_app_line_categories(p_body text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  -- 21 spaces: longer than the phone rule's 20-character gap, so the digits on the two sides of a day never join.
  SELECT public.chat_contact_categories(
    regexp_replace(p_body,
      '\y(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [0-9]{1,2}(?:, 20[0-9]{2}|, [0-9]{1,2}:[0-9]{2} [AP]M)?(?![0-9])',
      repeat(' ', 21), 'g'),
    'chat');
$$;
REVOKE ALL ON FUNCTION public.chat_app_line_categories(text) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.chat_app_line_categories(text) IS
  'The chat''s contact rules for a line the app wrote itself: its days are set aside first, because two dates read as a mobile number. Never used for a person''s words. Not callable by app users.';

CREATE OR REPLACE FUNCTION public.tg_chat_messages_guard_end_user_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid;
  v_event   uuid;
  v_vendor  uuid;
  v_prefix  text;
  v_key     text;
  v_is_card boolean;
  v_cats    text[];
BEGIN
  -- End-user sessions only. The `role` setting is what PostgREST sets for each
  -- request; a DEFINER call leaves it alone, so it still names the caller.
  IF coalesce(current_setting('role', true), 'none') NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'chat_messages: no signed-in identity to attribute this message to'
      USING ERRCODE = '42501';
  END IF;

  -- D · the thread IS the conversation between this event and this supplier.
  SELECT t.event_id, t.vendor_profile_id
    INTO v_event, v_vendor
    FROM public.chat_threads t
   WHERE t.thread_id = NEW.thread_id;
  IF NOT FOUND
     OR v_event  IS DISTINCT FROM NEW.event_id
     OR v_vendor IS DISTINCT FROM NEW.vendor_profile_id THEN
    RAISE EXCEPTION 'chat_messages: that conversation is not between this event and this supplier'
      USING ERRCODE = '42501';
  END IF;

  -- B · the legacy public-URL column is retired for everyone but the server.
  IF NEW.attachment_url IS NOT NULL THEN
    RAISE EXCEPTION 'chat_messages: attachment_url is retired — files travel as attachment_r2_key'
      USING ERRCODE = '42501';
  END IF;

  -- D · a file is the SENDER'S OWN, in this thread's private folder. An exact
  -- prefix (an allow-list, never a trimmed deny-list), then the same
  -- structural rules as keyIsStructurallySafe() in lib/r2-client-ref.ts.
  IF NEW.attachment_r2_key IS NOT NULL THEN
    v_prefix := 'r2://setnayan-thread-files/chat/' || NEW.thread_id::text || '/' || v_uid::text || '/';
    v_key    := substr(NEW.attachment_r2_key, char_length('r2://setnayan-thread-files/') + 1);
    IF NOT starts_with(NEW.attachment_r2_key, v_prefix)
       OR char_length(NEW.attachment_r2_key) <= char_length(v_prefix)
       OR char_length(v_key) > 1024
       OR v_key ~ '[\\\x01-\x1f\x7f]'
       OR v_key ~ '(^|/)\.\.?(/|$)' THEN
      RAISE EXCEPTION 'chat_messages: an attachment must be your own file in this conversation''s folder'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- C · the message text, screened by the shipped rules.
  v_is_card := NEW.proposal_id IS NOT NULL
            OR NEW.appointment_id IS NOT NULL
            OR NEW.change_order_id IS NOT NULL
            OR NEW.amendment_id IS NOT NULL
            OR NEW.offered_service_id IS NOT NULL;
  -- ⟵ CHANGED: a line nobody wrote (sender_role 'system') may name days; a person's words are screened as before.
  v_cats := CASE WHEN NEW.sender_role = 'system' AND NEW.sender_user_id IS NULL AND NOT v_is_card
                 THEN public.chat_app_line_categories(NEW.body)
                 ELSE public.chat_contact_categories(NEW.body, CASE WHEN v_is_card THEN 'card' ELSE 'chat' END) END;
  IF cardinality(v_cats) > 0 THEN
    -- CONTACT_BLOCKED is the marker lib/chat-send.ts maps to the same words the
    -- app shows when it catches the text itself. The text is never echoed.
    RAISE EXCEPTION 'chat_messages: CONTACT_BLOCKED — phone numbers, emails and outside-app contacts are not allowed in a conversation'
      USING ERRCODE = '23514', DETAIL = array_to_string(v_cats, ',');
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.chat_record_post_line(
  p_event_id          UUID,
  p_vendor_profile_id UUID,
  p_body              TEXT,
  p_plain             TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_thread UUID;
  v_body   TEXT;
BEGIN
  IF p_event_id IS NULL OR p_vendor_profile_id IS NULL OR NULLIF(btrim(p_body), '') IS NULL THEN
    RETURN;
  END IF;
  SELECT t.thread_id INTO v_thread
    FROM public.chat_threads t
   WHERE t.event_id = p_event_id AND t.vendor_profile_id = p_vendor_profile_id;
  IF v_thread IS NULL THEN
    RETURN;
  END IF;

  v_body := left(btrim(p_body), 4000);
  -- ⟵ CHANGED: the app-line screen, the same one the guard uses for this line.
  IF p_plain IS NOT NULL
     AND cardinality(public.chat_app_line_categories(v_body)) > 0 THEN
    v_body := left(btrim(p_plain), 4000);
  END IF;

  BEGIN
    INSERT INTO public.chat_messages
      (thread_id, event_id, vendor_profile_id, sender_user_id, sender_role, body)
    VALUES
      (v_thread, p_event_id, p_vendor_profile_id, NULL, 'system', v_body);
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'chat_record_post_line: no line posted for event % shop % (%): %',
      p_event_id, p_vendor_profile_id, SQLSTATE, SQLERRM;
  END;
END;
$$;
REVOKE ALL ON FUNCTION public.chat_record_post_line(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
