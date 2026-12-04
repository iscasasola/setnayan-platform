-- guests_leave_an_event
-- Created via `pnpm migration:new`. ADDITIVE ONLY: one new table, one function body replaced (same signature).
--
-- 🚪 "LEAVE THIS EVENT" ON ME (owner, 3 Dec 2026 — DECISION_LOG "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT"
-- ON ME"; owner 4 Dec 2026, "Yes, add it", for the two drawn answers that had no schema):
--
--   1 · THE GUEST'S OWN LEAVE NOTE, AND WHAT THE LEAVE DID ("Your note for leaving", ≤ 200, kept for the guest
--       only — as in "Leave this chat?"). NOT a column on `event_members`: `member_reads_membership` lets the COUPLE read every member row of
--       their event, so a column there would be read by the very people it is kept from. Its own table, one row per
--       (event, account), with RLS ON and NO policy and NO grant: nothing reaches it through the public API (anon or
--       authenticated — the exposure surface does not widen). Only the server touches it (service role), and every
--       read and write there is pinned to the session's own account: the leave action writes it, their Home reads it.
--       The same row lists the group chats the leave took them out of (`left_thread_ids`), so a fresh reply through
--       the invitation link puts them back in exactly those.
--
--   2 · A GUEST WHO LEFT THE EVENT LEAVES ITS ROLE AND MADE GROUP CHATS. `chat_group_leave` admitted hosts only
--       (`cannot_leave` for everyone else), so a guest with a role stayed in their role group after leaving the
--       event. It gains ONE arm: a 'guest' whose own guest membership of THIS event is hidden (`event_members.hidden_at`
--       — set by that leave) may leave. A guest still in the event still cannot leave a group (11 Nov ruling), and a
--       supplier never leaves. Everything else in the body is byte-for-byte 20271340374819's.

-- ── 1 · event_leave_notes ──────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.event_leave_notes (
  event_id   UUID NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note       TEXT CHECK (note IS NULL OR char_length(note) BETWEEN 1 AND 200),
  left_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- The role and made group chats THIS leave took them out of. "Your invitation link brings you back" undoes exactly
  -- these (and empties the list) — never a group they left some other way.
  left_thread_ids UUID[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (event_id, user_id)
);
ALTER TABLE public.event_leave_notes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS event_leave_notes_user_id_idx ON public.event_leave_notes(user_id);

COMMENT ON TABLE public.event_leave_notes IS
  'A guest''s own leave of an event ("Leave this event", owner 3 Dec 2026): their optional note, and the group chats the leave took them out of. Server-only (no API grant); read and written pinned to that account.';

-- No policy, no grant: RLS denies every API role; the server (service role) reads and writes, pinned to the session.
REVOKE ALL ON public.event_leave_notes FROM PUBLIC, anon, authenticated;

-- ── 2 · chat_group_leave: a guest who left the event may leave its groups ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.chat_group_leave(p_thread_id UUID, p_note TEXT DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   UUID := auth.uid();
  v_event UUID;
  v_kind  TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  SELECT t.event_id INTO v_event FROM public.chat_threads t
   WHERE t.thread_id = p_thread_id AND t.kind = 'group';
  IF v_event IS NULL THEN
    RETURN 'not_found';
  END IF;
  IF NOT public.chat_group_is_member(p_thread_id, v_uid) THEN
    RETURN 'not_a_member';
  END IF;
  v_kind := public.chat_group_person_kind(v_event, v_uid);
  IF v_kind IS DISTINCT FROM 'host'
     AND NOT (
       v_kind = 'guest'
       AND EXISTS (SELECT 1 FROM public.event_members em
                    WHERE em.event_id = v_event AND em.user_id = v_uid
                      AND em.member_type = 'guest' AND em.hidden_at IS NOT NULL)
     ) THEN
    RETURN 'cannot_leave';
  END IF;
  PERFORM public.chat_group_post_line(p_thread_id, public.chat_member_first_name(v_uid) || ' left this chat');
  INSERT INTO public.chat_thread_members (thread_id, user_id, left_at, left_note)
  VALUES (p_thread_id, v_uid, clock_timestamp(), NULLIF(left(btrim(COALESCE(p_note, '')), 200), ''))
  ON CONFLICT (thread_id, user_id) DO UPDATE
    SET left_at = clock_timestamp(),
        left_note = NULLIF(left(btrim(COALESCE(p_note, '')), 200), '');
  RETURN 'left';
END;
$$;
REVOKE ALL ON FUNCTION public.chat_group_leave(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_group_leave(UUID, TEXT) TO authenticated;
