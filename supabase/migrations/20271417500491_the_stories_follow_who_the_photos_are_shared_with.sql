-- The guests' stories, Memory lane's photos and its screens are read by whom the photos and videos part is open to, as
-- the pages ask it. A helper's seat with no answer for that part reads none of them in its own session, except the
-- notes that person wrote as a guest, in every state (`current_user_guest_ids`). Hosts, coordinators and suppliers'
-- seats read as before (their rules are `seat_closed_event_ids`).

CREATE OR REPLACE FUNCTION public.photos_not_shared_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND m.role_subtype IN ('viewer', 'family_helper')
     AND public.moderator_area_level(m.event_id, 'photos') IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple');
$$;

COMMENT ON FUNCTION public.photos_not_shared_event_ids() IS
  'The events where the signed-in person holds a helper''s seat the photos and videos part was never opened to.';

REVOKE ALL ON FUNCTION public.photos_not_shared_event_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.photos_not_shared_event_ids() FROM anon;
GRANT EXECUTE ON FUNCTION public.photos_not_shared_event_ids() TO authenticated, service_role;

-- One rule for reading and writing where a seat may write too; the wall's own list is only read.
DROP POLICY IF EXISTS ph_open_photo_messages ON public.photo_messages;
CREATE POLICY ph_open_photo_messages ON public.photo_messages AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.photos_not_shared_event_ids()))
         OR guest_id IN (SELECT public.current_user_guest_ids()))
  WITH CHECK (NOT (event_id IN (SELECT public.photos_not_shared_event_ids())));

DROP POLICY IF EXISTS ph_read_wall_feed ON public.wall_feed;
CREATE POLICY ph_read_wall_feed ON public.wall_feed AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT (event_id IN (SELECT public.photos_not_shared_event_ids())));

DROP POLICY IF EXISTS ph_open_wall_display_sessions ON public.wall_display_sessions;
CREATE POLICY ph_open_wall_display_sessions ON public.wall_display_sessions AS RESTRICTIVE FOR ALL TO authenticated
  USING (NOT (event_id IN (SELECT public.photos_not_shared_event_ids())));
