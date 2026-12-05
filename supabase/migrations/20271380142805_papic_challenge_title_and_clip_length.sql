-- A CHALLENGE CARRIES ITS SHORT TITLE AND ITS CLIP LENGTH, ALL THE WAY TO THE GUEST'S CAMERA.
--
-- Prefix allocated by `pnpm migration:new`. Idempotent throughout.
--
-- WHY (owner, 2026-12-05, approved prototype `papic_challenges_fun_2026-12-05_fable.html` v10):
-- the guest's Challenges board is a set of tiles showing a SHORT TITLE (≤ 30 characters); the full prompt
-- (≤ 90 for one a couple writes) shows only on the camera's live banner; and a live challenge LOCKS the
-- camera to Photo, or to a 5- or 10-second clip. So the title and the length must reach the guest.
--
-- WHAT THIS DOES
--   1 · `papic_missions.title`        — a couple-written challenge's own title (NULL for every other row:
--                                       a library pick reads the library's title, a booth mission derives
--                                       "Booth: <supplier>" on the screen).
--   2 · `papic_missions.clip_seconds` — a couple-written clip's length, 5 or 10 (NULL for a photo).
--   3 · `papic_challenge_library.clip_seconds` — ADD COLUMN IF NOT EXISTS only. The library's values are
--       written by the copy-rewrite migration (`…_challenges_carry_their_clip_length.sql`, generated from
--       lib/papic-challenge-pool.ts). Whichever of the two lands first adds the column; the other is a no-op.
--       Until the values land every library clip reads NULL, and the camera uses its 10-second cap.
--   4 · `papic_guest_missions` returns `title` and `clip_seconds` (COALESCE: the row's own, then the library's).
--       The return type changes, so the function is dropped and created again; its grants are re-stated.
--
-- RLS: no new table. `papic_missions` keeps its policies; the new columns are readable and writable exactly
-- where the rest of the row is (the couple inserts through `createCoupleChallengeAction`, under RLS).

BEGIN;

-- 1 · 2 — the couple's own title and clip length.
ALTER TABLE public.papic_missions
  ADD COLUMN IF NOT EXISTS title TEXT,
  ADD COLUMN IF NOT EXISTS clip_seconds SMALLINT;

ALTER TABLE public.papic_missions DROP CONSTRAINT IF EXISTS papic_missions_title_length;
ALTER TABLE public.papic_missions
  ADD CONSTRAINT papic_missions_title_length
  CHECK (title IS NULL OR char_length(btrim(title)) BETWEEN 1 AND 30);

ALTER TABLE public.papic_missions DROP CONSTRAINT IF EXISTS papic_missions_clip_seconds_choices;
ALTER TABLE public.papic_missions
  ADD CONSTRAINT papic_missions_clip_seconds_choices
  CHECK (clip_seconds IS NULL OR (clip_seconds IN (5, 10) AND capture_kind = 'clip'));

COMMENT ON COLUMN public.papic_missions.title IS
  'The short name a couple gave their own challenge (≤ 30 characters) — the board tile''s title. NULL for a '
  'library pick (the library''s title is read) and for a booth mission (the screen derives it). Read by '
  'papic_guest_missions; written by createCoupleChallengeAction.';
COMMENT ON COLUMN public.papic_missions.clip_seconds IS
  'How long the guest camera records while this challenge is live: 5 or 10, only on a clip. NULL for a photo, '
  'and for a library pick (the library''s clip_seconds is read). Written by createCoupleChallengeAction.';

-- 3 · the library's column (values come from the copy-rewrite migration).
ALTER TABLE public.papic_challenge_library
  ADD COLUMN IF NOT EXISTS clip_seconds SMALLINT;

-- 4 · the guest reader, with the title and the length.
DROP FUNCTION IF EXISTS public.papic_guest_missions(uuid);

CREATE FUNCTION public.papic_guest_missions(p_guest_id uuid)
 RETURNS TABLE(mission_id uuid, mission_type text, prompt text, vendor_id uuid, vendor_name text, target_guest_id uuid, target_role guest_role, completed boolean, consent_shared boolean, source text, capture_kind text, library_id smallint, board_slot smallint, title text, clip_seconds smallint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id   UUID;
  v_guest_role public.guest_role;
  v_guest_side public.guest_side;
  v_who        TEXT;
  v_host_noun  TEXT;
  v_host       TEXT;
  v_hosts      TEXT;
  v_event_word TEXT;
  v_has_board  BOOLEAN;
BEGIN
  SELECT g.event_id, g.role, g.side
    INTO v_event_id, v_guest_role, v_guest_side
  FROM public.guests g
  WHERE g.guest_id = p_guest_id AND g.deleted_at IS NULL;
  IF v_event_id IS NULL THEN
    RETURN;  -- unknown / deleted guest -> empty set
  END IF;

  -- The side word. ELSE covers 'both' AND any enum value added later: an
  -- unknown side falls back to "the couple", which is the one phrasing that is
  -- never wrong for anybody. Fail toward the neutral truth, never toward a
  -- guess about whose guest this is.
  v_who := CASE v_guest_side
             WHEN 'bride' THEN 'the bride'
             WHEN 'groom' THEN 'the groom'
             ELSE 'the couple'
           END;

  -- Who is throwing this one, and what it is called. A LEFT JOIN and two
  -- COALESCEs: a missing profile row, a missing key, or a blank string all land
  -- on "the host" / "event", which is plain but correct at every event type.
  -- An empty organiser noun would otherwise render "A photo with the .".
  SELECT NULLIF(btrim(p.terminology->>'organizer_noun'), ''),
         NULLIF(btrim(p.terminology->>'event_word'), '')
    INTO v_host_noun, v_event_word
  FROM public.events e
  LEFT JOIN public.event_type_profiles p ON p.event_type = e.event_type
  WHERE e.event_id = v_event_id;

  v_host_noun  := COALESCE(v_host_noun, 'host');
  v_event_word := COALESCE(v_event_word, 'event');
  v_host       := 'the ' || v_host_noun;
  -- A noun already ending in s takes the bare mark ("parents’", not "parents’s").
  -- No seeded value ends in s today; one added later would otherwise read wrong
  -- on every prompt at once, which is why this is a branch and not a concat.
  v_hosts      := v_host || CASE WHEN right(v_host_noun, 1) = 's' THEN '’' ELSE '’s' END;

  -- Has a board been materialized for this event? If not, FAIL-SOFT to v3
  -- behaviour (show all active/approved missions by created_at) — the flag is
  -- LIVE in prod, so this reader must not blank today's missions.
  SELECT EXISTS (
    SELECT 1 FROM public.papic_missions m
    WHERE m.event_id = v_event_id AND m.board_slot IS NOT NULL
  ) INTO v_has_board;

  RETURN QUERY
  SELECT m.mission_id, m.mission_type,
         -- {hosts} is replaced BEFORE {host}. The other order turns "{hosts}"
         -- into "the couple}s" — the shorter needle matches inside the longer
         -- token and eats its opening brace.
         replace(
           replace(
             replace(
               replace(m.prompt, '{who}', v_who),
             '{hosts}', v_hosts),
           '{host}', v_host),
         '{event}', v_event_word) AS prompt,
         m.vendor_id, ev.vendor_name,
         m.target_guest_id, m.target_role,
         (c.completion_id IS NOT NULL) AS completed,
         COALESCE(c.consent_to_share, false) AS consent_shared,
         m.source, m.capture_kind, m.library_id, m.board_slot,
         -- The short name on the board tile: the couple's own, else the library row's. NULL (an old
         -- free-text row, a booth mission) = the screen derives it (lib/papic-missions.ts challengeTitle).
         COALESCE(NULLIF(btrim(m.title), ''), l.title) AS title,
         -- How long the camera records while this is live: the row's own, else the library's. NULL = a photo,
         -- or a clip whose length was never set (the camera then uses its 10-second cap).
         COALESCE(m.clip_seconds, l.clip_seconds) AS clip_seconds
  FROM public.papic_missions m
  LEFT JOIN public.papic_challenge_library l ON l.library_id = m.library_id
  LEFT JOIN public.event_vendors ev ON ev.vendor_id = m.vendor_id
  LEFT JOIN public.papic_mission_completions c
    ON c.mission_id = m.mission_id AND c.guest_id = p_guest_id
  WHERE m.event_id = v_event_id
    AND m.is_active
    AND m.approved
    -- targeted (roster) missions show only to the targeted guest; general missions show to all.
    AND (m.target_guest_id IS NULL OR m.target_guest_id = p_guest_id)
    -- role-scoped missions show only to a guest of that role (fail-CLOSED — v3 guard carried forward).
    AND (m.target_role IS NULL OR m.target_role = v_guest_role)
    AND (
      NOT v_has_board                 -- fail-soft: no board -> show all (v3 behaviour)
      OR m.board_slot IS NOT NULL     -- on the board (the live <=20)
      OR c.completion_id IS NOT NULL  -- completed-off-board -> the "Done" archive (never un-finish a guest)
    )
  ORDER BY (c.completion_id IS NOT NULL), m.board_slot NULLS LAST, m.created_at;
END;
$function$;



-- The return type changed, so the old grants went with the old function. Re-stated exactly as before
-- (the guest path is anon-reachable via the guest-session cookie; anon-rpc-surface.baseline.txt reviews it).
REVOKE ALL ON FUNCTION public.papic_guest_missions(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.papic_guest_missions(uuid) TO authenticated, anon;

COMMENT ON FUNCTION public.papic_guest_missions(uuid) IS
  'v7 (2026-12-05). The guest''s live challenge board. Adds title (the row''s own, else the library''s) and '
  'clip_seconds (the row''s own, else the library''s) for the tile board and the camera''s lock. Otherwise v6: '
  'resolves {who} per guest and {host} / {hosts} / {event} per event at READ time; a prompt with no token is '
  'returned byte-identical.';

-- 5 · The § 2.2 drinking-dare guard reads the TITLE too (tester 2, 5 Dec 2026): the couple's new short title reaches
--     every guest's board, so it is held to the same blocklist as the prompt, on insert and on any edit of either.
--     Same function, same words, same exemptions (library picks, auto/Setnayan rows) as 20271117738153.
CREATE OR REPLACE FUNCTION public.papic_missions_prompt_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.source IN ('couple','vendor')
     AND NEW.library_id IS NULL
     AND (NEW.prompt ~* '(\y(alcohol|tequila|vodka|whiskey|whisky|rum|gin|brandy|beer|liquor|shots?|chug|booze|drunk|strip)\y)|get\s+drunk|body\s+shot|down\s+your\s+drink|take\s+(it|them)\s+off|remove\s+your\s+(clothes|top|shirt)|kiss\s+a\s+stranger'
          OR COALESCE(NEW.title, '') ~* '(\y(alcohol|tequila|vodka|whiskey|whisky|rum|gin|brandy|beer|liquor|shots?|chug|booze|drunk|strip)\y)|get\s+drunk|body\s+shot|down\s+your\s+drink|take\s+(it|them)\s+off|remove\s+your\s+(clothes|top|shirt)|kiss\s+a\s+stranger')
  THEN
    RAISE EXCEPTION 'This challenge can''t include drinking dares or unsafe prompts (Papic §2.2). Please reword it.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS papic_missions_prompt_guard_trg ON public.papic_missions;
CREATE TRIGGER papic_missions_prompt_guard_trg
  BEFORE INSERT OR UPDATE OF prompt, title, source, library_id ON public.papic_missions
  FOR EACH ROW EXECUTE FUNCTION public.papic_missions_prompt_guard();

COMMIT;
