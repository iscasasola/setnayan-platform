-- branch_papers_first_one_at_a_time
-- ============================================================================
-- 🏬 OWNER 8 Dec 2026 — BRANCHES: PAPERS FIRST, ONE AT A TIME, NO LIMIT
-- (specs DECISION_LOG 98710c0d + 3d7a9e9b, "Yes, both").
--
-- Verbatim: "the branches will only be approved if it has the appropriate documents as well. So initially, we need
-- to accept one first, and then that is when we open another branch, and then they cannot open another branch until
-- that branch has been accepted. So if the request is still pending and is not yet approved, then they can delete
-- that request and create a new branch. So we can only offer them to create one branch at a time, but the branches
-- are unlimited."  Q2: a branch needs ITS OWN Business (Mayor's) Permit and ITS OWN BIR 2303; the DTI/SEC
-- registration and the owner's ID come from the main shop, which must already be verified.
--
-- WHAT THIS ADDS
--   1 · vendor_branches.review_state (draft · waiting · sent_back · accepted) + the submitted / reviewed / reviewer
--       stamps and the send-back reason. A branch is live (shown to customers, usable) only when `accepted`; the
--       app's one question is `branchIsUsable(deriveBranchStatus(…))` in apps/web/lib/vendor-branches.ts.
--   2 · vendor_branch_papers — the branch's two papers, in the SAME `doc_uploads` slot shape the shop's own papers
--       use (`vendor_verification_applications.doc_uploads`: `mayors_permit` · `bir_2303`, sealed by
--       lib/paper-intake.ts), one row per branch.
--   3 · vendor_branches_one_request_at_a_time — a partial UNIQUE index: one branch per shop that is not cancelled and
--       not accepted yet.
--   4 · vendor_branches_need_verified_shop — no branch opens (insert, re-parent, un-cancel) under a shop whose
--       verification_state is not `verified`.
--   5 · vendor_branches_review_guard — the review columns are Setnayan's: a supplier's own session can neither write
--       them nor delete an accepted branch, and NO writer (service role and admin included) moves a branch to
--       `waiting` or `accepted` without both papers filed.
--
-- 📐 WHY THE PAPERS ARE NOT ROWS OF vendor_verification_applications (measured, not assumed). That table is the
--    SHOP's papers: ~15 readers key it by vendor_profile_id alone (fetchLatestApplication — "the shop's latest
--    application" —, the verified-badge sweep, the renewal reads, the admin verify queue and supplier page, the
--    erasure purge, the queue counts…), and an approval there flips vendor_profiles.verification_state. A branch row
--    in it would become "the shop's latest application" the moment it was started; every one of those readers would
--    need a `branch_id IS NULL` it does not have today, and the one that was missed would read a branch's papers as
--    the shop's. A table of its own keeps the shop's papers exactly as they are and reuses the same slot shape, the
--    same sealed intake and the same file folder.
--
-- 📐 WHY NOT A COLUMN ON vendor_branches. `vendor_branches_member_read` lets every team member (helpers included)
--    read the whole branch row. The papers carry a TIN and an address read off a government paper; they are read by
--    the shop's owner/admin and by Setnayan only (Pattern C read at `admin` + Pattern F), and written by the server
--    alone (the service role, after the action's own owner/admin check — the vendor_inquiry_split_cuts shape).
--
-- MEASURED IN PROD 8 Dec 2026: 0 rows in vendor_branches. Nothing is grandfathered; every branch from now on starts
-- as a `draft`. Never applied by hand: the pipeline (`supabase db push --include-all`) applies it after the owner's
-- GO, pinned to this file's blob. Idempotent.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

-- ── 1 · the review state ────────────────────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.vendor_branches
  ADD COLUMN IF NOT EXISTS review_state TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE public.vendor_branches
  ADD COLUMN IF NOT EXISTS review_submitted_at TIMESTAMPTZ NULL;
ALTER TABLE public.vendor_branches
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ NULL;
ALTER TABLE public.vendor_branches
  ADD COLUMN IF NOT EXISTS reviewed_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.vendor_branches
  ADD COLUMN IF NOT EXISTS review_reason TEXT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'vendor_branches_review_state_known'
       AND conrelid = 'public.vendor_branches'::regclass
  ) THEN
    ALTER TABLE public.vendor_branches
      ADD CONSTRAINT vendor_branches_review_state_known
      CHECK (review_state IN ('draft', 'waiting', 'sent_back', 'accepted'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'vendor_branches_review_reason_short'
       AND conrelid = 'public.vendor_branches'::regclass
  ) THEN
    ALTER TABLE public.vendor_branches
      ADD CONSTRAINT vendor_branches_review_reason_short
      CHECK (review_reason IS NULL OR length(review_reason) <= 500);
  END IF;
END $$;

-- A draft has no city yet: the address comes from ITS OWN permit, confirmed on the shipped pin card (specs
-- prototypes/supplier_branch_verification_2026-11-14_fable.html §1: "The map you drag and the city box are gone from
-- this step: the permit decides the address"). The length CHECK still holds a city when there is one, and the guard
-- below refuses sending or accepting a branch with none.
ALTER TABLE public.vendor_branches ALTER COLUMN branch_city DROP NOT NULL;

COMMENT ON COLUMN public.vendor_branches.review_state IS
  'Owner 8 Dec 2026, "papers first, one at a time": draft (the supplier is adding its two papers) · waiting (sent, '
  'Setnayan reviews) · sent_back (Setnayan named what to fix) · accepted (an admin accepted its Business Permit and '
  'BIR 2303 — the ONLY state in which the branch is shown to customers or usable). Read through deriveBranchStatus / '
  'branchIsUsable in apps/web/lib/vendor-branches.ts. Written by the server only (vendor_branches_review_guard).';
COMMENT ON COLUMN public.vendor_branches.review_submitted_at IS
  'When the supplier last sent this branch''s papers for review (draft/sent_back → waiting).';
COMMENT ON COLUMN public.vendor_branches.reviewed_at IS
  'When a Setnayan admin last accepted or sent back this branch''s papers.';
COMMENT ON COLUMN public.vendor_branches.reviewed_by IS
  'The Setnayan admin who last accepted or sent back this branch''s papers.';
COMMENT ON COLUMN public.vendor_branches.review_reason IS
  'The send-back reason the supplier reads (≤ 500 chars). Cleared when the branch is accepted.';

-- ── 2 · the branch's papers ─────────────────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vendor_branch_papers (
  branch_id          UUID PRIMARY KEY REFERENCES public.vendor_branches(branch_id) ON DELETE CASCADE,
  vendor_profile_id  UUID NOT NULL REFERENCES public.vendor_profiles(vendor_profile_id) ON DELETE CASCADE,
  doc_uploads        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vendor_branch_papers_doc_uploads_is_object CHECK (jsonb_typeof(doc_uploads) = 'object')
);

ALTER TABLE public.vendor_branch_papers ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.vendor_branch_papers IS
  'A branch''s own two papers (owner 8 Dec 2026, Q2: its Business Permit and its BIR 2303), in the slot shape of '
  'vendor_verification_applications.doc_uploads (`mayors_permit`, `bir_2303`; sealed by lib/paper-intake.ts; files '
  'in the shop''s own private vendor-verification folder). One row per branch. Written ONLY by the server (service '
  'role) after the branch action''s owner/admin check; read by the shop''s owner/admin and by Setnayan admins. '
  'Deleted with its branch (Delete request), its files removed from storage by the action. Migration 20271381219862.';

CREATE INDEX IF NOT EXISTS vendor_branch_papers_shop_idx
  ON public.vendor_branch_papers (vendor_profile_id);

-- The row's shop is ALWAYS its branch's shop — derived here, never trusted from the writer.
CREATE OR REPLACE FUNCTION public.vendor_branch_papers_follow_branch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  SELECT b.parent_vendor_profile_id INTO NEW.vendor_profile_id
    FROM public.vendor_branches b
   WHERE b.branch_id = NEW.branch_id;
  IF NEW.vendor_profile_id IS NULL THEN
    RAISE EXCEPTION 'vendor_branch_papers: no such branch' USING ERRCODE = '23503';
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.vendor_branch_papers_follow_branch() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS vendor_branch_papers_follow_branch ON public.vendor_branch_papers;
CREATE TRIGGER vendor_branch_papers_follow_branch
  BEFORE INSERT OR UPDATE ON public.vendor_branch_papers
  FOR EACH ROW EXECUTE FUNCTION public.vendor_branch_papers_follow_branch();

REVOKE ALL ON public.vendor_branch_papers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vendor_branch_papers TO authenticated;
GRANT ALL ON public.vendor_branch_papers TO service_role;

-- Pattern C read at `admin` (the shop's owner and admins — never a helper) + Pattern F admin read. No write policy:
-- the writes are the server's (service role), after the action's own owner/admin check.
DROP POLICY IF EXISTS vendor_branch_papers_shop_read ON public.vendor_branch_papers;
CREATE POLICY vendor_branch_papers_shop_read
  ON public.vendor_branch_papers FOR SELECT
  TO authenticated
  USING (vendor_profile_id IN (SELECT public.current_vendor_ids('admin')));

DROP POLICY IF EXISTS vendor_branch_papers_admin_read ON public.vendor_branch_papers;
CREATE POLICY vendor_branch_papers_admin_read
  ON public.vendor_branch_papers FOR SELECT
  TO authenticated
  USING ((SELECT public.is_admin()));

-- ── 3 · one branch at a time ────────────────────────────────────────────────────────────────────────────────────────
-- Owner: "they cannot open another branch until that branch has been accepted". A cancelled row frees the place
-- (Delete request removes the row outright); an accepted one is out of the index.
CREATE UNIQUE INDEX IF NOT EXISTS vendor_branches_one_request_at_a_time
  ON public.vendor_branches (parent_vendor_profile_id)
  WHERE review_state <> 'accepted' AND cancelled_at IS NULL;

-- ── 4 · the main shop is verified first ─────────────────────────────────────────────────────────────────────────────
-- Named to sort AFTER vendor_branches_carry_shop_registration (BEFORE triggers fire in name order), so a shop with no
-- number still hears that first.
CREATE OR REPLACE FUNCTION public.enforce_branch_needs_verified_shop()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_state text;
BEGIN
  -- Only a row that OPENS is checked: inserted live, moved to another shop, or un-cancelled. A rename, a review
  -- step or a cancel of a branch already open passes — a shop that later lapses keeps its rows (the badge rules own
  -- what a lapsed shop shows).
  IF NEW.cancelled_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND OLD.cancelled_at IS NULL
     AND OLD.parent_vendor_profile_id IS NOT DISTINCT FROM NEW.parent_vendor_profile_id THEN
    RETURN NEW;
  END IF;

  SELECT vp.verification_state::text INTO v_state
    FROM public.vendor_profiles vp
   WHERE vp.vendor_profile_id = NEW.parent_vendor_profile_id;

  IF v_state IS DISTINCT FROM 'verified' THEN
    RAISE EXCEPTION 'A branch can be added once the main shop is verified.'
      USING ERRCODE = '23514',
            CONSTRAINT = 'vendor_branches_need_verified_shop';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.enforce_branch_needs_verified_shop() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.enforce_branch_needs_verified_shop() IS
  'Refuses (23514, vendor_branches_need_verified_shop) opening a vendor_branches row (insert live, re-parent, or '
  'un-cancel) under a shop whose verification_state is not verified. Owner 8 Dec 2026: "we need to accept one '
  'first" — the main shop is accepted before any branch.';

DROP TRIGGER IF EXISTS vendor_branches_need_verified_shop ON public.vendor_branches;
CREATE TRIGGER vendor_branches_need_verified_shop
  BEFORE INSERT OR UPDATE OF parent_vendor_profile_id, cancelled_at
  ON public.vendor_branches
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_branch_needs_verified_shop();

-- ── 5 · the review is Setnayan's, and it needs both papers ──────────────────────────────────────────────────────────
-- SECURITY INVOKER on purpose: `current_user` is then the caller's role, so a supplier's own PostgREST session
-- ('authenticated') is told apart from the server (service_role) — the entitlement-guard shape (20270920020000).
-- The papers are read through the definer helper below, because the caller may not read them.
CREATE OR REPLACE FUNCTION public.vendor_branch_papers_complete(p_branch_id UUID)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT COALESCE(p.doc_uploads -> 'mayors_permit' ->> 'r2_key', '') <> ''
       AND COALESCE(p.doc_uploads -> 'bir_2303' ->> 'r2_key', '') <> ''
      FROM public.vendor_branch_papers p
     WHERE p.branch_id = p_branch_id
  ), false);
$$;

-- The server only. The guard below runs as the CALLER, but it asks this only when a branch MOVES to waiting or
-- accepted, and no signed-in session ever makes that move: a supplier's session is refused by the guard before it
-- gets here, and an admin's session holds no write policy on vendor_branches (the admin desk writes through the
-- server). So no session is given a yes/no about anyone's papers.
REVOKE ALL ON FUNCTION public.vendor_branch_papers_complete(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_branch_papers_complete(UUID) TO service_role;

COMMENT ON FUNCTION public.vendor_branch_papers_complete(UUID) IS
  'TRUE when the branch has BOTH of its papers filed (a file in `mayors_permit` and in `bir_2303`). Read by '
  'vendor_branches_review_guard; mirrored by branchPapersComplete in apps/web/lib/vendor-branch-papers.ts.';

CREATE OR REPLACE FUNCTION public.vendor_branches_review_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_session boolean := current_user IN ('authenticated', 'anon') AND NOT COALESCE(public.is_admin(), false);
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- An accepted branch keeps Cancel; only a request (not accepted yet) is deleted, and that through the server.
    IF v_session AND OLD.review_state = 'accepted' THEN
      RAISE EXCEPTION 'An accepted branch is cancelled, never deleted.'
        USING ERRCODE = '42501', CONSTRAINT = 'vendor_branches_review_guard';
    END IF;
    RETURN OLD;
  END IF;

  IF v_session THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.review_state IS DISTINCT FROM 'draft'
         OR NEW.review_submitted_at IS NOT NULL OR NEW.reviewed_at IS NOT NULL
         OR NEW.reviewed_by IS NOT NULL OR NEW.review_reason IS NOT NULL THEN
        RAISE EXCEPTION 'A branch starts as a request; Setnayan reviews it.'
          USING ERRCODE = '42501', CONSTRAINT = 'vendor_branches_review_guard';
      END IF;
    ELSIF NEW.review_state IS DISTINCT FROM OLD.review_state
       OR NEW.review_submitted_at IS DISTINCT FROM OLD.review_submitted_at
       OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
       OR NEW.review_reason IS DISTINCT FROM OLD.review_reason THEN
      RAISE EXCEPTION 'A branch''s review is Setnayan''s to change.'
        USING ERRCODE = '42501', CONSTRAINT = 'vendor_branches_review_guard';
    END IF;
  END IF;

  -- Every writer, the server and an admin included: no branch is sent or accepted without its two papers, nor
  -- without the place its permit gave it.
  IF NEW.review_state IN ('waiting', 'accepted')
     AND (TG_OP = 'INSERT' OR NEW.review_state IS DISTINCT FROM OLD.review_state) THEN
    IF NOT public.vendor_branch_papers_complete(NEW.branch_id) THEN
      RAISE EXCEPTION 'A branch needs its own Business Permit and BIR 2303 first.'
        USING ERRCODE = '23514', CONSTRAINT = 'vendor_branches_accept_needs_papers';
    END IF;
    IF NEW.branch_city IS NULL THEN
      RAISE EXCEPTION 'A branch needs the address from its permit first.'
        USING ERRCODE = '23514', CONSTRAINT = 'vendor_branches_accept_needs_papers';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.vendor_branches_review_guard() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.vendor_branches_review_guard() IS
  'Owner 8 Dec 2026 (branches: papers first). A supplier''s own session may not write the review columns nor delete '
  'an accepted branch (42501); no writer moves a branch to waiting or accepted without both papers filed '
  '(23514, vendor_branches_accept_needs_papers).';

DROP TRIGGER IF EXISTS vendor_branches_review_guard ON public.vendor_branches;
CREATE TRIGGER vendor_branches_review_guard
  BEFORE INSERT OR UPDATE OR DELETE ON public.vendor_branches
  FOR EACH ROW EXECUTE FUNCTION public.vendor_branches_review_guard();

COMMENT ON TABLE public.vendor_branches IS
  'A shop''s other locations (Pro and Ultra, no count limit — owner 2026-11-22 "FINAL LADDER"). Owner 8 Dec 2026: a '
  'branch is live only after a Setnayan admin accepts ITS OWN Business Permit and BIR 2303 (review_state = '
  'accepted); the main shop is verified first; one request at a time (vendor_branches_one_request_at_a_time). Read by '
  'the vendor through RLS (owner + admin, team names) and by the public shop page through the service role, scoped '
  'to the shop being rendered and projecting name + city of ACCEPTED branches only. `anon` holds no privilege here.';

COMMIT;
