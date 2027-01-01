/*
  AN OPEN REPORT OPENS ITS OWN CHAT, WITH OR WITHOUT A BILL.

  The rule people read stays the rule: "Setnayan staff can read it only while a dispute about this booking is open."
  It found the booking through an order. A report can name its booking itself now (20271417500462), so the same three
  functions also accept the report's own event.

  THE CHAT OPENS ONLY while the report is open, ONLY for the shop it is about, ONLY for its own event. A report without a booking has no
  event of its own and changes nothing here. Settled or withdrawn, this closes at once. Who asks is checked as before.

  The third function opens nothing: it keeps a booking's files from being removed by whoever sent them. There a report
  counts in any state, as it already did through an order, because the proof of a report must outlive its decision.

  The first arm of each function is its last text, unchanged:
    admin_disputed_thread_ids      20271341658320
    chat_private_in_dispute        20271397536124
    chat_message_is_booking_file   20271342335343

  Idempotent.
*/

CREATE OR REPLACE FUNCTION public.admin_disputed_thread_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT t.thread_id
    FROM public.vendor_disputes d
    JOIN public.orders o       ON o.order_id = d.order_id
    JOIN public.chat_threads t ON t.event_id = o.event_id
                              AND t.vendor_profile_id = d.vendor_profile_id
   WHERE d.status = 'open'
     AND COALESCE(public.is_admin(), FALSE)
  UNION
  -- The report's own event.
  SELECT t.thread_id
    FROM public.vendor_disputes d
    JOIN public.chat_threads t ON t.event_id = d.event_id
                              AND t.vendor_profile_id = d.vendor_profile_id
   WHERE d.status = 'open'
     AND COALESCE(public.is_admin(), FALSE);
$function$;

CREATE OR REPLACE FUNCTION public.chat_private_in_dispute(p_event_id uuid, p_vendor_profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT p_event_id IS NOT NULL AND p_vendor_profile_id IS NOT NULL
     AND (COALESCE(auth.role(), 'server') NOT IN ('anon', 'authenticated') OR (SELECT public.is_admin()))
     AND (EXISTS (SELECT 1 FROM public.vendor_disputes d
                   JOIN public.orders o ON o.order_id = d.order_id
                  WHERE d.vendor_profile_id = p_vendor_profile_id
                    AND o.event_id = p_event_id
                    AND d.status = 'open')
       -- The report's own event.
       OR EXISTS (SELECT 1 FROM public.vendor_disputes d
                  WHERE d.vendor_profile_id = p_vendor_profile_id
                    AND d.event_id = p_event_id
                    AND d.status = 'open'));
$function$;

CREATE OR REPLACE FUNCTION public.chat_message_is_booking_file(p_message_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.chat_messages m
      LEFT JOIN public.chat_threads t ON t.thread_id = m.thread_id
     WHERE m.message_id = p_message_id
       AND (
            m.proposal_id IS NOT NULL
         OR m.appointment_id IS NOT NULL
         OR m.amendment_id IS NOT NULL
         OR m.offered_service_id IS NOT NULL
         OR EXISTS (SELECT 1 FROM public.chat_decision_messages dm WHERE dm.message_id = m.message_id)
         OR EXISTS (SELECT 1 FROM public.event_supplier_files f WHERE f.chat_message_id = m.message_id AND f.grp = 'booking')
         OR (m.attachment_r2_key IS NOT NULL AND (
                EXISTS (SELECT 1 FROM public.event_vendor_payments p WHERE p.proof_r2_key = m.attachment_r2_key)
             OR EXISTS (SELECT 1 FROM public.vendor_contracts c WHERE c.file_url = m.attachment_r2_key)))
         -- A booking between THIS couple and THIS chat's shop: an order with the shop on this event, a confirmed
         -- booking of the shop (event_vendors at contracted or later — the CONFIRMED statuses), or a dispute on it.
         OR EXISTS (SELECT 1 FROM public.orders o
                     WHERE o.event_id = t.event_id AND o.vendor_profile_id = t.vendor_profile_id)
         OR EXISTS (SELECT 1 FROM public.event_vendors ev
                     WHERE ev.event_id = t.event_id AND ev.linked_vendor_profile_id = t.vendor_profile_id
                       AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'))
         OR EXISTS (SELECT 1 FROM public.vendor_disputes d JOIN public.orders o ON o.order_id = d.order_id
                     WHERE d.vendor_profile_id = t.vendor_profile_id AND o.event_id = t.event_id)
         -- A report on the booking itself.
         OR EXISTS (SELECT 1 FROM public.vendor_disputes d
                     WHERE d.vendor_profile_id = t.vendor_profile_id AND d.event_id = t.event_id)
       )
  );
$function$;
