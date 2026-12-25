/*
  SAVED PLANS LEFT BEHIND BY A GUEST RISE ARE CORRECTED ONCE

  Owner, 25 Dec 2026: "Yes to all three", to "Old payment plans: run a one-time correction on plans that an earlier guest
  count increase left wrong." Landing this file changes saved payment plans.

  Until 20271395237883 a booked per-guest quote rose with the guest list and the payment plan saved at booking stayed at
  the old price. That is fixed for every rise since. This corrects, once, the bookings an earlier rise left behind.

  Corrected ONLY when all of these hold; every other one is left exactly as it is:
    · the shop's quote is accepted, is priced per guest, and the guest list has moved its price (`pax_followed_at`);
    · the booking is live and booked: not archived, not part of a package, not delivered or complete;
    · it has a saved plan that is not cleared, and that plan adds up to LESS than the agreed total.
  A plan above the total is never lowered here.

  Each one goes through `plan_follow_quote_for_booking`, the function a rise calls now: paid instalments keep their
  amounts, and the plan it replaced is kept in `replot_history`. If the corrected plan does not add up to the total, that
  booking is put back. One booking that fails never stops the others.

  Nobody is told: the table has only its two guards as triggers, and nothing listens to it. The couple reads the usual
  "Price changed · plan updated" when they open the plan. No total, quote, payment or fee is written.
  Safe to run again: a corrected plan adds up, so it is skipped.

  🔒 Deploy logs are public. It says counts only: never an id, a name, an amount or an error's own words.
  Guard: apps/web/tests/db/old-saved-plans-are-corrected-once.db.test.ts
*/
DO $correct$
DECLARE
  r           RECORD;
  v_total     NUMERIC;
  v_plan      RECORD;
  v_said      TEXT;
  n_looked    INTEGER := 0;
  n_corrected INTEGER := 0;
  n_archived  INTEGER := 0;
  n_package   INTEGER := 0;
  n_done      INTEGER := 0;
  n_unbooked  INTEGER := 0;
  n_unmoved   INTEGER := 0;
  n_no_plan   INTEGER := 0;
  n_cleared   INTEGER := 0;
  n_unpriced  INTEGER := 0;
  n_agrees    INTEGER := 0;
  n_above     INTEGER := 0;
  n_failed    INTEGER := 0;
BEGIN
  FOR r IN
    SELECT ev.vendor_id, ev.status::TEXT AS status, ev.archived_at, ev.package_role,
           q.payment_schedule -> 'installments' AS schedule,
           COALESCE(q.merge_snapshot, '{}'::jsonb) ? 'pax_followed_at' AS moved
      FROM public.vendor_proposals q
      JOIN public.event_vendors ev ON ev.event_id = q.event_id AND ev.marketplace_vendor_id = q.vendor_profile_id
     WHERE q.status = 'accepted' AND public.quote_follows_guest_list(q.line_items)
     ORDER BY ev.vendor_id
  LOOP
    n_looked := n_looked + 1;
    BEGIN
      IF r.archived_at IS NOT NULL THEN
        n_archived := n_archived + 1; CONTINUE;
      ELSIF r.package_role IS NOT NULL THEN
        n_package := n_package + 1; CONTINUE;
      ELSIF r.status IN ('delivered', 'complete') THEN
        n_done := n_done + 1; CONTINUE;
      ELSIF r.status NOT IN ('contracted', 'deposit_paid') THEN
        n_unbooked := n_unbooked + 1; CONTINUE;
      ELSIF NOT r.moved THEN
        n_unmoved := n_unmoved + 1; CONTINUE;
      END IF;

      SELECT p.cleared_at, jsonb_array_length(p.instances_json) AS parts,
             (SELECT COALESCE(SUM((e ->> 'amount_php')::NUMERIC), 0) FROM jsonb_array_elements(p.instances_json) e) AS php
        INTO v_plan
        FROM public.event_vendor_payment_plan p WHERE p.event_vendor_id = r.vendor_id
         FOR UPDATE;
      IF NOT FOUND OR v_plan.parts = 0 THEN
        n_no_plan := n_no_plan + 1; CONTINUE;
      ELSIF v_plan.cleared_at IS NOT NULL THEN
        n_cleared := n_cleared + 1; CONTINUE;
      END IF;

      -- The agreed total NOW, as every reader has it: the headline and the accepted changes.
      SELECT COALESCE(ev.total_cost_php, 0) + COALESCE((
               SELECT SUM(l.amount_php) FROM public.event_vendor_line_items l WHERE l.vendor_id = ev.vendor_id AND l.is_change_delta), 0)
        INTO v_total
        FROM public.event_vendors ev WHERE ev.vendor_id = r.vendor_id;
      IF v_total <= 0 THEN
        n_unpriced := n_unpriced + 1; CONTINUE;
      ELSIF abs(v_plan.php - v_total) < 0.005 THEN
        n_agrees := n_agrees + 1; CONTINUE;
      ELSIF v_plan.php > v_total THEN
        n_above := n_above + 1; CONTINUE;
      END IF;

      v_said := public.plan_follow_quote_for_booking(r.vendor_id, r.schedule, r.schedule);
      IF v_said IS DISTINCT FROM 'replotted' OR abs(v_total - (
           SELECT SUM((e ->> 'amount_php')::NUMERIC)
             FROM public.event_vendor_payment_plan p, jsonb_array_elements(p.instances_json) e
            WHERE p.event_vendor_id = r.vendor_id)) >= 0.005 THEN
        RAISE EXCEPTION 'not corrected'; -- caught below: this booking is put back
      END IF;
      n_corrected := n_corrected + 1;
    EXCEPTION WHEN OTHERS THEN
      n_failed := n_failed + 1; -- the error's own words may hold a value: never printed
    END;
  END LOOP;

  RAISE NOTICE 'saved plans after a guest rise: looked at %, corrected %, failed and left as they were %', n_looked, n_corrected, n_failed;
  RAISE NOTICE 'skipped: archived %, in a package %, delivered or complete %, not booked %, price never moved by the guest list %, no plan %, plan cleared %, no price %, plan already agrees %, plan above the total %',
    n_archived, n_package, n_done, n_unbooked, n_unmoved, n_no_plan, n_cleared, n_unpriced, n_agrees, n_above;
END;
$correct$;
