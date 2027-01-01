-- A Shop Manager sets the shop's days, as the shop's owner does: how many a day, the schedules, how far away the shop
-- takes bookings, and the waiting list's settings. And a place on a waiting list keeps what is the shop's.
--
-- 1 · The schedules. A Shop Manager's working seat (`current_vendor_ids('admin')`) writes the four tables the owner
--     writes. The owner's own policies stay as they are. A schedule is switched off, never deleted, so no DELETE here.
--     A link names a schedule and a service of its own shop, whoever writes it (as `guard_vendor_service_hall` has it).
-- 2 · Four settings live on the shop's own row. That row does not open: one function writes those four and no other.
-- 3 · A place on a waiting list. A person makes it, changes the day or leaves it. Whether it was picked, whether they
--     were told, and since when it stands are written by the server.

-- 1 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS vendor_schedule_pools_manager_read ON public.vendor_schedule_pools;
CREATE POLICY vendor_schedule_pools_manager_read ON public.vendor_schedule_pools
  FOR SELECT TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

DROP POLICY IF EXISTS vendor_schedule_pools_manager_insert ON public.vendor_schedule_pools;
CREATE POLICY vendor_schedule_pools_manager_insert ON public.vendor_schedule_pools
  FOR INSERT TO authenticated
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

DROP POLICY IF EXISTS vendor_schedule_pools_manager_update ON public.vendor_schedule_pools;
CREATE POLICY vendor_schedule_pools_manager_update ON public.vendor_schedule_pools
  FOR UPDATE TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

-- Which services stand on which schedule or hall: a link is taken away when a card moves, so these three open whole.
DROP POLICY IF EXISTS vendor_schedule_pool_categories_manager ON public.vendor_schedule_pool_categories;
CREATE POLICY vendor_schedule_pool_categories_manager ON public.vendor_schedule_pool_categories
  FOR ALL TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

DROP POLICY IF EXISTS vendor_schedule_calendar_services_manager ON public.vendor_schedule_calendar_services;
CREATE POLICY vendor_schedule_calendar_services_manager ON public.vendor_schedule_calendar_services
  FOR ALL TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

DROP POLICY IF EXISTS vendor_service_halls_manager ON public.vendor_service_halls;
CREATE POLICY vendor_service_halls_manager ON public.vendor_service_halls
  FOR ALL TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')))
  WITH CHECK (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

-- Rows that stand are not read again: only a new link, or a link given another schedule, service or shop, is asked.
CREATE OR REPLACE FUNCTION public.a_schedule_link_is_one_shops()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_service uuid := (to_jsonb(NEW) ->> 'vendor_service_id')::uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.vendor_schedule_pools p
     WHERE p.pool_id = NEW.pool_id AND p.vendor_profile_id = NEW.vendor_profile_id
  ) THEN
    RAISE EXCEPTION 'schedule_not_yours' USING ERRCODE = '42501',
      HINT = 'a service stands on its own shop''s schedules';
  END IF;
  IF v_service IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.vendor_services s
     WHERE s.vendor_service_id = v_service AND s.vendor_profile_id = NEW.vendor_profile_id
  ) THEN
    RAISE EXCEPTION 'card_not_yours' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.a_schedule_link_is_one_shops() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_schedule_link_is_one_shops ON public.vendor_schedule_pool_categories;
CREATE TRIGGER a_schedule_link_is_one_shops
  BEFORE INSERT OR UPDATE OF pool_id, vendor_profile_id ON public.vendor_schedule_pool_categories
  FOR EACH ROW EXECUTE FUNCTION public.a_schedule_link_is_one_shops();

DROP TRIGGER IF EXISTS a_schedule_link_is_one_shops ON public.vendor_schedule_calendar_services;
CREATE TRIGGER a_schedule_link_is_one_shops
  BEFORE INSERT OR UPDATE OF pool_id, vendor_profile_id, vendor_service_id ON public.vendor_schedule_calendar_services
  FOR EACH ROW EXECUTE FUNCTION public.a_schedule_link_is_one_shops();

-- 2 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- `p_changes` holds the settings to change, by their column's name. One that is absent stays. True = the row was
-- written; a person who is neither the owner nor a Shop Manager of that shop gets false and nothing changes.
CREATE OR REPLACE FUNCTION public.set_shop_booking_rules(p_vendor_profile_id uuid, p_changes jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_vendor_profile_id IS NULL OR jsonb_typeof(p_changes) IS DISTINCT FROM 'object' OR p_changes = '{}'::jsonb THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_changes) k
     WHERE k NOT IN ('booking_min_days', 'booking_max_months', 'waitlist_enabled', 'max_waitlist_acceptances')
  ) THEN
    RAISE EXCEPTION 'set_shop_booking_rules: that setting is not written here' USING ERRCODE = '22023';
  END IF;

  UPDATE public.vendor_profiles vp
     SET booking_min_days = CASE WHEN p_changes ? 'booking_min_days' THEN (p_changes ->> 'booking_min_days')::integer ELSE vp.booking_min_days END,
         booking_max_months = CASE WHEN p_changes ? 'booking_max_months' THEN (p_changes ->> 'booking_max_months')::integer ELSE vp.booking_max_months END,
         waitlist_enabled = CASE WHEN p_changes ? 'waitlist_enabled' THEN (p_changes ->> 'waitlist_enabled')::boolean ELSE vp.waitlist_enabled END,
         max_waitlist_acceptances = CASE WHEN p_changes ? 'max_waitlist_acceptances' THEN (p_changes ->> 'max_waitlist_acceptances')::integer ELSE vp.max_waitlist_acceptances END
   WHERE vp.vendor_profile_id = p_vendor_profile_id
     AND (vp.user_id = auth.uid() OR vp.vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_shop_booking_rules(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_shop_booking_rules(uuid, jsonb) TO authenticated, service_role;

-- 3 ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.a_waiting_place_keeps_what_is_the_shops()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- The server and Setnayan write the whole row; a person's own session writes what follows.
  IF current_user NOT IN ('authenticated', 'anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.status := 'pending';
    NEW.accepted_at := NULL;
    NEW.notified_at := NULL;
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  NEW.waitlist_id := OLD.waitlist_id;
  NEW.vendor_profile_id := OLD.vendor_profile_id;
  NEW.user_id := OLD.user_id;
  IF NEW.requested_date IS DISTINCT FROM OLD.requested_date OR (OLD.status = 'cancelled' AND NEW.status = 'pending') THEN
    -- Another day, or back after leaving: a new place, at the end of the line.
    NEW.status := 'pending';
    NEW.accepted_at := NULL;
    NEW.notified_at := NULL;
    NEW.created_at := now();
  ELSE
    -- The same place: it is left, or it stays as it stands.
    IF NEW.status IS DISTINCT FROM 'cancelled' THEN
      NEW.status := OLD.status;
    END IF;
    NEW.accepted_at := OLD.accepted_at;
    NEW.notified_at := OLD.notified_at;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.a_waiting_place_keeps_what_is_the_shops() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_waiting_place_keeps_what_is_the_shops ON public.vendor_date_waitlist;
CREATE TRIGGER a_waiting_place_keeps_what_is_the_shops
  BEFORE INSERT OR UPDATE ON public.vendor_date_waitlist
  FOR EACH ROW EXECUTE FUNCTION public.a_waiting_place_keeps_what_is_the_shops();
