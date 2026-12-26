-- THE HOSTS KEEP THEIR PAPERWORK AND THEIR SPECIAL DATES.
--
-- The four rules of each table asked for a seat on the event (`event_moderators`). A host is a member of the event
-- (`event_members`, 'couple') and may have no seat, so the rules now admit the event's hosts beside the seats they
-- already admit. Nothing else changes: the rules that close both to a seat (`lh_ro_*`, `pt_read_*`) stand.
--
-- Idempotent: ALTER POLICY states the whole rule.

ALTER POLICY event_paperwork_host_select ON public.event_paperwork
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.removed_at IS NULL)
  );

ALTER POLICY event_paperwork_host_insert ON public.event_paperwork
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.removed_at IS NULL)
  );

ALTER POLICY event_paperwork_host_update ON public.event_paperwork
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.removed_at IS NULL)
  )
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.removed_at IS NULL)
  );

ALTER POLICY event_paperwork_host_delete ON public.event_paperwork
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.removed_at IS NULL)
  );

-- The special dates of "Set your date".

ALTER POLICY event_meaningful_dates_host_read ON public.event_meaningful_dates
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
  );

ALTER POLICY event_meaningful_dates_host_insert ON public.event_meaningful_dates
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
  );

ALTER POLICY event_meaningful_dates_host_update ON public.event_meaningful_dates
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
  )
  WITH CHECK (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
  );

ALTER POLICY event_meaningful_dates_host_delete ON public.event_meaningful_dates
  USING (
    event_id IN (SELECT public.current_couple_event_ids())
    OR event_id IN (SELECT m.event_id FROM public.event_moderators m WHERE m.user_id = (SELECT auth.uid()) AND m.accepted_at IS NOT NULL AND m.removed_at IS NULL)
  );
