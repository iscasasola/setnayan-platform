-- LEAVING A SHOP ENDS THE EVENT-DAY ACCESS THAT SHOP GAVE.
--
-- A shop gives a person its event day in two ways: the switch beside a teammate (vendor_event_access_grants) and the
-- crew QR it allows (vendor_crew_passes). Both are the shop's to give, so both end with the person's place on the
-- shop's team, in the same step, whichever way the place ends (removed, voted off, or taken off by themselves).
--
--   * Only rows of THAT shop for THAT person. Another shop's rows, and anything the hosts gave, are not touched.
--   * The rows stay (revoked_at / status 'removed'): it is the record of who had the day. Coming back to the team does
--     not switch the days on again; the shop does, event by event.
--   * A seat PAUSED BY THE PLAN (paused_by_plan_at) is not leaving: it comes back by itself, so its days stay as they
--     are. A paused seat that is then removed, or switched off for good, has left like any other.
--   * Rows that already exist are not changed here.
CREATE OR REPLACE FUNCTION public.tg_vendor_team_members_end_event_day()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.vendor_event_access_grants
     SET revoked_at = NOW()
   WHERE vendor_profile_id = OLD.vendor_profile_id
     AND grantee_user_id = OLD.user_id
     AND revoked_at IS NULL;
  UPDATE public.vendor_crew_passes
     SET status = 'removed'
   WHERE vendor_profile_id = OLD.vendor_profile_id
     AND crew_user_id = OLD.user_id
     AND status = 'allowed';
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_vendor_team_members_end_event_day() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.tg_vendor_team_members_end_event_day() IS
  'When a person leaves a shop''s team, ends the event-day access that shop gave them (its live grants and allowed crew passes). Never another shop''s, never the hosts''. A plan pause is not leaving. Migration 20271406271849.';

DROP TRIGGER IF EXISTS vendor_team_members_end_event_day_on_delete ON public.vendor_team_members;
CREATE TRIGGER vendor_team_members_end_event_day_on_delete
  AFTER DELETE ON public.vendor_team_members
  FOR EACH ROW EXECUTE FUNCTION public.tg_vendor_team_members_end_event_day();

DROP TRIGGER IF EXISTS vendor_team_members_end_event_day_on_change ON public.vendor_team_members;
CREATE TRIGGER vendor_team_members_end_event_day_on_change
  AFTER UPDATE OF deactivated_at, paused_by_plan_at, user_id, vendor_profile_id ON public.vendor_team_members
  FOR EACH ROW
  WHEN (
    OLD.user_id IS DISTINCT FROM NEW.user_id
    OR OLD.vendor_profile_id IS DISTINCT FROM NEW.vendor_profile_id
    -- Off for good now, and it was not before: an active seat switched off, or a paused seat whose pause mark goes.
    OR (NEW.deactivated_at IS NOT NULL AND NEW.paused_by_plan_at IS NULL
        AND (OLD.deactivated_at IS NULL OR OLD.paused_by_plan_at IS NOT NULL))
  )
  EXECUTE FUNCTION public.tg_vendor_team_members_end_event_day();
