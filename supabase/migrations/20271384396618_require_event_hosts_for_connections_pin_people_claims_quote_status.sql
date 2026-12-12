-- ============================================================================
-- 20271384396618_require_event_hosts_for_connections_pin_people_claims_quote_status.sql
--
-- Three database rules tightened (security register, 11 Dec 2026: H3, H7, H10).
-- Every legitimate writer was traced before each change; the db test
-- `apps/web/tests/db/hosts-claims-and-quote-status-are-held-in-sql.db.test.ts`
-- proves both the refusal and the shipped path.
--
-- 1 · generate_event_connections(uuid, uuid) — require the event's hosts.
--     SECURITY DEFINER and EXECUTE to authenticated, so the server action's own
--     host check (apps/web/app/dashboard/(account)/people/actions.ts
--     generateEventConnections) was the only gate. The function now asks the
--     same question itself: the caller is a couple member of the event, or an
--     accepted, not-removed helper whose role_subtype is not 'viewer' (the
--     action's query, word for word). A signed-in caller's p_creator is always
--     the caller. A caller with no auth.uid() (service role, other definer
--     functions) is unchanged. The body is otherwise 20271364844438 verbatim;
--     CREATE OR REPLACE keeps its grants (authenticated, service_role).
--     current_event_ids() is NOT used: it includes guests.
--
--     vendor_completed_events (the /v/[slug] track record, owner rights) —
--     anon and authenticated keep SELECT on the four columns a page shows
--     (vendor_profile_id, event_type, event_date, completed_at) and lose
--     vendor_id and event_id. Every reader that needs those two reads with the
--     service role (/v/[slug], shop badges, the supplier sheet — moved to its
--     admin client in this PR) or through a definer RPC
--     (vendor_track_record_by_event_type). The view itself is unchanged.
--
-- 2 · people — the claim and the email are written only by definer functions.
--     people_owner_all (FOR ALL, claimed_by OR created_by) let a row's creator
--     write claimed_by_user_id and email directly. Every shipped writer of
--     those two columns is SECURITY DEFINER (resolve_or_claim_person,
--     ensure_person_for_user, resolve_cluster_guest_person), and the one
--     browser-session write in the app (life-flash in_memoriam) touches
--     neither. New BEFORE INSERT OR UPDATE trigger, for a browser role
--     (current_user anon / authenticated) only:
--       · INSERT: claimed_by_user_id and email must be NULL;
--       · UPDATE: claimed_by_user_id and email keep their values.
--     The policy is unchanged: with the trigger, created_by_user_id no longer
--     carries any claim power. Non-DEFINER on purpose (it must see the caller).
--
-- 3 · vendor_proposals — a browser write leaves a quote at 'draft' or 'sent'.
--     vendor_proposals_org_update_draft (the shop, on its own drafts) checked
--     only the shop, so its update could set 'accepted' with any total. New
--     BEFORE UPDATE guard (a trigger, so the policy and the exposure baseline
--     are unchanged): a browser role may change status only to draft or sent.
--     The send is the draft → sent flip (lib/proposal-send.ts,
--     app/vendor-dashboard/proposals/actions.ts). Accept, decline, supersede and
--     expire stay with their definer functions (respond_vendor_proposal and
--     siblings), which run as their owner and pass.
--
-- ⚠ DO NOT APPLY THIS DIRECTLY TO PRODUCTION. `deploy-prod.yml` runs
-- `supabase db push --include-all --yes` on merge.
-- ============================================================================

BEGIN;

-- ── 1a · generate_event_connections: the event's hosts only ─────────────────
CREATE OR REPLACE FUNCTION public.generate_event_connections(
  p_event_id UUID,
  p_creator  UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_event_type  TEXT;
  v_bride       UUID;
  v_groom       UUID;
  v_principals  UUID[];
  v_sponsor     RECORD;
  v_sponsor_pid UUID;
  v_principal   UUID;
  v_inserted    INTEGER := 0;
  v_rowcount    INTEGER;
  v_caller      UUID := auth.uid();
BEGIN
  IF p_event_id IS NULL THEN
    RETURN 0;
  END IF;

  -- ⟵ 20271384396618: a signed-in caller must host this event, and is the creator.
  IF v_caller IS NOT NULL THEN
    IF NOT (
      p_event_id IN (SELECT public.current_couple_event_ids())
      OR EXISTS (
        SELECT 1
          FROM public.event_moderators m
         WHERE m.event_id = p_event_id
           AND m.user_id = v_caller
           AND m.accepted_at IS NOT NULL
           AND m.removed_at IS NULL
           AND m.role_subtype <> 'viewer'
      )
    ) THEN
      RAISE EXCEPTION 'only the event''s hosts can do this'
        USING ERRCODE = '42501';
    END IF;
    p_creator := v_caller;
  END IF;

  -- Adults-first: only weddings create kinship edges in Phase 2.
  SELECT event_type::text INTO v_event_type
    FROM public.events
   WHERE event_id = p_event_id;
  IF v_event_type IS DISTINCT FROM 'wedding' THEN
    RETURN 0;
  END IF;

  -- The two principals — bride + groom guests that already resolve to a person.
  SELECT person_id INTO v_bride
    FROM public.guests
   WHERE event_id = p_event_id AND role = 'bride' AND person_id IS NOT NULL
   LIMIT 1;
  SELECT person_id INTO v_groom
    FROM public.guests
   WHERE event_id = p_event_id AND role = 'groom' AND person_id IS NOT NULL
   LIMIT 1;

  -- 1) SPOUSE edge (family layer). One directed proposal; the confirm flow
  --    makes it mutual. Skipped unless both principals resolve to a person.
  IF v_bride IS NOT NULL AND v_groom IS NOT NULL AND v_bride <> v_groom THEN
    INSERT INTO public.person_connections
      (from_person_id, to_person_id, relation, layer, status, created_by_event_id, created_by_user_id)
    VALUES
      (v_bride, v_groom, 'spouse', 'family', 'pending', p_event_id, p_creator)
    ON CONFLICT (from_person_id, to_person_id, relation) WHERE deleted_at IS NULL
    DO NOTHING;
    GET DIAGNOSTICS v_rowcount = ROW_COUNT;
    v_inserted := v_inserted + v_rowcount;
  END IF;

  -- Collect whichever principals exist (0, 1, or 2) for the sponsor edges.
  v_principals := ARRAY(SELECT p FROM unnest(ARRAY[v_bride, v_groom]) AS p WHERE p IS NOT NULL);

  -- 2) GODPARENT edges (ritual layer) — every ACCEPTED principal sponsor to
  --    each resolved principal. A sponsor is a guest with a principal_sponsor*
  --    role (brief Add 41); accepted = their reply is 'attending'. They resolve
  --    via the guest's own person, else find-or-create by email. No person and
  --    no email ⇒ no edge.
  IF array_length(v_principals, 1) >= 1 THEN
    FOR v_sponsor IN
      SELECT g.email AS email, g.person_id AS linked_person
        FROM public.guests g
       WHERE g.event_id = p_event_id
         AND g.deleted_at IS NULL
         AND g.rsvp_status = 'attending'
         AND (g.role::text LIKE 'principal_sponsor%'
              OR EXISTS (SELECT 1 FROM unnest(g.extra_roles) r WHERE r::text LIKE 'principal_sponsor%'))
    LOOP
      v_sponsor_pid := v_sponsor.linked_person;
      IF v_sponsor_pid IS NULL AND nullif(trim(coalesce(v_sponsor.email, '')), '') IS NOT NULL THEN
        v_sponsor_pid := public.resolve_or_claim_person(
          p_email   => v_sponsor.email,
          p_creator => p_creator
        );
      END IF;
      CONTINUE WHEN v_sponsor_pid IS NULL;

      FOREACH v_principal IN ARRAY v_principals LOOP
        IF v_sponsor_pid <> v_principal THEN
          INSERT INTO public.person_connections
            (from_person_id, to_person_id, relation, layer, status, created_by_event_id, created_by_user_id)
          VALUES
            (v_sponsor_pid, v_principal, 'godparent', 'ritual', 'pending', p_event_id, p_creator)
          ON CONFLICT (from_person_id, to_person_id, relation) WHERE deleted_at IS NULL
          DO NOTHING;
          GET DIAGNOSTICS v_rowcount = ROW_COUNT;
          v_inserted := v_inserted + v_rowcount;
        END IF;
      END LOOP;
    END LOOP;
  END IF;

  RETURN v_inserted;
END;
$$;

COMMENT ON FUNCTION public.generate_event_connections(UUID, UUID) IS
  'Person-spine PHASE 2 (counsel-gated, flag-off): derive proposal connection edges from a ceremony. Wedding only (adults-first): spouse edge (bride↔groom guests) + godparent edges (accepted principal sponsors — guests with a principal_sponsor* role replying attending — → each principal). Edges are pending (mutually confirmed later); idempotent; needs both sides to resolve to a person (no name-only fabrication). A signed-in caller must be a couple member or an accepted, non-viewer helper of the event, and is always the creator (20271384396618). Sole caller is the flag-guarded generateEventConnections server action.';

-- ── 1b · vendor_completed_events: the public columns only ───────────────────
REVOKE SELECT ON public.vendor_completed_events FROM anon, authenticated;
GRANT SELECT (vendor_profile_id, event_type, event_date, completed_at)
  ON public.vendor_completed_events TO anon, authenticated;
GRANT SELECT ON public.vendor_completed_events TO service_role;

-- ── 2 · people: the claim and the email are written only by definer functions ─
CREATE OR REPLACE FUNCTION public.people_claim_and_email_are_not_browser_written()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.claimed_by_user_id IS NOT NULL OR NEW.email IS NOT NULL THEN
      RAISE EXCEPTION 'a person''s account link and email are set only by the server'
        USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.claimed_by_user_id IS DISTINCT FROM OLD.claimed_by_user_id
     OR NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'a person''s account link and email are set only by the server'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.people_claim_and_email_are_not_browser_written() IS
  'BEFORE INSERT OR UPDATE on people (20271384396618). For a browser role (current_user anon / authenticated) only: '
  'a new row carries no claimed_by_user_id and no email, and an update keeps both. Their writers are definer '
  'functions (resolve_or_claim_person, ensure_person_for_user, resolve_cluster_guest_person), which run as their '
  'owner and pass. Non-DEFINER on purpose: inside a DEFINER function current_user is the owner.';

REVOKE ALL ON FUNCTION public.people_claim_and_email_are_not_browser_written() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS people_claim_and_email_are_not_browser_written ON public.people;
CREATE TRIGGER people_claim_and_email_are_not_browser_written
  BEFORE INSERT OR UPDATE ON public.people
  FOR EACH ROW EXECUTE FUNCTION public.people_claim_and_email_are_not_browser_written();

-- ── 3 · vendor_proposals: a browser write leaves a quote draft or sent ─────
CREATE OR REPLACE FUNCTION public.vendor_proposals_a_browser_write_is_draft_or_sent()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon')
     AND NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status NOT IN ('draft', 'sent') THEN
    RAISE EXCEPTION 'a quote is accepted, declined or closed only through its own flow'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.vendor_proposals_a_browser_write_is_draft_or_sent() IS
  'BEFORE UPDATE on vendor_proposals (20271384396618). A browser role (current_user anon / authenticated) — today only '
  'the shop, through vendor_proposals_org_update_draft — may move a quote only to draft or sent. Accept, decline, '
  'supersede and expire run in definer functions (respond_vendor_proposal and siblings) and pass. Non-DEFINER on purpose.';

REVOKE ALL ON FUNCTION public.vendor_proposals_a_browser_write_is_draft_or_sent() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vendor_proposals_a_browser_write_is_draft_or_sent ON public.vendor_proposals;
CREATE TRIGGER vendor_proposals_a_browser_write_is_draft_or_sent
  BEFORE UPDATE ON public.vendor_proposals
  FOR EACH ROW EXECUTE FUNCTION public.vendor_proposals_a_browser_write_is_draft_or_sent();

COMMIT;
