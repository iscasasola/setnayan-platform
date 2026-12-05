-- papic_guest_share_asked_once
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every
-- existing migration. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
--   • CREATE TABLE IF NOT EXISTS …   (+ ALTER TABLE … ENABLE ROW LEVEL SECURITY in the SAME migration)
--   • ALTER TABLE … ADD COLUMN IF NOT EXISTS …
--   • CREATE INDEX IF NOT EXISTS …
--   • CREATE OR REPLACE FUNCTION …
--   • DROP POLICY IF EXISTS … ; CREATE POLICY …   (policies have no IF NOT EXISTS)

--
-- 🔒 FEATURING YOUR SHOTS — ASKED ONCE (owner 5 Dec 2026, approved prototype
-- `papic_share_permission_first_2026-12-05_fable.html`). ADDITIVE ONLY: one new table, one new function.
--
-- Until now the guest camera asked "may the hosts feature this?" with a tickbox that reset on every open, and each
-- capture carried its own `papic_guest_captures.consent_to_public`. Now the guest answers ONCE per event (a question
-- before the camera opens), and changes it in the camera's settings. Each capture still carries `consent_to_public`,
-- now sent from the saved answer.
--
-- ONE TABLE, APPEND-ONLY: every answer and every change is a row (the RA 10173 consent record: what, when, how
-- asked, by which account if signed in). The CURRENT answer is the newest row for the guest; no row = never answered.
-- Keyed on `guests.guest_id` — a guest's row in THIS event — so a guest with no account is covered by the guest link
-- that made their session, and the answer never crosses events.
--
-- Server-only, like `event_leave_notes`: RLS ON, NO policy, NO grant — the exposure surface does not widen. The page
-- reads it with the service role pinned to the session's guest; the one writer is the function below.
--
-- TURNING IT OFF TAKES DOWN WHAT IS UP: the function clears `consent_to_public` on every capture of that guest, so
-- the event page (which features only consent_to_public AND couple_approved_for_showcase) drops them at once.
-- TURNING IT ON touches no earlier capture: only shots taken from then on carry it.

CREATE TABLE IF NOT EXISTS public.papic_guest_share_choices (
  choice_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id         UUID NOT NULL REFERENCES public.guests(guest_id) ON DELETE CASCADE,
  event_id         UUID NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  share_publicly   BOOLEAN NOT NULL,
  -- 'ask' = the one question before the camera · 'settings' = changed in the camera's settings.
  asked_via        TEXT NOT NULL CHECK (asked_via IN ('ask', 'settings')),
  -- The signed-in account that answered, when there was one. A deleted account keeps the record, without the link.
  answered_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  -- How many already-featured captures this answer took down (a turn-off only; 0 otherwise).
  taken_down       INTEGER NOT NULL DEFAULT 0 CHECK (taken_down >= 0),
  answered_at      TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.papic_guest_share_choices ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS papic_guest_share_choices_guest_idx
  ON public.papic_guest_share_choices (guest_id, answered_at DESC);
CREATE INDEX IF NOT EXISTS papic_guest_share_choices_event_idx ON public.papic_guest_share_choices (event_id);
CREATE INDEX IF NOT EXISTS papic_guest_share_choices_user_idx
  ON public.papic_guest_share_choices (answered_by_user_id) WHERE answered_by_user_id IS NOT NULL;

COMMENT ON TABLE public.papic_guest_share_choices IS
  'A guest''s answer to "Can the hosts feature your shots on their event page?" (owner 5 Dec 2026), append-only: the newest row per guest is the current answer, none = never asked. The consent record (RA 10173). Server-only (no API grant).';

REVOKE ALL ON public.papic_guest_share_choices FROM PUBLIC, anon, authenticated;

-- APPEND-ONLY, held in the database: an answer is never rewritten. The one change allowed is the foreign key's own
-- ON DELETE SET NULL on `answered_by_user_id` (an erased account keeps the record without the link). Rows go only with
-- their guest or event (ON DELETE CASCADE): erasing the person erases their consent record with them (RA 10173).
CREATE OR REPLACE FUNCTION public.papic_guest_share_choices_append_only()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.answered_by_user_id IS NULL
     AND (NEW.choice_id, NEW.guest_id, NEW.event_id, NEW.share_publicly, NEW.asked_via, NEW.taken_down, NEW.answered_at)
         IS NOT DISTINCT FROM
         (OLD.choice_id, OLD.guest_id, OLD.event_id, OLD.share_publicly, OLD.asked_via, OLD.taken_down, OLD.answered_at)
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A share answer is a record: add a new answer instead of changing one.'
    USING ERRCODE = 'restrict_violation';
END;
$$;
REVOKE ALL ON FUNCTION public.papic_guest_share_choices_append_only() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS papic_guest_share_choices_append_only_trg ON public.papic_guest_share_choices;
CREATE TRIGGER papic_guest_share_choices_append_only_trg
  BEFORE UPDATE ON public.papic_guest_share_choices
  FOR EACH ROW EXECUTE FUNCTION public.papic_guest_share_choices_append_only();

-- The one writer. Called by POST /api/papic/guest-share-choice with the service role, pinned to the cookie session's
-- guest. Records the answer (only when it changes, or the first time), and on a turn-off takes down every capture of
-- this guest that carried consent.
CREATE OR REPLACE FUNCTION public.papic_set_guest_share_choice(
  p_guest_id UUID,
  p_share    BOOLEAN,
  p_via      TEXT,
  p_user     UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event UUID;
  v_now   BOOLEAN;
  v_down  INTEGER := 0;
BEGIN
  IF p_share IS NULL OR p_via IS NULL OR p_via NOT IN ('ask', 'settings') THEN
    RETURN jsonb_build_object('status', 'bad_request');
  END IF;
  -- A removed guest answers nothing (their pass no longer opens the camera either).
  SELECT g.event_id INTO v_event FROM public.guests g WHERE g.guest_id = p_guest_id AND g.deleted_at IS NULL;
  IF v_event IS NULL THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;
  -- One answer at a time per guest (two taps racing never write two "current" rows out of order).
  PERFORM pg_advisory_xact_lock(hashtext('papic_guest_share_choice:' || p_guest_id::text));
  SELECT c.share_publicly INTO v_now FROM public.papic_guest_share_choices c
   WHERE c.guest_id = p_guest_id ORDER BY c.answered_at DESC LIMIT 1;
  IF NOT p_share THEN
    UPDATE public.papic_guest_captures SET consent_to_public = false
     WHERE guest_id = p_guest_id AND consent_to_public = true;
    GET DIAGNOSTICS v_down = ROW_COUNT;
  END IF;
  IF v_now IS DISTINCT FROM p_share OR v_down > 0 THEN
    INSERT INTO public.papic_guest_share_choices (guest_id, event_id, share_publicly, asked_via, answered_by_user_id, taken_down)
    VALUES (p_guest_id, v_event, p_share, p_via, p_user, v_down);
  END IF;
  RETURN jsonb_build_object('status', 'ok', 'share', p_share, 'taken_down', v_down);
END;
$$;
REVOKE ALL ON FUNCTION public.papic_set_guest_share_choice(UUID, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_set_guest_share_choice(UUID, BOOLEAN, TEXT, UUID) TO service_role;
