-- the_mint_refuses_the_stand_in_name
-- Created via `pnpm migration:new`. Prefix auto-allocated to sort AFTER every
-- existing migration. KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied):
--   • CREATE TABLE IF NOT EXISTS …   (+ ALTER TABLE … ENABLE ROW LEVEL SECURITY in the SAME migration)
--   • ALTER TABLE … ADD COLUMN IF NOT EXISTS …
--   • CREATE INDEX IF NOT EXISTS …
--   • CREATE OR REPLACE FUNCTION …
--   • DROP POLICY IF EXISTS … ; CREATE POLICY …   (policies have no IF NOT EXISTS)
--
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- G6b (walk 27 Nov 2026, list LIST-STILL-BROKEN-2026-11-29): A LIVE PERSON'S HANDLE IS "＠someone".
--
-- `mint_user_username` (20271357986226) makes a username from `users.display_name`. "Someone" is not a name: it is
-- People's stand-in for a name it does not show — `ROSTER_UNNAMED` in apps/web/lib/no-name.ts, the word
-- `realNameOrNull` refuses on every screen. A display name made only of that word (plus marks: "Someone", "Someone —")
-- slugifies to `someone`, and the mint handed it out as an address.
--
-- Owner ruling (GO on green):
--   1. The mint refuses the stand-in. The test is on the SLUG BASE, after `slugify_business_name` has dropped every
--      non-alphanumeric character — so it refuses exactly what `realNameOrNull` refuses (the word alone, in any case,
--      with any marks) and never a real name that merely contains it ("Someone Santos" → `someonesantos`).
--      The word is written here once; `apps/web/tests/db/the-mint-refuses-the-stand-in-name.db.test.ts` reads
--      `ROSTER_UNNAMED` from lib/no-name.ts and asks THIS function, so the two cannot drift apart.
--   2. The existing handle is re-minted (he approves the rename). Idempotent: it touches only a handle that is the
--      stand-in — `someone`, or a numbered `someone2…` the mint made from it (`username_minted_at` set). A re-run
--      finds none. The old word goes into `slug_change_log` (entity 'user') so every link already shared forwards
--      to the new handle (`lib/slug-forwarding.ts` reads it) and the word stays out of the pool while it forwards.
--      `username_minted_seen_at` is cleared so the app says the new username ONCE, as for any minted username.
--      If the person's name is itself only the stand-in, nothing is minted: they keep the old address until they
--      choose a handle (the mint's own rule for an unusable name), and the old word is not logged (a forward needs a
--      destination; `new_slug` is NOT NULL).
--
-- Body below is 20271357986226's, word for word, plus the stand-in check (the only file that defines it:
-- `grep -l "FUNCTION public.mint_user_username" supabase/migrations/*.sql`). RUNS ONLY THROUGH THE PIPELINE.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.mint_user_username(p_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_existing     TEXT;
  v_name         TEXT;
  v_base         TEXT;
  v_candidate    TEXT;
  v_suffix       TEXT;
  v_attempt      INT := 1;
  v_max_attempts CONSTANT INT := 50;
  -- ROSTER_UNNAMED (apps/web/lib/no-name.ts), lowercased: People's stand-in for a name it does not show.
  v_stand_in     CONSTANT TEXT := 'someone';
BEGIN
  SELECT slug, display_name INTO v_existing, v_name FROM public.users WHERE user_id = p_user_id;

  -- Never replace a username — chosen or minted. An address is never reissued.
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  IF v_name IS NULL OR length(trim(v_name)) = 0 THEN
    RETURN NULL;
  END IF;

  v_base := public.slugify_business_name(v_name);
  -- Too short to be an address on its own — no machine code is borrowed for a PERSON (it would print on their
  -- invitations forever); they keep the old address until they choose one.
  IF v_base IS NULL OR length(v_base) < 3 THEN
    RETURN NULL;
  END IF;

  -- G6b: the stand-in is not a name. Same answer as for an empty name — nothing is minted.
  IF lower(v_base) = v_stand_in THEN
    RETURN NULL;
  END IF;

  WHILE v_attempt <= v_max_attempts LOOP
    IF v_attempt = 1 THEN
      v_candidate := public.clip_business_slug(v_base, 32);
    ELSE
      v_suffix := v_attempt::text;
      v_candidate := public.clip_business_slug(v_base, 32 - length(v_suffix)) || v_suffix;
    END IF;

    IF v_candidate ~ '^[a-z0-9-]{3,32}$' AND public.business_slug_is_available(v_candidate) THEN
      BEGIN
        UPDATE public.users
           SET slug = v_candidate,
               username_minted_at = now()
         WHERE user_id = p_user_id
           AND slug IS NULL;
        IF FOUND THEN
          RETURN v_candidate;
        END IF;
        -- Somebody chose one in the meantime — keep theirs.
        SELECT slug INTO v_existing FROM public.users WHERE user_id = p_user_id;
        RETURN v_existing;
      EXCEPTION WHEN unique_violation THEN
        -- Taken between the question and the write — try the next number.
        NULL;
      END;
    END IF;
    v_attempt := v_attempt + 1;
  END LOOP;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.mint_user_username(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mint_user_username(uuid) FROM anon, authenticated;

COMMENT ON FUNCTION public.mint_user_username(uuid) IS
  'Makes a username from the person''s name when they have none (the address move, 2026-11-15). Same pipeline '
  'and the same one-pool question as a shop address. Never replaces a username; never mints from an empty name '
  'or from the stand-in word "Someone" (ROSTER_UNNAMED, G6b 2026-11-29). Service-role / trigger only.';

-- ── RE-MINT — once, through the pipeline only ───────────────────────────────────────────────────────────────────
DO $remint$
DECLARE
  r       RECORD;
  v_new   TEXT;
BEGIN
  FOR r IN
    SELECT user_id, slug AS old_slug
      FROM public.users
     WHERE lower(slug) = 'someone'
        OR (lower(slug) ~ '^someone[0-9]+$' AND username_minted_at IS NOT NULL)
  LOOP
    UPDATE public.users
       SET slug = NULL,
           username_minted_at = NULL,
           username_minted_seen_at = NULL
     WHERE user_id = r.user_id;

    v_new := public.mint_user_username(r.user_id);

    IF v_new IS NOT NULL THEN
      INSERT INTO public.slug_change_log (entity_type, entity_id, old_slug, new_slug, changed_by)
      VALUES ('user', r.user_id, lower(r.old_slug), v_new, NULL);
    END IF;
  END LOOP;
END
$remint$;
