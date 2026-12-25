-- hub_and_mood_board_can_be_off
-- A host can set the Hub and the Mood Board to Off for a helper or a supplier, and Off closes the rows behind them.
--   · A supplier's seat: a part is open only when it is set (20271403505218). The Mood Board's rows now follow that.
--   · A helper: the Hub or the Mood Board is closed when a host pressed Off, which the switch saves in `hosts_off`.
--     A part with no level closes nothing by itself.
-- The booked coordinator and the hosts are where they were.

CREATE OR REPLACE FUNCTION public.seat_closed_event_ids(p_area text)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND public.seat_is_a_suppliers(m.event_id, m.user_id)
     AND (p_area IS NULL OR public.moderator_area_level(m.event_id, p_area) IS NULL)
  UNION ALL
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE p_area IN ('invitations', 'mood_board')
     AND m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND m.role_subtype IN ('viewer', 'family_helper')
     AND (m.permissions_json -> 'hosts_off') ? p_area
     AND COALESCE(m.permissions_json -> 'areas' ->> p_area, '') = ''
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple');
$function$;

DROP POLICY IF EXISTS pt_read_event_inspiration_assets ON public.event_inspiration_assets;
CREATE POLICY pt_read_event_inspiration_assets ON public.event_inspiration_assets
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('mood_board')));

-- A shop always reads what it was asked to sign off, and what it suggested itself.
DROP POLICY IF EXISTS pt_read_moodboard_part_finalizations ON public.moodboard_part_finalizations;
CREATE POLICY pt_read_moodboard_part_finalizations ON public.moodboard_part_finalizations
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('mood_board'))
         OR vendor_id IN (SELECT public.current_vendor_event_vendor_ids()));
