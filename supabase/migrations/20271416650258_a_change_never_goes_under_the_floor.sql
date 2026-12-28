-- a change never goes under the floor
--
-- Owner, 8 Nov 2026: once a payment is confirmed, the paid quotation is the minimum; before one the price moves freely.
-- Migration 20271332041210 holds that for a new quote and for a settled change line. A change order was looked at only
-- when its line was written, and nothing was said when it was asked. Now:
--   1 · one internal function answers what is agreed now and the lowest the agreed total may become:
--         before a confirmed payment → zero;
--         after one                  → the booked price, or the accepted quotation when that is higher and still what was
--                                      agreed last (not for a package, and not once a later deal was made in the chat).
--   2 · asking (a new row in vendor_change_orders, from either side) is refused under it.
--   3 · accepting is refused under it, counted again at that moment with every accepted change. Declining and withdrawing
--       are untouched, so an open ask can always be closed.
--   4 · the form reads the same numbers through a gated reader.
--
-- Nothing already accepted is changed or recalculated. The trigger on the change lines stays as it is. Idempotent.

BEGIN;

-- ── 1 · What is agreed now, and the lowest it may become (centavos) ──────────
CREATE OR REPLACE FUNCTION public.change_floor_of(p_event_vendor_id UUID)
RETURNS TABLE (agreed_centavos BIGINT, lowest_centavos BIGINT, is_paid BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT m.base + m.changes,
         CASE WHEN m.paid THEN LEAST(m.base + m.changes, GREATEST(m.base, COALESCE(m.quoted, 0))) ELSE 0 END,
         m.paid
    FROM (
      -- The hosts' own lines are the price only for a supplier they typed; a shop with no total has none agreed yet.
      SELECT round(CASE WHEN COALESCE(ev.total_cost_php, 0) > 0 THEN ev.total_cost_php
                        WHEN ev.marketplace_vendor_id IS NULL THEN COALESCE(l.breakdown, 0)
                        ELSE 0 END * 100)::BIGINT AS base,
             round(COALESCE(l.changes, 0) * 100)::BIGINT AS changes,
             EXISTS (SELECT 1 FROM public.event_vendor_payments p
                      WHERE p.vendor_id = ev.vendor_id
                        AND p.vendor_confirmed_at IS NOT NULL
                        AND p.payment_refused_at IS NULL) AS paid,
             CASE WHEN ev.package_role IS NULL AND ev.archived_at IS NULL
                   AND NOT EXISTS (
                     SELECT 1 FROM public.chat_threads t
                      WHERE t.event_id = ev.event_id
                        AND t.vendor_profile_id = ev.marketplace_vendor_id
                        AND t.locked_at > (SELECT MAX(vp.resolved_at) FROM public.vendor_proposals vp
                                            WHERE vp.event_id = ev.event_id
                                              AND vp.vendor_profile_id = ev.marketplace_vendor_id
                                              AND vp.status IN ('accepted', 'superseded')))
                  THEN public.quote_floor_of(ev.event_id, ev.marketplace_vendor_id) END AS quoted
        FROM public.event_vendors ev
        LEFT JOIN LATERAL (
          SELECT SUM(li.amount_php) FILTER (WHERE li.is_change_delta) AS changes,
                 SUM(li.amount_php) FILTER (WHERE NOT li.is_change_delta) AS breakdown
            FROM public.event_vendor_line_items li
           WHERE li.vendor_id = ev.vendor_id) l ON TRUE
       WHERE ev.vendor_id = p_event_vendor_id
    ) m;
$$;
REVOKE ALL ON FUNCTION public.change_floor_of(UUID) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.change_floor_of(UUID) IS
  'Internal: what a booking is agreed at now and the lowest its agreed total may become through a change (centavos). Zero before a confirmed payment; after one, the booked price, or the accepted quotation when that is higher and still the last thing agreed. The gated reader is lowest_total_after_a_change().';

-- ── 2 · Asking ───────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.tg_a_change_asks_above_the_floor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER  -- reads the floor, which no session may ask for itself
SET search_path = public, pg_temp
AS $$
DECLARE
  m RECORD;
BEGIN
  IF NEW.status <> 'proposed' OR NEW.delta_amount_php >= 0 THEN
    RETURN NEW;
  END IF;
  -- This runs before the row rules. Somebody outside the booking gets their answer from those, and learns nothing here.
  IF auth.uid() IS NOT NULL
     AND NOT COALESCE(public.is_admin(), FALSE)
     AND NOT EXISTS (
       SELECT 1 FROM public.event_vendors ev
        WHERE ev.vendor_id = NEW.event_vendor_id
          AND (ev.event_id IN (SELECT public.current_couple_event_ids())
               OR ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids()))) THEN
    RETURN NEW;
  END IF;
  SELECT * INTO m FROM public.change_floor_of(NEW.event_vendor_id);
  IF FOUND AND m.agreed_centavos + round(NEW.delta_amount_php * 100)::BIGINT < m.lowest_centavos THEN
    IF m.is_paid THEN
      RAISE EXCEPTION 'vendor_change_orders: CHANGE_BELOW_PAID_FLOOR' USING ERRCODE = '23514';
    END IF;
    RAISE EXCEPTION 'vendor_change_orders: CHANGE_BELOW_ZERO' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tg_a_change_asks_above_the_floor() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_change_asks_above_the_floor ON public.vendor_change_orders;
CREATE TRIGGER a_change_asks_above_the_floor
  BEFORE INSERT ON public.vendor_change_orders
  FOR EACH ROW EXECUTE FUNCTION public.tg_a_change_asks_above_the_floor();

-- ── 3 · Accepting ────────────────────────────────────────────────────────────
-- After the ownership and "already answered" checks, before the line is written. The booking row is held first, so two
-- changes accepted at the same moment are counted one after the other.
DO $do$
DECLARE
  def TEXT;
  was TEXT := 'v_label := CASE';
BEGIN
  def := pg_catalog.pg_get_functiondef('public.accept_change_order(uuid)'::regprocedure);
  IF position('CHANGE_BELOW_ZERO' IN def) = 0 THEN
    IF (length(def) - length(replace(def, was, ''))) / length(was) <> 1 THEN
      RAISE EXCEPTION 'accept_change_order does not read as expected';
    END IF;
    EXECUTE replace(def, was, $new$-- A change never brings the total under the floor (change_floor_of), counted with every change accepted so far.
  PERFORM 1 FROM public.event_vendors WHERE vendor_id = v_event_vendor_id FOR UPDATE;
  IF v_delta < 0 THEN
    IF EXISTS (SELECT 1 FROM public.change_floor_of(v_event_vendor_id) m
                WHERE m.is_paid AND m.agreed_centavos + round(v_delta * 100)::BIGINT < m.lowest_centavos) THEN
      RAISE EXCEPTION 'accept_change_order: CHANGE_BELOW_PAID_FLOOR' USING ERRCODE = '23514';
    ELSIF EXISTS (SELECT 1 FROM public.change_floor_of(v_event_vendor_id) m
                WHERE NOT m.is_paid AND m.agreed_centavos + round(v_delta * 100)::BIGINT < m.lowest_centavos) THEN
      RAISE EXCEPTION 'accept_change_order: CHANGE_BELOW_ZERO' USING ERRCODE = '23514';
    END IF;
  END IF;

  $new$ || was);
  END IF;
END $do$;

-- ── 4 · The form's reader ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.lowest_total_after_a_change(p_event_vendor_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object('agreed_centavos', m.agreed_centavos, 'lowest_centavos', m.lowest_centavos, 'is_paid', m.is_paid)
    FROM public.event_vendors ev
    CROSS JOIN LATERAL public.change_floor_of(ev.vendor_id) m
   WHERE ev.vendor_id = p_event_vendor_id
     AND (ev.event_id IN (SELECT public.current_couple_or_coordinator_event_ids())
          OR ev.marketplace_vendor_id IN (SELECT public.current_vendor_profile_ids())
          OR (SELECT public.is_admin()))
     AND NOT (SELECT public.chat_money_hidden(ev.event_id, ev.marketplace_vendor_id));
$$;
REVOKE ALL ON FUNCTION public.lowest_total_after_a_change(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lowest_total_after_a_change(UUID) TO authenticated;
COMMENT ON FUNCTION public.lowest_total_after_a_change(UUID) IS
  'What a booking is agreed at now and the lowest its total may become through a change (centavos), for the change form. NULL for anybody but the hosts, their coordinators and the shop, and for a reader whose amounts are withheld.';

COMMIT;
