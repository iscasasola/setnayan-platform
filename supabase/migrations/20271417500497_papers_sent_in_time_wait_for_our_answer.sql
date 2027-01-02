-- papers_sent_in_time_wait_for_our_answer
-- ============================================================================
-- A shop that sent all its renewal papers by its renewal day keeps its Verified badge until Setnayan answers.
--
-- While the papers wait, the renewal day (`next_renewal_due_at`, the one date the badge reads) is moved a little
-- ahead, and the day as it was is kept HERE, so that it comes back exactly as it was. NOT NULL = held.
--
-- Written only by the server (apps/web/lib/papers-hold.server.ts). The column has no grant of its own, so no browser
-- session reads it, and the guard below refuses a shop that writes it, as it does for the lapse stamp beside it.
--
-- ADD-ONLY: one nullable column; one guard function replaced with the same rule for both columns.
-- ============================================================================

ALTER TABLE public.vendor_profiles
  ADD COLUMN IF NOT EXISTS renewal_held_due_at TIMESTAMPTZ;

COMMENT ON COLUMN public.vendor_profiles.renewal_held_due_at IS
  'The renewal day as it was before it was held, while renewal papers sent in time wait for Setnayan''s answer. '
  'NULL = not held. Set and cleared by the server only (lib/papers-hold.server.ts); going back writes this exact value '
  'into next_renewal_due_at.';

-- From 20271348041863, with the second column. Its trigger is already on the table and is not touched.
CREATE OR REPLACE FUNCTION public.guard_vendor_papers_lapsed_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' AND (NEW.papers_lapsed_at IS NOT NULL OR NEW.renewal_held_due_at IS NOT NULL) THEN
      RAISE EXCEPTION 'papers_lapsed_at and renewal_held_due_at are set by Setnayan only' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.papers_lapsed_at IS DISTINCT FROM OLD.papers_lapsed_at
                             OR NEW.renewal_held_due_at IS DISTINCT FROM OLD.renewal_held_due_at) THEN
      RAISE EXCEPTION 'papers_lapsed_at and renewal_held_due_at are set by Setnayan only' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
