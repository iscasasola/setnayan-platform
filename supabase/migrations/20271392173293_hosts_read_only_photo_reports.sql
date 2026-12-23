-- Hosts read only the photo reports of their event.
--
-- user_reports_couple_read let an event's hosts read EVERY report naming their event, reporter_user_id included. A
-- one-to-one chat report (target_type 'user', lib/chat-actions.ts reportUser) names the event, so a supplier's report
-- about a host was readable by that host. So was a report of the event page itself ('event', lib/reports.ts).
--
-- Photo reports stay: they are the hosts' own gallery to moderate, and the only kind a host-session read asks for
-- (lib/event-memories.server.ts, target_type 'photo'). Every other reader is Setnayan's team or the service role. The
-- reporter still reads their own (user_reports_reporter_read). An allow-list, so a new report kind starts private.
DROP POLICY IF EXISTS user_reports_couple_read ON public.user_reports;
CREATE POLICY user_reports_couple_read ON public.user_reports
  FOR SELECT TO authenticated
  USING (target_type = 'photo' AND event_id IN (SELECT public.current_couple_event_ids()));
