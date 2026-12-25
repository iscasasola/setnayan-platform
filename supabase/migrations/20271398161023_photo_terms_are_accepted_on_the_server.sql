-- photo terms are accepted on the server
--
-- A guest accepts the photo terms once, from the guest camera, through POST /api/papic/accept-terms. That route reads the
-- guest's own signed pass, checks it is still current, and writes for that guest only. It is the function's one caller and
-- it runs as the server, so the function is the server's alone. The date itself is the guest's own answer, so a table
-- write from a browser leaves it alone too: every other change to a guest is as before.
--
-- Idempotent. No page changes.

REVOKE ALL ON FUNCTION public.papic_accept_ugc_terms(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.papic_accept_ugc_terms(uuid) TO service_role;

COMMENT ON FUNCTION public.papic_accept_ugc_terms(uuid) IS
  'Stamps a guest''s one-time acceptance of the photo terms (first one kept). Server only: /api/papic/accept-terms calls it after checking the guest''s own pass.';

-- SECURITY INVOKER on purpose: `current_user` is then the role that is writing, so the server and owner-run functions pass.
CREATE OR REPLACE FUNCTION public.guests_terms_are_the_guests_answer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $fn$
BEGIN
  IF current_user IN ('anon', 'authenticated')
     AND NEW.ugc_terms_accepted_at IS DISTINCT FROM (CASE WHEN TG_OP = 'UPDATE' THEN OLD.ugc_terms_accepted_at END) THEN
    RAISE EXCEPTION 'guests: TERMS_ARE_THE_GUESTS_ANSWER' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS guests_terms_are_the_guests_answer_ins ON public.guests;
CREATE TRIGGER guests_terms_are_the_guests_answer_ins
  BEFORE INSERT ON public.guests
  FOR EACH ROW WHEN (NEW.ugc_terms_accepted_at IS NOT NULL)
  EXECUTE FUNCTION public.guests_terms_are_the_guests_answer();

DROP TRIGGER IF EXISTS guests_terms_are_the_guests_answer_upd ON public.guests;
CREATE TRIGGER guests_terms_are_the_guests_answer_upd
  BEFORE UPDATE OF ugc_terms_accepted_at ON public.guests
  FOR EACH ROW WHEN (NEW.ugc_terms_accepted_at IS DISTINCT FROM OLD.ugc_terms_accepted_at)
  EXECUTE FUNCTION public.guests_terms_are_the_guests_answer();
