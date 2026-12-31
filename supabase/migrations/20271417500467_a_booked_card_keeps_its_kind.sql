-- a_booked_card_keeps_its_kind
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
-- ============================================================================
-- 🔒 WHAT A CLIENT BOOKED KEEPS ITS KIND (owner 19 Nov 2026: "you can only edit a service card, if there are no booked
-- client that you are working with").
--
-- The app's lock (`refuseEditOfBookedCard`, lib/service-open-bookings.ts) stays as it is. This is the same rule for a
-- service card's KIND (`vendor_services.category`), held where the row is written, for every way in:
--   1 · a card with an open booking keeps its kind. "Open" is the app's: contracted · deposit_paid · delivered, on an
--       event that is still there;
--   2 · a card a client picked for something else does not become coordination while a booking (a finished one too) or
--       a running ask names it, as its card or as a service asked for: what the client picked decides who coordinates;
--   3 · a line of a package keeps its kind, its number and its package while a booking of that package is kept (as
--       save_vendor_package counts);
--   4 · a card with an open booking is not deleted (owner 10 Nov 2026: "You cannot delete a service card until all
--       booked are complete"). Removing a whole shop or account takes its cards along as before;
--   5 · a card keeps its number: the services a client asked for are written down by number, with no foreign key.
--
-- Untouched: a save that writes the same kind back; every other column; a migration or a job of the database itself;
-- a Setnayan admin; and the merge of two kinds for everybody (merge_canonical_service, from 20271176753752, which now
-- says so while it moves the two columns; nothing else in it changed).
-- No row is written.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- Is this change one of Setnayan's own (an admin, the merge of two kinds, or the database itself: no request at all)?
CREATE OR REPLACE FUNCTION public.a_kind_is_changed_by_setnayan()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (auth.uid() IS NULL AND COALESCE(auth.jwt() ->> 'role', '') NOT IN ('anon', 'authenticated', 'service_role'))
      OR COALESCE(current_setting('setnayan.kinds_are_merged', TRUE), '') = 'on'
      OR COALESCE(public.is_admin(), FALSE);
$$;
REVOKE ALL ON FUNCTION public.a_kind_is_changed_by_setnayan() FROM PUBLIC, anon, authenticated;

-- SECURITY DEFINER: event_vendors admits no shop, so the shop's own session would read no booking and be let through.
CREATE OR REPLACE FUNCTION public.a_booked_card_keeps_its_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.category IS NOT DISTINCT FROM OLD.category
     AND NEW.vendor_service_id = OLD.vendor_service_id THEN
    RETURN NEW;
  END IF;
  IF public.a_kind_is_changed_by_setnayan() THEN
    RETURN NEW;
  END IF;

  -- Nothing in the app does this; a client's ask names the card by it.
  IF TG_OP = 'UPDATE' AND NEW.vendor_service_id <> OLD.vendor_service_id THEN
    RAISE EXCEPTION 'A service card keeps its number. Nothing was saved.'
      USING ERRCODE = 'check_violation', HINT = 'a_booked_card_keeps_its_kind';
  END IF;

  IF TG_OP = 'UPDATE' AND EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.service_id = OLD.vendor_service_id
          AND ev.event_id IS NOT NULL
          AND ev.status::text = ANY (public.booked_event_vendor_statuses())
          AND ev.status::text <> 'complete') THEN
    -- The app's own words (CARD_IN_USE_LOCK, lib/card-edit-lock.ts).
    RAISE EXCEPTION 'A booked client is using this card. Nothing was saved. You can edit it again once every booking on it is finished. To change it now, start a new card from this one — the booked client keeps this card as it is.'
      USING ERRCODE = 'check_violation', HINT = 'a_booked_card_keeps_its_kind';
  END IF;

  -- On INSERT: a card made again under the number of one a client asked for.
  IF COALESCE(public.services_make_a_coordinator(ARRAY[NEW.category]), FALSE)
     AND (TG_OP = 'INSERT' OR NOT COALESCE(public.services_make_a_coordinator(ARRAY[OLD.category]), FALSE))
     AND EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE (ev.service_id = NEW.vendor_service_id OR ev.requested_service_ids @> ARRAY[NEW.vendor_service_id])
          AND ev.event_id IS NOT NULL
          AND ev.archived_at IS NULL
          AND (ev.status::text = ANY (public.booked_event_vendor_statuses()) OR ev.lock_request_state = 'pending')) THEN
    RAISE EXCEPTION 'A client picked this card for another service. Nothing was saved. To offer coordination, start a new card from this one — the client keeps this card as it is.'
      USING ERRCODE = 'check_violation', HINT = 'a_booked_card_keeps_its_kind';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.a_booked_card_keeps_its_kind() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_booked_card_keeps_its_kind ON public.vendor_services;
CREATE TRIGGER a_booked_card_keeps_its_kind
  BEFORE INSERT OR UPDATE OF category, vendor_service_id ON public.vendor_services
  FOR EACH ROW EXECUTE FUNCTION public.a_booked_card_keeps_its_kind();

CREATE OR REPLACE FUNCTION public.a_booked_card_is_not_deleted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_open INTEGER;
BEGIN
  IF public.a_kind_is_changed_by_setnayan() THEN
    RETURN OLD;
  END IF;
  -- The whole shop (or its owner's account) is being removed: the shop is gone already when its cards follow.
  IF NOT EXISTS (SELECT 1 FROM public.vendor_profiles vp WHERE vp.vendor_profile_id = OLD.vendor_profile_id) THEN
    RETURN OLD;
  END IF;
  SELECT count(*) INTO v_open
    FROM public.event_vendors ev
   WHERE ev.service_id = OLD.vendor_service_id
     AND ev.event_id IS NOT NULL
     AND ev.status::text = ANY (public.booked_event_vendor_statuses())
     AND ev.status::text <> 'complete';
  IF v_open > 0 THEN
    -- The app's own words (openBookingsRefusal, lib/service-open-bookings.ts).
    RAISE EXCEPTION '%', CASE WHEN v_open = 1 THEN '1 booking still open — finish it first'
                              ELSE v_open || ' bookings still open — finish them first' END
      USING ERRCODE = 'check_violation', HINT = 'a_booked_card_is_not_deleted';
  END IF;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.a_booked_card_is_not_deleted() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_booked_card_is_not_deleted ON public.vendor_services;
CREATE TRIGGER a_booked_card_is_not_deleted
  BEFORE DELETE ON public.vendor_services
  FOR EACH ROW EXECUTE FUNCTION public.a_booked_card_is_not_deleted();

CREATE OR REPLACE FUNCTION public.a_booked_package_line_keeps_its_kind()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.a_kind_is_changed_by_setnayan() THEN
    RETURN NEW;
  END IF;
  -- The bookings package_bookings_to_keep counts (20271409491853's rule for a booked package), read for every caller.
  IF EXISTS (
       SELECT 1
         FROM public.event_vendor_packages b
         LEFT JOIN public.event_vendors ev ON ev.event_vendor_package_id = b.booking_id AND ev.package_role = 'anchor'
        WHERE b.package_id = OLD.package_id
          AND b.status <> 'released'
          AND CASE
                WHEN ev.vendor_id IS NULL THEN b.status = 'locked'
                ELSE ev.status::text = ANY (public.booked_event_vendor_statuses())
                  OR (b.status = 'considering' AND ev.lock_request_state = 'pending'
                      AND (ev.lock_request_expires_at IS NULL OR ev.lock_request_expires_at > now()))
              END) THEN
    RAISE EXCEPTION 'A client booked this package, so its services stay as they are. Nothing was saved. To change them, make a new package.'
      USING ERRCODE = 'check_violation', HINT = 'a_booked_package_line_keeps_its_kind';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.a_booked_package_line_keeps_its_kind() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_booked_package_line_keeps_its_kind ON public.vendor_package_items;
CREATE TRIGGER a_booked_package_line_keeps_its_kind
  BEFORE UPDATE OF canonical_service, item_id, package_id ON public.vendor_package_items
  FOR EACH ROW WHEN (NEW.canonical_service IS DISTINCT FROM OLD.canonical_service
                  OR NEW.item_id IS DISTINCT FROM OLD.item_id
                  OR NEW.package_id IS DISTINCT FROM OLD.package_id)
  EXECUTE FUNCTION public.a_booked_package_line_keeps_its_kind();

CREATE OR REPLACE FUNCTION public.merge_canonical_service(
  p_source TEXT,
  p_dest   TEXT,
  p_actor  UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_moved JSONB := '{}'::jsonb;
  v_n     INT;
BEGIN
  IF p_source IS NULL OR p_dest IS NULL OR btrim(p_source) = '' OR btrim(p_dest) = '' THEN
    RAISE EXCEPTION 'merge_canonical_service: source and destination are both required';
  END IF;
  IF p_source = p_dest THEN
    RAISE EXCEPTION 'merge_canonical_service: a trade cannot be merged into itself';
  END IF;

  -- Both ends must be real trades, and the destination must be LIVE. Merging
  -- into an already-merged trade would build a chain the readers have to walk;
  -- point at the end of the chain instead.
  IF NOT EXISTS (SELECT 1 FROM canonical_service_taxonomy WHERE canonical_service = p_source) THEN
    RAISE EXCEPTION 'merge_canonical_service: source trade % does not exist', p_source;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM canonical_service_taxonomy WHERE canonical_service = p_dest) THEN
    RAISE EXCEPTION 'merge_canonical_service: destination trade % does not exist', p_dest;
  END IF;
  IF EXISTS (SELECT 1 FROM canonical_service_taxonomy
              WHERE canonical_service = p_dest AND merged_into IS NOT NULL) THEN
    RAISE EXCEPTION
      'merge_canonical_service: destination % was itself merged away — merge into its replacement instead',
      p_dest;
  END IF;
  IF EXISTS (SELECT 1 FROM canonical_service_taxonomy
              WHERE canonical_service = p_source AND merged_into IS NOT NULL) THEN
    RAISE EXCEPTION 'merge_canonical_service: source % has already been merged', p_source;
  END IF;

  -- ── The six holders under a UNIQUE constraint that includes the key ───────
  -- Each drops the colliding SOURCE row (the owner already holds the
  -- destination) and then moves the rest. Order matters only in that the
  -- delete must precede the update on the SAME table.

  DELETE FROM vendor_coverages a
   WHERE a.canonical_service = p_source
     AND EXISTS (SELECT 1 FROM vendor_coverages b
                  WHERE b.vendor_profile_id = a.vendor_profile_id
                    AND b.canonical_service = p_dest);
  UPDATE vendor_coverages SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_coverages.canonical_service', v_n);

  DELETE FROM vendor_service_attributes a
   WHERE a.canonical_service = p_source
     AND EXISTS (SELECT 1 FROM vendor_service_attributes b
                  WHERE b.vendor_profile_id = a.vendor_profile_id
                    AND b.canonical_service = p_dest);
  UPDATE vendor_service_attributes SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_service_attributes.canonical_service', v_n);

  DELETE FROM event_vendor_preferences a
   WHERE a.canonical_service = p_source
     AND EXISTS (SELECT 1 FROM event_vendor_preferences b
                  WHERE b.event_id = a.event_id
                    AND b.canonical_service = p_dest);
  UPDATE event_vendor_preferences SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('event_vendor_preferences.canonical_service', v_n);

  DELETE FROM vendor_screen_name_sequences a
   WHERE a.canonical_service = p_source
     AND EXISTS (SELECT 1 FROM vendor_screen_name_sequences b
                  WHERE b.city = a.city AND b.canonical_service = p_dest);
  UPDATE vendor_screen_name_sequences SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_screen_name_sequences.canonical_service', v_n);

  DELETE FROM vendor_schedule_pool_categories a
   WHERE a.category_key = p_source
     AND EXISTS (SELECT 1 FROM vendor_schedule_pool_categories b
                  WHERE b.vendor_profile_id = a.vendor_profile_id
                    AND b.category_key = p_dest);
  UPDATE vendor_schedule_pool_categories SET category_key = p_dest
   WHERE category_key = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_schedule_pool_categories.category_key', v_n);

  DELETE FROM vendor_service_links a
   WHERE a.linked_canonical_service = p_source
     AND EXISTS (SELECT 1 FROM vendor_service_links b
                  WHERE b.vendor_service_id = a.vendor_service_id
                    AND b.linked_canonical_service = p_dest);
  UPDATE vendor_service_links SET linked_canonical_service = p_dest
   WHERE linked_canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_service_links.linked_canonical_service', v_n);

  -- ── The plain scalar holders ─────────────────────────────────────────────
  -- Setnayan renames the kind for everybody here: the rules of 20271417500467 let this change through, and nothing after it.
  PERFORM set_config('setnayan.kinds_are_merged', 'on', TRUE);
  UPDATE vendor_services SET category = p_dest WHERE category = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_services.category', v_n);

  UPDATE vendor_packages SET primary_canonical_service = p_dest
   WHERE primary_canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_packages.primary_canonical_service', v_n);

  UPDATE vendor_package_items SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_package_items.canonical_service', v_n);
  PERFORM set_config('setnayan.kinds_are_merged', 'off', TRUE);

  UPDATE budget_allocation_decisions SET canonical_service = p_dest
   WHERE canonical_service = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('budget_allocation_decisions.canonical_service', v_n);

  UPDATE thread_service_interests SET category_key = p_dest
   WHERE category_key = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('thread_service_interests.category_key', v_n);

  -- ── The ARRAY holder — swap, then DEDUPE ─────────────────────────────────
  -- A shop that listed both trades would otherwise hold the destination twice,
  -- which shows as a duplicate chip on its own public page. array_agg(DISTINCT)
  -- collapses it; the sort is a side effect of DISTINCT and is harmless (this
  -- column is a membership set, read with .contains / .overlaps, never in order).
  UPDATE vendor_profiles p
     SET services = sub.new_services
    FROM (
      SELECT vp.vendor_profile_id AS vid,
             COALESCE((
               SELECT array_agg(DISTINCT CASE WHEN u.s = p_source THEN p_dest ELSE u.s END
                                ORDER BY CASE WHEN u.s = p_source THEN p_dest ELSE u.s END)
                 FROM unnest(vp.services) AS u(s)
             ), ARRAY[]::text[]) AS new_services
        FROM vendor_profiles vp
       WHERE vp.services @> ARRAY[p_source]::text[]
    ) AS sub
   WHERE p.vendor_profile_id = sub.vid;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('vendor_profiles.services', v_n);

  -- ── The tombstone: the row STAYS so the old key still resolves ───────────
  UPDATE canonical_service_taxonomy
     SET merged_into        = p_dest,
         marketplace_hidden = TRUE,
         updated_at         = NOW()
   WHERE canonical_service = p_source;

  -- Anything that was already forwarding to the source now forwards straight
  -- to the destination, so no reader ever has to walk a chain.
  UPDATE canonical_service_taxonomy
     SET merged_into = p_dest, updated_at = NOW()
   WHERE merged_into = p_source;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_moved := v_moved || jsonb_build_object('canonical_service_taxonomy.merged_into_rechained', v_n);

  RETURN jsonb_build_object(
    'source', p_source,
    'dest',   p_dest,
    'actor',  p_actor,
    'moved',  v_moved
  );
END $$;

REVOKE ALL ON FUNCTION public.merge_canonical_service(TEXT, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_canonical_service(TEXT, TEXT, UUID) TO service_role;

COMMIT;
