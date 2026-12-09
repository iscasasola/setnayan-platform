-- crew_qr_ends_with_the_day
-- Created via `pnpm migration:new`. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
--
-- 🕰 B5 (live walk, prod 9814061, 9 Dec 2026) — B1's twin, for the crew's phones.
--
-- A crew QR's end (`vendor_crew_codes.ends_at`, and every pass under it: `crew_pass_request`,
-- `current_vendor_crew_pass`, `crew_seat_by_guest_qr` all ask `NOW() < ends_at`) was derived as the MIDNIGHT after the
-- event's last day, Manila: `(v_last + 1)::timestamp AT TIME ZONE 'Asia/Manila'`. A reception past 00:00 lost every
-- crew phone mid-party, while the guests' Hub, the supplier's console and its scanner (B1 #8929) stay open on The Day
-- until 06:00.
--
-- It now ends exactly when The Day closes on the one event clock (`lib/event-clock.ts` → `theDayWindow` in
-- `lib/day-of-mode.ts`; `clockPartOpen(…, 'supplier_today')`): 06:00 (`THE_DAY_CLOSES_DEFAULT_MIN`) the morning after the
-- LAST day (`event_end_date`, else `event_date`), venue time. No new window. The zone is Manila, as before: the database
-- has no venue lookup, and Manila is the clock's own fallback zone (`VENUE_TZ_FALLBACK`). Nothing in the app stores a
-- couple's own closing hour today, so the default IS the window.
--
-- Also: a crew QR is never ISSUED dead. Making one (INSERT), or replacing its token (the printed one stops working), for
-- an event whose The Day has already closed is refused with a plain reason — the app says it
-- (`lib/crew-writes.ts`). Only those two writes are refused: any other update of an old row (the FK's own
-- `created_by → NULL` when an account is erased) still passes, and still re-derives the end.
--
-- Replaces ONLY `public.vendor_crew_codes_derive_end()` (migration 20271297483236); the trigger itself is unchanged.

CREATE OR REPLACE FUNCTION public.vendor_crew_codes_derive_end()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last DATE;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.vendor_profile_id IS DISTINCT FROM OLD.vendor_profile_id
                           OR NEW.event_id IS DISTINCT FROM OLD.event_id) THEN
    RAISE EXCEPTION 'a crew QR cannot be moved to another shop or event' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(e.event_end_date, e.event_date) INTO v_last
    FROM public.events e WHERE e.event_id = NEW.event_id;
  IF v_last IS NULL THEN
    RAISE EXCEPTION 'the event has no date yet — a crew pass needs a day to end on' USING ERRCODE = '22023';
  END IF;
  -- 🕰 The Day closes at 06:00 the morning after the last day, Manila (the one clock's window).
  NEW.ends_at := (((v_last + 1)::timestamp + interval '6 hours') AT TIME ZONE 'Asia/Manila');
  -- A code made, or a token replaced, after The Day closed would let nobody in: refused, said plainly.
  IF NEW.ends_at <= NOW() AND (TG_OP = 'INSERT' OR NEW.token IS DISTINCT FROM OLD.token) THEN
    RAISE EXCEPTION 'the event''s day is over — a crew QR made now would let nobody in' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSE
    -- Who issued it never changes — except to NULL, which is the FK's own ON DELETE SET NULL when that account is
    -- erased (forcing OLD back here would make the account undeletable).
    IF NEW.created_by IS NOT NULL AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      NEW.created_by := OLD.created_by;
    END IF;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END $$;

-- A trigger function is not a door: nobody calls it (a trigger needs no EXECUTE to fire).
REVOKE ALL ON FUNCTION public.vendor_crew_codes_derive_end() FROM PUBLIC, anon, authenticated;

-- The codes already made for an event still ahead (or still inside the six hours the old rule cut off) move to the new
-- end: a no-op UPDATE fires the trigger above, which re-derives `ends_at`. Codes of events long over are left alone.
-- Idempotent: a second run derives the same value.
UPDATE public.vendor_crew_codes
   SET ends_at = ends_at
 WHERE ends_at > NOW() - interval '6 hours';
