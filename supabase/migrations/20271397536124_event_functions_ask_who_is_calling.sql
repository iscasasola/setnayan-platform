-- event functions ask who is calling
--
-- A group of functions that work on one event now ask the same question the event's own pages ask: is the caller on its
-- host side (a host or a coordinator), the supplier the row belongs to, or an admin. What each function does is unchanged.
--
--   1 · Seven functions keep their body and their supplier, delegate and admin arms; the membership arm alone moves to
--       `current_couple_or_coordinator_event_ids()`. `advance_schedule_block` takes `current_couple_event_ids()`, which is
--       the rule `decideMayAdvance` (lib/run-of-show-advance-gate.ts) already states: a coordinator's membership is not by
--       itself permission to run the programme; schedule edit or the coordinator booking is, and both arms stay.
--   2 · Five small lookups that took ids and asked nothing about the caller now do.
--   3 · A review's stamp works its two facts out itself, so it never depends on who is writing.
--
-- `resolve_event_vendor_for_contract` and `review_via_vendor_import` have no signed-out caller, so anon loses EXECUTE.
-- Idempotent: a second run finds nothing to move.

DO $$
DECLARE
  f RECORD;
  def TEXT;
  n INTEGER;
BEGIN
  FOR f IN
    SELECT * FROM (VALUES
      ('public.acknowledge_handover(uuid)',             'current_couple_or_coordinator_event_ids'),
      ('public.advance_schedule_block(uuid)',           'current_couple_event_ids'),
      ('public.chat_call_time_for(uuid,uuid)',          'current_couple_or_coordinator_event_ids'),
      ('public.chat_coordinator_agree_needed(uuid,uuid)', 'current_couple_or_coordinator_event_ids'),
      ('public.expire_lapsed_quotes(uuid,uuid)',        'current_couple_or_coordinator_event_ids'),
      ('public.paid_quote_floor_centavos(uuid,uuid)',   'current_couple_or_coordinator_event_ids'),
      ('public.supplier_lock_refusal(text,uuid,uuid)',  'current_couple_or_coordinator_event_ids')
    ) AS t(sig, helper)
  LOOP
    def := pg_catalog.pg_get_functiondef(f.sig::regprocedure);
    n := (length(def) - length(replace(def, 'public.current_event_ids()', ''))) / length('public.current_event_ids()');
    IF n = 1 THEN
      EXECUTE replace(def, 'public.current_event_ids()', 'public.' || f.helper || '()');
    ELSIF n <> 0 THEN
      RAISE EXCEPTION '% asks for membership % times, expected once', f.sig, n;
    END IF;
    def := pg_catalog.pg_get_functiondef(f.sig::regprocedure);
    IF position('public.' || f.helper || '()' IN def) = 0 OR position('current_event_ids()' IN replace(def, f.helper, '')) > 0 THEN
      RAISE EXCEPTION '% was not moved', f.sig;
    END IF;
  END LOOP;

  -- The one that reads `event_members` itself.
  def := pg_catalog.pg_get_functiondef('public.trusted_circle_vendor_signal(uuid,uuid)'::regprocedure);
  IF position('em.member_type IN (''couple'', ''coordinator'')' IN def) = 0 THEN
    n := (length(def) - length(replace(def, 'AND em.user_id = auth.uid()', ''))) / length('AND em.user_id = auth.uid()');
    IF n <> 1 THEN
      RAISE EXCEPTION 'trusted_circle_vendor_signal asks for membership % times, expected once', n;
    END IF;
    EXECUTE replace(def, 'AND em.user_id = auth.uid()',
      'AND em.user_id = auth.uid() AND em.member_type IN (''couple'', ''coordinator'')');
  END IF;
END $$;

-- ── 2 · The lookups ──────────────────────────────────────────────────────────────────────────────────────────────

-- May the caller ask about this shop on this event? The server (no browser role) always may.
CREATE OR REPLACE FUNCTION public.may_ask_about_booking(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT COALESCE(auth.role(), 'server') NOT IN ('anon', 'authenticated')
      OR p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
      OR p_vendor_profile_id IN (SELECT public.current_vendor_profile_ids())
      OR p_vendor_profile_id IN (SELECT public.current_vendor_ids())
      OR public.is_admin();
$fn$;
COMMENT ON FUNCTION public.may_ask_about_booking(uuid, uuid) IS
  'Whether the caller is on the event''s host side, in that shop, an admin or the server. For use inside other functions.';
REVOKE ALL ON FUNCTION public.may_ask_about_booking(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.may_ask_about_booking(uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_event_vendor_for_contract(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT ev.vendor_id
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.marketplace_vendor_id = p_vendor_profile_id
     AND ev.archived_at IS NULL
     AND (SELECT public.may_ask_about_booking(p_event_id, p_vendor_profile_id))
   ORDER BY ev.created_at DESC
   LIMIT 1;
$fn$;
REVOKE ALL ON FUNCTION public.resolve_event_vendor_for_contract(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_event_vendor_for_contract(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.review_is_booked_through_setnayan(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $fn$
  SELECT (SELECT public.may_ask_about_booking(p_event_id, p_vendor_profile_id)) AND EXISTS (
    SELECT 1
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND (
        ev.linked_vendor_profile_id = p_vendor_profile_id
        OR ev.marketplace_vendor_id = p_vendor_profile_id
      )
  );
$fn$;

CREATE OR REPLACE FUNCTION public.review_via_vendor_import(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $fn$
  SELECT (SELECT public.may_ask_about_booking(p_event_id, p_vendor_profile_id)) AND EXISTS (
    SELECT 1
    FROM public.event_vendors ev
    WHERE ev.event_id = p_event_id
      AND (
        ev.linked_vendor_profile_id = p_vendor_profile_id
        OR ev.marketplace_vendor_id = p_vendor_profile_id
      )
      AND ev.source = 'vendor_invite'
  );
$fn$;
REVOKE ALL ON FUNCTION public.review_via_vendor_import(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_via_vendor_import(uuid, uuid) TO authenticated, service_role;

-- Read only by policies that have already asked `is_admin()`.
CREATE OR REPLACE FUNCTION public.chat_private_in_dispute(p_event_id uuid, p_vendor_profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT p_event_id IS NOT NULL AND p_vendor_profile_id IS NOT NULL
     AND (COALESCE(auth.role(), 'server') NOT IN ('anon', 'authenticated') OR (SELECT public.is_admin()))
     AND EXISTS (SELECT 1 FROM public.vendor_disputes d
                   JOIN public.orders o ON o.order_id = d.order_id
                  WHERE d.vendor_profile_id = p_vendor_profile_id
                    AND o.event_id = p_event_id
                    AND d.status = 'open');
$fn$;

-- Read by `orders_owner_read`, for a caller already known to be a host or a coordinator of the event.
CREATE OR REPLACE FUNCTION public.is_event_member(p_event_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT (COALESCE(auth.role(), 'server') NOT IN ('anon', 'authenticated')
          OR p_user_id = (SELECT auth.uid())
          OR p_event_id IN (SELECT public.current_event_team_ids())
          OR (SELECT public.is_admin()))
     AND EXISTS (
    SELECT 1 FROM public.event_members
    WHERE event_id = p_event_id
      AND user_id = p_user_id
  );
$fn$;

-- A reviewer asks about themselves.
DO $$
DECLARE
  def TEXT := pg_catalog.pg_get_functiondef('public.detect_self_review_signal(uuid,uuid)'::regprocedure);
  was CONSTANT TEXT := 'IF p_vendor_profile_id IS NULL OR p_reviewer_user_id IS NULL THEN';
  now_reads CONSTANT TEXT := 'IF p_vendor_profile_id IS NULL OR p_reviewer_user_id IS NULL
     OR (COALESCE(auth.role(), ''server'') IN (''anon'', ''authenticated'')
         AND p_reviewer_user_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin()) THEN';
BEGIN
  IF position(now_reads IN def) = 0 THEN
    IF position(was IN def) = 0 THEN
      RAISE EXCEPTION 'detect_self_review_signal does not read as expected';
    END IF;
    EXECUTE replace(def, was, now_reads);
  END IF;
END $$;

-- ── 3 · The review stamp ─────────────────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.stamp_review_provenance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $fn$
BEGIN
  -- An orphaned review (its celebration is gone) keeps the receipt it has; it is never worked out again.
  IF NEW.event_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- The same two facts `review_is_booked_through_setnayan` and `review_via_vendor_import` answer, for any writer.
  SELECT count(*) > 0, COALESCE(bool_or(ev.source = 'vendor_invite'), FALSE)
    INTO NEW.booked_through_setnayan, NEW.via_vendor_import
    FROM public.event_vendors ev
   WHERE ev.event_id = NEW.event_id
     AND (ev.linked_vendor_profile_id = NEW.vendor_profile_id OR ev.marketplace_vendor_id = NEW.vendor_profile_id);
  RETURN NEW;
END;
$fn$;
