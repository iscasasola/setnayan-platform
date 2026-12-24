-- 🪑 A RETURNING GUEST GETS THE SAME SEAT BACK (owner, 25 Dec 2026 Manila: "yes to all four small choices").
--
-- A decline frees the guest's seat (`free_seat_on_decline`) and the old seat was kept nowhere, so a guest who changed
-- their mind came back with none, even while their own chair stood empty.
--
--   1. The freed seat is remembered: one private row per guest, readable by nobody but these functions.
--   2. When the guest is coming again, whoever changes the reply (the guest, the host, an import), they sit back in the
--      SAME chair at the SAME table, only when the table is still there, the chair was not taken away, nobody sits in it,
--      and the table has room. Otherwise they stay unseated and the seat plan lists them as needing a seat.
--   3. Being seated anywhere forgets the old seat, so it can never move a guest later.
--
-- No other guest is ever moved: this only inserts, and only into a free chair. It never refuses a reply.
-- Re-runnable. Nothing in the app depends on it: before it is applied a returning guest is unseated, as today.

BEGIN;

CREATE TABLE IF NOT EXISTS public.guest_seat_before_decline (
  guest_id    UUID PRIMARY KEY REFERENCES public.guests(guest_id) ON DELETE CASCADE,
  event_id    UUID NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  table_id    UUID NOT NULL REFERENCES public.event_tables(table_id) ON DELETE CASCADE,
  seat_number INTEGER,
  locked      BOOLEAN NOT NULL DEFAULT false,
  placed_by   TEXT,
  placed_at   TIMESTAMPTZ,
  freed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_seat_before_decline_event_idx ON public.guest_seat_before_decline (event_id);
CREATE INDEX IF NOT EXISTS guest_seat_before_decline_table_idx ON public.guest_seat_before_decline (table_id);

-- No policy on purpose: only the SECURITY DEFINER functions below read or write it.
ALTER TABLE public.guest_seat_before_decline ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_seat_before_decline FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.guest_seat_before_decline IS
  'The seat a guest held when they declined, so the same seat can be given back if they say yes again. Private: no policy.';

-- ── the decline: today's rule word for word, and the freed seat is remembered ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.free_seat_on_decline()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- 🧍 A role holder who declined NAMING someone to stand in keeps the seat for them until the host links them
  -- (owner 2026-10-27: "until the host confirms … the seat stays hers"); a represented holder's seat is already
  -- the proxy's.
  IF NEW.proxy_named_by_guest IS NOT NULL OR NEW.represented_by_guest_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  -- Decline is a stronger signal than a manual seat lock, so a declined guest's
  -- seat is freed even if it was locked (owner: "decline auto removes them").
  WITH freed AS (
    DELETE FROM public.event_seat_assignments
      WHERE event_id = NEW.event_id
        AND guest_id = NEW.guest_id
    RETURNING guest_id, event_id, table_id, seat_number, locked, placed_by, placed_at
  )
  INSERT INTO public.guest_seat_before_decline AS kept
    (guest_id, event_id, table_id, seat_number, locked, placed_by, placed_at)
  SELECT guest_id, event_id, table_id, seat_number, locked, placed_by, placed_at FROM freed
  ON CONFLICT (guest_id) DO UPDATE
    SET event_id = EXCLUDED.event_id, table_id = EXCLUDED.table_id, seat_number = EXCLUDED.seat_number,
        locked = EXCLUDED.locked, placed_by = EXCLUDED.placed_by, placed_at = EXCLUDED.placed_at, freed_at = now();
  RETURN NEW;
END;
$$;

-- ── the yes: the same chair, if it is still free ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.seat_back_on_yes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  kept   public.guest_seat_before_decline%ROWTYPE;
  t      RECORD;
  v_room INTEGER;
BEGIN
  SELECT * INTO kept FROM public.guest_seat_before_decline WHERE guest_id = NEW.guest_id;
  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  -- Two returning guests cannot both read the last chair as free. The table row is held, never a guest's.
  SELECT capacity, COALESCE(removed_seats, '{}') AS removed INTO t
    FROM public.event_tables
   WHERE table_id = kept.table_id AND event_id = NEW.event_id
     FOR NO KEY UPDATE;

  IF FOUND
     AND NEW.represented_by_guest_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.event_seat_assignments WHERE event_id = NEW.event_id AND guest_id = NEW.guest_id)
     AND (kept.seat_number IS NULL
          OR (kept.seat_number >= 0 AND kept.seat_number < t.capacity AND NOT (kept.seat_number = ANY (t.removed))))
  THEN
    SELECT t.capacity
           - (SELECT count(DISTINCT s) FROM unnest(t.removed) AS s WHERE s >= 0 AND s < t.capacity)
           - (SELECT count(*) FROM public.event_seat_assignments WHERE event_id = NEW.event_id AND table_id = kept.table_id)
      INTO v_room;
    IF v_room > 0 THEN
      -- A taken chair (`event_seat_assignments_chair_uniq`) leaves the guest unseated; nobody is moved.
      INSERT INTO public.event_seat_assignments (event_id, table_id, guest_id, seat_number, locked, placed_by, placed_at)
      VALUES (NEW.event_id, kept.table_id, NEW.guest_id, kept.seat_number, kept.locked, kept.placed_by, kept.placed_at)
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  -- Asked once. A seat that was not free today does not appear by itself later.
  DELETE FROM public.guest_seat_before_decline WHERE guest_id = NEW.guest_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guests_seat_back_on_yes ON public.guests;
CREATE TRIGGER guests_seat_back_on_yes
  AFTER UPDATE OF rsvp_status ON public.guests
  FOR EACH ROW
  WHEN (NEW.rsvp_status = 'attending' AND OLD.rsvp_status IS DISTINCT FROM 'attending' AND NEW.deleted_at IS NULL)
  EXECUTE FUNCTION public.seat_back_on_yes();

-- ── seated anywhere: the old seat is forgotten ────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.a_seated_guest_has_no_old_seat()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.guest_seat_before_decline WHERE guest_id = NEW.guest_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS a_seated_guest_has_no_old_seat ON public.event_seat_assignments;
CREATE TRIGGER a_seated_guest_has_no_old_seat
  AFTER INSERT OR UPDATE OF guest_id ON public.event_seat_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.a_seated_guest_has_no_old_seat();

-- Trigger bodies only: nobody calls them.
REVOKE ALL ON FUNCTION public.seat_back_on_yes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.a_seated_guest_has_no_old_seat() FROM PUBLIC, anon, authenticated;

COMMIT;
