-- What a sign-in reminder has already told, and to whom (lib/ghosting.ts).
-- Two small lists the server alone reads and writes. A row is written BEFORE the alert or the email goes out (the
-- primary key lets one page win) and taken out again when it could not be sent.

BEGIN;

-- One waiting inquiry, told once to one person on one side.
CREATE TABLE IF NOT EXISTS public.waiting_inquiry_told (
  thread_id uuid NOT NULL REFERENCES public.chat_threads(thread_id) ON DELETE CASCADE,
  user_id   uuid NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  side      text NOT NULL CHECK (side IN ('host', 'shop')),
  told_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id, user_id, side)
);
CREATE INDEX IF NOT EXISTS waiting_inquiry_told_user_idx ON public.waiting_inquiry_told (user_id);

-- The "booking in 7 days" email, sent once per booked shop, event and day. A moved day is a new row.
CREATE TABLE IF NOT EXISTS public.booking_week_email_told (
  vendor_profile_id uuid NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  event_id          uuid NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  event_date        date NOT NULL,
  told_at           timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (vendor_profile_id, event_id, event_date)
);
CREATE INDEX IF NOT EXISTS booking_week_email_told_event_idx ON public.booking_week_email_told (event_id);

ALTER TABLE public.waiting_inquiry_told ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_week_email_told ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.waiting_inquiry_told, public.booking_week_email_told FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.waiting_inquiry_told, public.booking_week_email_told TO service_role;

-- An inquiry that stops waiting is forgotten, so one that waits again is told again. Waiting = still pending and not
-- withdrawn (a withdrawn inquiry keeps 'pending' beside its archived_at).
CREATE OR REPLACE FUNCTION public.tg_waiting_inquiry_told_forget()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.waiting_inquiry_told WHERE thread_id = NEW.thread_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_waiting_inquiry_told_forget() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS chat_threads_forget_waiting_told ON public.chat_threads;
CREATE TRIGGER chat_threads_forget_waiting_told
  AFTER UPDATE OF inquiry_status, archived_at ON public.chat_threads
  FOR EACH ROW
  WHEN (OLD.inquiry_status = 'pending' AND OLD.archived_at IS NULL
        AND NOT (NEW.inquiry_status = 'pending' AND NEW.archived_at IS NULL))
  EXECUTE FUNCTION public.tg_waiting_inquiry_told_forget();

-- What people were already told: an inquiry still waiting now, that had waited 48 hours when an alert of its side
-- reached this person. Written so nobody is told again after this change.
INSERT INTO public.waiting_inquiry_told (thread_id, user_id, side, told_at)
SELECT t.thread_id, m.user_id, 'host', max(n.created_at)
  FROM public.chat_threads t
  JOIN public.event_members m ON m.event_id = t.event_id AND m.member_type = 'couple'
  JOIN public.notifications n ON n.user_id = m.user_id AND n.type = 'inquiry_no_response'
                             AND n.created_at >= t.created_at + interval '48 hours'
 WHERE t.inquiry_status = 'pending' AND t.kind = 'supplier' AND t.archived_at IS NULL
 GROUP BY t.thread_id, m.user_id
UNION ALL
SELECT t.thread_id, v.user_id, 'shop', max(n.created_at)
  FROM public.chat_threads t
  JOIN public.vendor_profiles v ON v.vendor_profile_id = t.vendor_profile_id
  JOIN public.notifications n ON n.user_id = v.user_id AND n.type = 'inquiry_awaiting_reply'
                             AND n.created_at >= t.created_at + interval '48 hours'
 WHERE t.inquiry_status = 'pending' AND t.kind = 'supplier' AND t.archived_at IS NULL
 GROUP BY t.thread_id, v.user_id
ON CONFLICT DO NOTHING;

COMMIT;
