-- Articles: never shown early, never shown after a take-down, and the day one was edited.
-- The Articles desk (owner 8 Dec 2026, "Approve all picks"): the team writes Setnayan's own articles with a show-on
-- date, and an edited one says "Updated". Idempotent.
--
-- 1. A second lock. The older public read of this table (a person's published chapters, 20271379713767) looks at neither
--    the date nor a take-down. Measured on the replayed database, it hands out nothing early today, but only because
--    `users` lets nobody read another person's row, so its profile check always fails. Policies are OR'd: the day
--    `users` opens a little, this one would open articles dated ahead and articles taken down. It now asks both itself.
--    Every other clause is as it was. A person's chapter with no date is left as it was; one of Setnayan's own articles
--    with no date is never public.
DROP POLICY IF EXISTS public_can_read_published_chapter ON public.creator_chapters;
CREATE POLICY public_can_read_published_chapter ON public.creator_chapters
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND NOT posted_anonymously AND held_at IS NULL
    AND removed_at IS NULL
    AND (published_at <= now() OR (published_at IS NULL AND NOT is_journal))
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.user_id = creator_chapters.user_id
        AND u.public_profile_enabled = TRUE
    )
  );

-- 2. The day the team last changed one of Setnayan's own articles, said as "Updated". People's posts are never edited by
--    the team, so on those it stays empty: the CHECK holds that, and no browser session can set `is_journal`.
ALTER TABLE public.creator_chapters ADD COLUMN IF NOT EXISTS edited_at TIMESTAMPTZ NULL;
ALTER TABLE public.creator_chapters DROP CONSTRAINT IF EXISTS creator_chapters_edited_is_setnayans;
ALTER TABLE public.creator_chapters
  ADD CONSTRAINT creator_chapters_edited_is_setnayans CHECK (edited_at IS NULL OR is_journal);
COMMENT ON COLUMN public.creator_chapters.edited_at IS
  'When the team last edited one of Setnayan''s own articles after it went public (Admin > Catalogue > Articles). Shown as "Updated". Always NULL on a person''s post.';

-- 3. The desk asks which shop a held row names, as the service role. Said outright here: 20271379713767 took it from
--    PUBLIC, and the service role held it only by the project's default privileges.
GRANT EXECUTE ON FUNCTION public.article_names_a_supplier(TEXT) TO service_role;
