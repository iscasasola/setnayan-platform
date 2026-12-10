-- ============================================================================
-- 20271384371144_reviews_disputes_and_delivered_need_their_own_side.sql
--
-- Three database rules tightened (security register, 11 Dec 2026: H8, H9, H11).
-- Every legitimate writer was traced before each change; the db test
-- `apps/web/tests/db/reviews-disputes-and-delivered-are-held-in-sql.db.test.ts`
-- proves both the refusal and the shipped path.
--
-- 1 · vendor_reviews — each side writes only its own part.
--     vendor_reviews_vendor_reply (UPDATE, the shop owner) has no column list, and
--     lock_vendor_reply (20270318916505) pins only the reply once it is set. New
--     BEFORE UPDATE guard, for a browser role (current_user anon / authenticated):
--       · the shop side (any caller who is not the review's couple_user_id) may
--         change only vendor_reply and vendor_reply_at (updated_at and
--         proof_at_delete are stamped by their own triggers);
--       · the review's author keeps editing the rating and words, but not which
--         shop or event the review is about, who wrote it, or voided_by_fraud.
--     The app's one browser write is submitVendorReply (lib/reviews.ts:
--     `.update({ vendor_reply })`); the fraud void runs as the service role.
--     Named to fire FIRST among the table's BEFORE UPDATE triggers, so it sees
--     the row as the caller sent it.
--
-- 2 · vendor_disputes — a browser insert is a report, never a ruling.
--     vendor_disputes_self_insert checks only opened_by_user_id, and the column
--     guard on this table is BEFORE UPDATE only. Every app insert uses the service
--     role (review/actions.ts openCompletionDispute, admin/completions). New
--     BEFORE INSERT guard, for a browser role only: status is 'open',
--     counts_toward_demotion FALSE, the resolution and contest columns empty,
--     created_at now(); and the row must name an order of the caller's that is
--     for that same shop (orders.user_id = caller, orders.vendor_profile_id =
--     the dispute's shop). A payout (the shop's own money) is never named.
--
-- 3 · Host reviews and a couple-set 'delivered' need the supplier's part.
--     The couple writes event_vendors (event_vendors_couple_write). Since
--     20271349022603 a shop row is never born delivered/complete and never set
--     complete by the couple, but an UPDATE to 'delivered' was left open
--     (acknowledgeHandover's follow-up writes it), and host_review_booking_is_complete
--     also passes on the event date alone.
--     "The supplier took part" on a booking with a shop means one of: the shop
--     answered the lock with a yes (lock_agreed_at), the booking came from the
--     shop's own flow (source vendor_invite / vendor_locked_qr / reuse_accept),
--     the shop marked the service complete (service_marked_complete_at, and the
--     couple's confirm that only follows it), a handover from the shop exists,
--     or the couple accepted a quote the shop sent. Each of those is written by
--     the shop or by a definer path; none by the couple's own session.
--       · NEW guard: a browser role moves a shop row INTO 'delivered' only when
--         the supplier took part, or the caller is on the shop's team.
--       · host_review_booking_is_complete — the "30 days after the event date"
--         branch counts for a shop row only when the supplier took part; and
--         the email-match branch (a booking typed by hand) applies only when the
--         event has no shop row for that shop, so a hand-typed row cannot lend
--         a shop row its completion. The other branches are 20271316933967
--         verbatim; its grants are kept (CREATE OR REPLACE).
--     A 'delivered' written before this migration keeps its meaning (no data is
--     changed).
--
-- ⚠ DO NOT APPLY THIS DIRECTLY TO PRODUCTION. `deploy-prod.yml` runs
-- `supabase db push --include-all --yes` on merge.
-- ============================================================================

BEGIN;

-- ── 1 · vendor_reviews: each side writes only its own part ──────────────────
CREATE OR REPLACE FUNCTION public.vendor_reviews_each_side_writes_its_own_part()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  supplier_part CONSTANT TEXT[] := ARRAY['vendor_reply', 'vendor_reply_at', 'updated_at', 'proof_at_delete'];
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF OLD.couple_user_id IS NOT NULL AND OLD.couple_user_id = auth.uid() THEN
    -- The review's author: the words and stars are theirs; what the review is ABOUT is not.
    IF NEW.vendor_profile_id IS DISTINCT FROM OLD.vendor_profile_id
       OR NEW.event_id IS DISTINCT FROM OLD.event_id
       OR NEW.couple_user_id IS DISTINCT FROM OLD.couple_user_id
       OR NEW.voided_by_fraud IS DISTINCT FROM OLD.voided_by_fraud THEN
      RAISE EXCEPTION 'a review keeps its shop, its event, its author and its fraud mark'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- The shop side: the reply and its stamp only.
  IF (to_jsonb(NEW) - supplier_part) IS DISTINCT FROM (to_jsonb(OLD) - supplier_part) THEN
    RAISE EXCEPTION 'a supplier writes only its reply to a review'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.vendor_reviews_each_side_writes_its_own_part() IS
  'BEFORE UPDATE on vendor_reviews (20271384371144). For a browser role (current_user anon / authenticated) only: the '
  'review''s author may not change vendor_profile_id, event_id, couple_user_id or voided_by_fraud; anyone else (the '
  'shop, through vendor_reviews_vendor_reply) may change only vendor_reply and vendor_reply_at. The service role and '
  'definer functions pass. Non-DEFINER on purpose: inside a DEFINER function current_user is the owner.';

REVOKE ALL ON FUNCTION public.vendor_reviews_each_side_writes_its_own_part() FROM PUBLIC, anon, authenticated;

-- "vendor_reviews_a_…" sorts before every other BEFORE UPDATE trigger on the table, so this sees the caller's row.
DROP TRIGGER IF EXISTS vendor_reviews_a_each_side_writes_its_own_part ON public.vendor_reviews;
CREATE TRIGGER vendor_reviews_a_each_side_writes_its_own_part
  BEFORE UPDATE ON public.vendor_reviews
  FOR EACH ROW EXECUTE FUNCTION public.vendor_reviews_each_side_writes_its_own_part();

-- ── 2 · vendor_disputes: a browser insert is a report, never a ruling ───────
CREATE OR REPLACE FUNCTION public.vendor_disputes_a_browser_insert_is_a_report()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.payout_id IS NOT NULL
     OR NEW.order_id IS NULL
     OR NOT EXISTS (
       SELECT 1
         FROM public.orders o
        WHERE o.order_id = NEW.order_id
          AND o.user_id = auth.uid()
          AND o.vendor_profile_id = NEW.vendor_profile_id
     ) THEN
    RAISE EXCEPTION 'a dispute names one of your own orders with this supplier'
      USING ERRCODE = '42501';
  END IF;

  NEW.status                 := 'open';
  NEW.counts_toward_demotion := FALSE;
  NEW.resolved_at            := NULL;
  NEW.resolution_notes       := NULL;
  NEW.vendor_contest         := NULL;
  NEW.vendor_contested_at    := NULL;
  NEW.created_at             := now();
  NEW.updated_at             := now();
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.vendor_disputes_a_browser_insert_is_a_report() IS
  'BEFORE INSERT on vendor_disputes (20271384371144). For a browser role (current_user anon / authenticated) only: the row '
  'must name an order of the caller''s for the same shop (never a payout), and lands open, not counted toward demotion, '
  'with no resolution or contest. Every app writer uses the service role and passes. Non-DEFINER on purpose.';

REVOKE ALL ON FUNCTION public.vendor_disputes_a_browser_insert_is_a_report() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vendor_disputes_a_browser_insert_is_a_report ON public.vendor_disputes;
CREATE TRIGGER vendor_disputes_a_browser_insert_is_a_report
  BEFORE INSERT ON public.vendor_disputes
  FOR EACH ROW EXECUTE FUNCTION public.vendor_disputes_a_browser_insert_is_a_report();

-- ── 3a · a couple-set 'delivered' on a shop row needs the supplier's part ───
CREATE OR REPLACE FUNCTION public.guard_event_vendor_delivered_needs_the_supplier()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $guard$
DECLARE
  v_shop UUID := COALESCE(NEW.linked_vendor_profile_id, NEW.marketplace_vendor_id);
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF v_shop IS NULL
     OR NEW.status IS DISTINCT FROM 'delivered'
     OR OLD.status IS NOT DISTINCT FROM 'delivered' THEN
    RETURN NEW;
  END IF;

  -- The shop's own team marking its booking delivered is the supplier's word.
  IF v_shop IN (SELECT public.current_vendor_ids()) THEN
    RETURN NEW;
  END IF;

  -- ⚠ Keep in step with the same list in host_review_booking_is_complete below.
  IF NEW.lock_agreed_at IS NOT NULL
     OR NEW.source IN ('vendor_invite', 'vendor_locked_qr', 'reuse_accept')
     OR NEW.service_marked_complete_at IS NOT NULL
     OR NEW.completion_status IN ('confirmed', 'auto_confirmed')
     OR EXISTS (SELECT 1 FROM public.booking_handovers bh WHERE bh.event_vendor_id = NEW.vendor_id)
     OR EXISTS (SELECT 1 FROM public.vendor_proposals vpr
                 WHERE vpr.event_id = NEW.event_id AND vpr.vendor_profile_id = v_shop AND vpr.status = 'accepted') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'a booking with a supplier is marked delivered once the supplier has taken part'
    USING ERRCODE = '42501',
          HINT = 'The supplier answers the booking, sends a handover, or marks the service complete first.';
END;
$guard$;

COMMENT ON FUNCTION public.guard_event_vendor_delivered_needs_the_supplier() IS
  'BEFORE UPDATE on event_vendors (20271384371144). For a browser role only: moving a row with a shop INTO ''delivered'' '
  'needs the supplier''s part — the lock yes, a supplier-brought source, the service marked complete (or the confirm '
  'that follows it), a handover, or an accepted quote from that shop — unless the caller is on the shop''s team. '
  'Rows already delivered are untouched. Reads booking_handovers / vendor_proposals as the caller (the couple reads '
  'both for its own event). Non-DEFINER on purpose.';

REVOKE ALL ON FUNCTION public.guard_event_vendor_delivered_needs_the_supplier() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS event_vendors_guard_delivered_needs_the_supplier ON public.event_vendors;
CREATE TRIGGER event_vendors_guard_delivered_needs_the_supplier
  BEFORE UPDATE ON public.event_vendors
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_vendor_delivered_needs_the_supplier();

-- ── 3b · the host-review gate: the date alone no longer completes a shop's booking ─
CREATE OR REPLACE FUNCTION public.host_review_booking_is_complete(p_event_id UUID, p_vendor_profile_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_event_id IN (SELECT public.current_couple_event_ids())
     AND EXISTS (
       SELECT 1
         FROM public.event_vendors ev
         JOIN public.events e ON e.event_id = ev.event_id
        WHERE ev.event_id = p_event_id
          AND (
            p_vendor_profile_id IN (ev.marketplace_vendor_id, ev.linked_vendor_profile_id)
            OR (
              ev.marketplace_vendor_id IS NULL
              AND ev.linked_vendor_profile_id IS NULL
              AND ev.contact_email IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM public.vendor_profiles vp
                 WHERE vp.vendor_profile_id = p_vendor_profile_id
                   AND lower(vp.contact_email) = lower(ev.contact_email)
              )
              -- ⟵ 20271384371144: a hand-typed row speaks for a shop only when the event has no row WITH that shop.
              AND NOT EXISTS (
                SELECT 1 FROM public.event_vendors ev2
                 WHERE ev2.event_id = p_event_id
                   AND p_vendor_profile_id IN (ev2.marketplace_vendor_id, ev2.linked_vendor_profile_id)
              )
            )
          )
          -- An open non-delivery dispute freezes the gate until it resolves.
          AND ev.completion_status IS DISTINCT FROM 'disputed'
          AND (
            ev.customer_confirmed_received_at IS NOT NULL
            OR ev.completion_status IN ('confirmed', 'auto_confirmed')
            OR ev.status IN ('delivered', 'complete')
            OR (ev.service_marked_complete_at IS NOT NULL
                AND now() >= ev.service_marked_complete_at + interval '7 days')
            OR (now() >= (e.event_date + interval '30 days')::timestamptz
                -- ⟵ 20271384371144: for a row with a shop, the date counts once the supplier took part.
                -- ⚠ Keep in step with guard_event_vendor_delivered_needs_the_supplier above.
                AND (
                  (ev.marketplace_vendor_id IS NULL AND ev.linked_vendor_profile_id IS NULL)
                  OR ev.lock_agreed_at IS NOT NULL
                  OR ev.source IN ('vendor_invite', 'vendor_locked_qr', 'reuse_accept')
                  OR EXISTS (SELECT 1 FROM public.booking_handovers bh WHERE bh.event_vendor_id = ev.vendor_id)
                  OR EXISTS (SELECT 1 FROM public.vendor_proposals vpr
                              WHERE vpr.event_id = ev.event_id
                                AND vpr.vendor_profile_id = COALESCE(ev.linked_vendor_profile_id, ev.marketplace_vendor_id)
                                AND vpr.status = 'accepted')
                ))
          )
     );
$$;

COMMENT ON FUNCTION public.host_review_booking_is_complete(UUID, UUID) IS
  'The host-review INSERT gate: the caller hosts the event as a couple, and THIS supplier''s booking passed the '
  'completion handshake. For a row with a shop, "30 days after the event date" counts only once the supplier took part '
  '(lock yes, supplier-brought source, handover, or an accepted quote from that shop); a hand-typed row matched by email '
  'counts only when the event has no row with that shop (20271384371144).';

COMMIT;
