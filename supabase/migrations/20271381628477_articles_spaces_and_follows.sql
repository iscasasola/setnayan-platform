-- =============================================================================
-- Articles like Reddit · Stage 3 · spaces and following (owner-approved drawing, 5 Dec 2026: Setnayan-specs PR #74,
-- prototypes/articles_reddit_2026-12-05; owner "approve all", then 6 Dec "finish them all").
--
-- 1. Eight spaces named by Setnayan (`article_spaces`). People cannot create spaces (the drawing: "spaces anyone can
--    create" is left out on purpose). Seeded here; admins rename or retire one with an UPDATE through the pipeline.
-- 2. Each post sits in one space (`creator_chapters.space_key`). Write a post asks for it first (the server action
--    refuses a post with none); older posts and Setnayan's own posts keep NULL and show under All.
-- 3. Follow a space (`article_space_follows`): a person's own rows only; "Following" on the feed reads them.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.article_spaces (
  space_key  TEXT        PRIMARY KEY CHECK (space_key ~ '^[a-z][a-z-]{1,30}$'),
  name       TEXT        NOT NULL,
  line       TEXT        NOT NULL,
  sort_order SMALLINT    NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.article_spaces ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.article_spaces IS
  'The Articles spaces, named by Setnayan (drawing 5 Dec 2026). Public read; no user writes. A space is never switched off: the eight are fixed, and a change is a migration.';

-- Public read (anyone, signed in or not): every space. No INSERT/UPDATE/DELETE grant to any client role.
DROP POLICY IF EXISTS article_spaces_public_read ON public.article_spaces;
CREATE POLICY article_spaces_public_read ON public.article_spaces
  FOR SELECT TO anon, authenticated
  USING (true);

REVOKE ALL ON public.article_spaces FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.article_spaces TO anon, authenticated;

INSERT INTO public.article_spaces (space_key, name, line, sort_order) VALUES
  ('weddings',     'Weddings',             'Church, garden, civil. Ask anything about the day.', 1),
  ('debuts',       'Debuts',               'Eighteenth birthdays, from simple to grand.',        2),
  ('christenings', 'Christenings',         'Binyag plans, ninongs and ninangs.',                 3),
  ('planning',     'Planning',             'Timelines, checklists and who does what.',           4),
  ('budget',       'Budget',               'Where the money goes, and where to save.',           5),
  ('culture',      'Culture & traditions', 'Pamamanhikan, sponsors, customs and manners.',       6),
  ('suppliers',    'Suppliers’ corner',    'Suppliers and coordinators talk shop.',              7),
  ('reunions',     'Reunions',             'Family and batch reunions.',                         8)
ON CONFLICT (space_key) DO NOTHING;

-- ---------------------------------------------------------------------------
-- A post's space
-- ---------------------------------------------------------------------------
ALTER TABLE public.creator_chapters
  ADD COLUMN IF NOT EXISTS space_key TEXT NULL REFERENCES public.article_spaces(space_key) ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS creator_chapters_space_idx
  ON public.creator_chapters (space_key, published_at DESC) WHERE space_key IS NOT NULL;

COMMENT ON COLUMN public.creator_chapters.space_key IS
  'The Articles space a post sits in (article_spaces). Asked first in Write a post; NULL for older posts and '
  'Setnayan''s own, which show under All.';

-- ---------------------------------------------------------------------------
-- Following a space
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.article_space_follows (
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  space_key  TEXT        NOT NULL REFERENCES public.article_spaces(space_key) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, space_key)
);

ALTER TABLE public.article_space_follows ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS article_space_follows_space_idx ON public.article_space_follows (space_key);

COMMENT ON TABLE public.article_space_follows IS
  'Which Articles spaces a person follows (drawing 5 Dec 2026: Follow · Feed All · Following). Own rows only; '
  'nobody reads who follows what.';

-- Own-row read · own-row insert (a real space only) · own-row delete.
DROP POLICY IF EXISTS article_space_follows_own_read ON public.article_space_follows;
CREATE POLICY article_space_follows_own_read ON public.article_space_follows
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS article_space_follows_own_insert ON public.article_space_follows;
CREATE POLICY article_space_follows_own_insert ON public.article_space_follows
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.article_spaces s WHERE s.space_key = article_space_follows.space_key)
  );

DROP POLICY IF EXISTS article_space_follows_own_delete ON public.article_space_follows;
CREATE POLICY article_space_follows_own_delete ON public.article_space_follows
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON public.article_space_follows FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.article_space_follows TO authenticated;
