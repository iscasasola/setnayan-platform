-- a_supplier_counts_the_parts_it_serves
-- Created via `pnpm migration:new`. Idempotent.
--
-- 🎉💸 A PER-HEAD SERVICE COUNTS ONLY THE GUESTS GOING TO THE PARTS IT SERVES (owner 30 Nov 2026: "Yes, follow parts";
-- approved drawing v4 frame 4; "sometime a supplier will have their service for a reception not for all attendees").
--
-- ONE new column and the rule that reads it — NOT a second headcount:
--   event_vendor_count_rules.chapter_ids — the invitation chapters this booking serves; empty = every part (as today).
--   The count rule gains one more narrowing next to roles and groups: a guest counts for a service that serves chapters
--   only when they are INVITED to at least one of them (no `guest_chapter_not_invited` row) and have not answered NO to
--   every one they are invited to (`guest_chapter_replies.attending = false`). A guest who has not replied to a part
--   counts as invited to it. The base is unchanged: only the guests the readers already count as attending.
--   A chapter that left the invitation (or was deleted) drops out of the rule at read time; if none is left, the rule
--   narrows nothing.
--
-- It rides the helper the three supplier readers and the quote already subtract (`event_vendor_left_out` →
-- `guests_not_counted_for_services`), so get_vendor_event_brief / get_vendor_catering_metrics / get_vendor_seat_plan,
-- `quote_guest_count` and the quote that follows it all move together. A chapter answer changing moves the quote the same
-- way a guest answer does (statement triggers below). NO price field is touched.
--
-- WHO SEES WHAT (unchanged): the couple writes the rule; a supplier gets numbers plus the rule's words — now the chapter
-- NAMES it serves, never a guest.
--
-- Held by apps/web/tests/db/a-supplier-counts-the-parts-it-serves.db.test.ts and apps/web/lib/a-supplier-counts-the-parts-it-serves.test.ts.

BEGIN;

ALTER TABLE public.event_vendor_count_rules
  ADD COLUMN IF NOT EXISTS chapter_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

COMMENT ON COLUMN public.event_vendor_count_rules.chapter_ids IS
  'The invitation chapters this per-head service serves (owner 2026-11-30); empty = every part. A guest counts only when invited to one and not answered no to all invited. Read through event_vendor_left_out.';

-- ── 1 · The chapters of a rule that are still on the invitation ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.event_vendor_chapter_ids(p_event_id UUID, p_ids UUID[])
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(ARRAY(
    SELECT b.block_id
      FROM public.event_schedule_blocks b
     WHERE b.event_id = p_event_id
       AND b.block_id = ANY (COALESCE(p_ids, ARRAY[]::UUID[]))
       AND b.on_invitation
       AND b.parent_block_id IS NULL
       AND b.visibility <> 'coordinator_only'
     ORDER BY b.block_id
  ), ARRAY[]::UUID[]);
$$;
REVOKE ALL ON FUNCTION public.event_vendor_chapter_ids(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_vendor_chapter_ids(UUID, UUID[]) TO service_role;

-- ── 2 · Does this guest count for ANY of these parts? (invited, and not a no on every invited one) ──────────────────
CREATE OR REPLACE FUNCTION public.guest_counts_for_chapters(p_guest_id UUID, p_chapter_ids UUID[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM unnest(COALESCE(p_chapter_ids, ARRAY[]::UUID[])) AS c
     WHERE NOT EXISTS (SELECT 1 FROM public.guest_chapter_not_invited n WHERE n.guest_id = p_guest_id AND n.block_id = c)
       AND NOT EXISTS (SELECT 1 FROM public.guest_chapter_replies r WHERE r.guest_id = p_guest_id AND r.block_id = c AND NOT r.attending)
  );
$$;
REVOKE ALL ON FUNCTION public.guest_counts_for_chapters(UUID, UUID[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guest_counts_for_chapters(UUID, UUID[]) TO service_role;

-- ── 3 · The rule's shape: keep only this event's invitation chapters (a mode of "everyone" keeps them too) ─────────
CREATE OR REPLACE FUNCTION public.event_vendor_count_rules_shape()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_event UUID;
  v_check BOOLEAN := FALSE;
BEGIN
  SELECT ev.event_id INTO v_event FROM public.event_vendors ev WHERE ev.vendor_id = NEW.event_vendor_id;
  IF v_event IS NULL THEN
    RAISE EXCEPTION 'That service is not on this event.' USING ERRCODE = '23503';
  END IF;
  -- A rule is set only on a per-head service. A pure removal (a deleted group dropping out) never re-asks.
  IF TG_OP = 'INSERT' THEN
    v_check := TRUE;
  ELSIF NEW.mode IS DISTINCT FROM OLD.mode
     OR NEW.roles IS DISTINCT FROM OLD.roles
     OR NOT (NEW.group_ids <@ OLD.group_ids)
     OR NOT (NEW.chapter_ids <@ OLD.chapter_ids) THEN
    v_check := TRUE;
  END IF;
  IF v_check AND NOT public.event_vendor_counts_per_head(NEW.event_vendor_id) THEN
    RAISE EXCEPTION 'That service is not priced per head, so it counts nobody.' USING ERRCODE = '23514';
  END IF;
  NEW.event_id := v_event;
  NEW.chapter_ids := public.event_vendor_chapter_ids(v_event, NEW.chapter_ids);
  IF NEW.mode = 'all' THEN
    NEW.roles := ARRAY[]::public.guest_role[];
    NEW.group_ids := ARRAY[]::UUID[];
  ELSE
    NEW.roles := ARRAY(SELECT DISTINCT r FROM unnest(NEW.roles) AS r ORDER BY r);
    -- Only this event's own groups.
    NEW.group_ids := ARRAY(
      SELECT DISTINCT x FROM unnest(NEW.group_ids) AS x
       WHERE EXISTS (SELECT 1 FROM public.guest_groups gg WHERE gg.group_id = x AND gg.event_id = v_event)
       ORDER BY x
    );
  END IF;
  NEW.updated_at := NOW();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.event_vendor_count_rules_shape() FROM PUBLIC, anon, authenticated;

-- ── 4 · Who one booking leaves out — ticked, outside its rule, or outside the parts it serves ───────────────────────
CREATE OR REPLACE FUNCTION public.event_vendor_left_out(p_event_id UUID, p_event_vendor_id UUID)
RETURNS TABLE (guest_id UUID, outside_rule BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH ev AS (
    SELECT e.vendor_id
      FROM public.event_vendors e
     WHERE e.vendor_id = p_event_vendor_id
       AND e.event_id = p_event_id
       AND public.event_vendor_counts_per_head(e.vendor_id)
  ), r AS (
    SELECT cr.mode, cr.roles, cr.group_ids,
           public.event_vendor_chapter_ids(p_event_id, cr.chapter_ids) AS chapters
      FROM public.event_vendor_count_rules cr
      JOIN ev ON ev.vendor_id = cr.event_vendor_id
     WHERE cr.mode <> 'all' OR cardinality(cr.chapter_ids) > 0
  ), gs AS (
    SELECT g.guest_id,
           CASE
             WHEN r.mode IS NULL THEN FALSE
             ELSE
               CASE
                 WHEN r.mode = 'all' THEN FALSE
                 ELSE COALESCE(
                   (g.role = ANY (r.roles)
                    OR COALESCE(g.extra_roles, ARRAY[]::public.guest_role[]) && r.roles
                    OR EXISTS (
                      SELECT 1 FROM public.guest_group_memberships m
                       WHERE m.guest_id = g.guest_id AND m.group_id = ANY (r.group_ids)
                    )) = (r.mode = 'except'),
                   FALSE)
               END
               OR (cardinality(r.chapters) > 0 AND NOT public.guest_counts_for_chapters(g.guest_id, r.chapters))
           END AS outside
      FROM public.guests g
      CROSS JOIN ev
      LEFT JOIN r ON TRUE
     WHERE g.event_id = p_event_id
  )
  SELECT gs.guest_id, gs.outside
    FROM gs
   WHERE gs.outside
      OR EXISTS (
        SELECT 1 FROM public.guest_not_counted_for n
         WHERE n.guest_id = gs.guest_id AND n.event_vendor_id = p_event_vendor_id
      );
$$;
REVOKE ALL ON FUNCTION public.event_vendor_left_out(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_vendor_left_out(UUID, UUID) TO service_role;

-- ── 5 · The supplier's tile: the same numbers, plus the NAMES of the parts the service serves ───────────────────────
CREATE OR REPLACE FUNCTION public.get_vendor_headcount_rule(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile_ids UUID[];
  v_booked      UUID[];
  v_first       UUID;
  v_category    TEXT;
  v_mode        TEXT;
  v_roles       public.guest_role[];
  v_groups      UUID[];
  v_chapters    UUID[];
BEGIN
  SELECT ARRAY(
    SELECT vp.vendor_profile_id FROM public.vendor_profiles vp WHERE vp.user_id = auth.uid()
    UNION
    SELECT tm.vendor_profile_id FROM public.vendor_team_members tm WHERE tm.user_id = auth.uid()
  ) INTO v_profile_ids;
  IF COALESCE(array_length(v_profile_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'not_a_vendor' USING ERRCODE = '42501';
  END IF;

  SELECT ARRAY_AGG(ev.vendor_id ORDER BY ev.vendor_id)
    INTO v_booked
    FROM public.event_vendors ev
   WHERE ev.event_id = p_event_id
     AND ev.marketplace_vendor_id = ANY (v_profile_ids)
     AND ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete');
  IF v_booked IS NULL THEN
    RAISE EXCEPTION 'not_booked' USING ERRCODE = '42501';
  END IF;

  -- The per-head booking whose rule is told (a shop holds one booking per event).
  SELECT ev.vendor_id, ev.category::TEXT INTO v_first, v_category
    FROM public.event_vendors ev
   WHERE ev.vendor_id = ANY (v_booked) AND public.event_vendor_counts_per_head(ev.vendor_id)
   ORDER BY ev.vendor_id
   LIMIT 1;
  IF v_first IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT cr.mode, cr.roles, cr.group_ids, cr.chapter_ids INTO v_mode, v_roles, v_groups, v_chapters
    FROM public.event_vendor_count_rules cr WHERE cr.event_vendor_id = v_first;

  RETURN public.event_vendor_headcount(p_event_id, v_booked) || jsonb_build_object(
    'category', v_category,
    'mode', COALESCE(v_mode, 'all'),
    'roles', to_jsonb(COALESCE(v_roles, ARRAY[]::public.guest_role[])),
    -- The groups' LABELS (the couple's words, "Kids") — never who is in them.
    'groups', COALESCE((
      SELECT jsonb_agg(gg.label ORDER BY gg.label)
        FROM public.guest_groups gg
       WHERE gg.event_id = p_event_id AND gg.group_id = ANY (COALESCE(v_groups, ARRAY[]::UUID[]))
    ), '[]'::jsonb),
    -- The parts the service serves, by NAME (the couple's chapters) — never who is in them.
    'chapters', COALESCE((
      SELECT jsonb_agg(b.label ORDER BY b.start_at)
        FROM public.event_schedule_blocks b
       WHERE b.event_id = p_event_id
         AND b.block_id = ANY (public.event_vendor_chapter_ids(p_event_id, COALESCE(v_chapters, ARRAY[]::UUID[])))
    ), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_vendor_headcount_rule(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_vendor_headcount_rule(UUID) TO authenticated, service_role;

-- ── 6 · The couple's numbers: every per-head service, its rule (now with its parts), the parts, the roster ──────────
CREATE OR REPLACE FUNCTION public.get_event_service_counts(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT (
       p_event_id IN (SELECT public.current_couple_event_ids())
       OR public.is_admin()
       OR p_event_id IN (SELECT l.event_id FROM public.current_moderator_area_levels('guest_list') l WHERE l.level IS NOT NULL)
     ) THEN
    RAISE EXCEPTION 'not_allowed' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'services', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', ev.vendor_id,
          'category', ev.category::TEXT,
          'shop', ev.vendor_name,
          'status', ev.status::TEXT,
          'booked', ev.status IN ('contracted', 'deposit_paid', 'delivered', 'complete'),
          'mode', COALESCE(cr.mode, 'all'),
          'roles', to_jsonb(COALESCE(cr.roles, ARRAY[]::public.guest_role[])),
          'group_ids', to_jsonb(COALESCE(cr.group_ids, ARRAY[]::UUID[])),
          'chapter_ids', to_jsonb(public.event_vendor_chapter_ids(p_event_id, COALESCE(cr.chapter_ids, ARRAY[]::UUID[])))
        ) || public.event_vendor_headcount(p_event_id, ARRAY[ev.vendor_id])
        ORDER BY ev.category::TEXT, ev.vendor_name, ev.vendor_id
      )
        FROM public.event_vendors ev
        LEFT JOIN public.event_vendor_count_rules cr ON cr.event_vendor_id = ev.vendor_id
       WHERE ev.event_id = p_event_id
         AND ev.archived_at IS NULL
         AND public.event_vendor_counts_per_head(ev.vendor_id)
    ), '[]'::jsonb),
    'groups', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', gg.group_id, 'label', gg.label) ORDER BY gg.label)
        FROM public.guest_groups gg WHERE gg.event_id = p_event_id
    ), '[]'::jsonb),
    -- The parts guests are asked about (the invitation's chapters), in the day's order.
    'chapters', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', b.block_id, 'label', b.label) ORDER BY b.start_at, b.block_id)
        FROM public.event_schedule_blocks b
       WHERE b.event_id = p_event_id AND b.on_invitation AND b.parent_block_id IS NULL AND b.visibility <> 'coordinator_only'
    ), '[]'::jsonb),
    'roster', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'r', to_jsonb(ARRAY[g.role] || COALESCE(g.extra_roles, ARRAY[]::public.guest_role[])),
        'g', COALESCE((SELECT jsonb_agg(m.group_id) FROM public.guest_group_memberships m WHERE m.guest_id = g.guest_id), '[]'::jsonb),
        't', COALESCE((SELECT jsonb_agg(n.event_vendor_id) FROM public.guest_not_counted_for n WHERE n.guest_id = g.guest_id), '[]'::jsonb),
        -- the invitation chapters this guest counts for (invited, and not a no) — ids only, like the roles and groups.
        'c', COALESCE((
          SELECT jsonb_agg(b.block_id ORDER BY b.block_id)
            FROM public.event_schedule_blocks b
           WHERE b.event_id = p_event_id AND b.on_invitation AND b.parent_block_id IS NULL AND b.visibility <> 'coordinator_only'
             AND public.guest_counts_for_chapters(g.guest_id, ARRAY[b.block_id])
        ), '[]'::jsonb)
      ))
        FROM public.guests g
       WHERE g.event_id = p_event_id AND g.deleted_at IS NULL AND g.entry_source <> 'self_added_unlisted'
         AND NOT g.passed_away AND g.represented_by_guest_id IS NULL
         AND g.rsvp_status = 'attending'
    ), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_event_service_counts(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_event_service_counts(UUID) TO authenticated, service_role;

-- ── 7 · A chapter answer moves the quote the way a guest answer does ─────────────────────────────────────────────────
DROP TRIGGER IF EXISTS guest_chapter_replies_move_the_quote_ins ON public.guest_chapter_replies;
CREATE TRIGGER guest_chapter_replies_move_the_quote_ins AFTER INSERT ON public.guest_chapter_replies
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.tg_guest_list_moves_the_quote();
DROP TRIGGER IF EXISTS guest_chapter_replies_move_the_quote_upd ON public.guest_chapter_replies;
CREATE TRIGGER guest_chapter_replies_move_the_quote_upd AFTER UPDATE ON public.guest_chapter_replies
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.tg_guest_list_moves_the_quote();
DROP TRIGGER IF EXISTS guest_chapter_replies_move_the_quote_del ON public.guest_chapter_replies;
CREATE TRIGGER guest_chapter_replies_move_the_quote_del AFTER DELETE ON public.guest_chapter_replies
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.tg_guest_list_moves_the_quote();
DROP TRIGGER IF EXISTS guest_chapter_not_invited_move_the_quote_ins ON public.guest_chapter_not_invited;
CREATE TRIGGER guest_chapter_not_invited_move_the_quote_ins AFTER INSERT ON public.guest_chapter_not_invited
  REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.tg_guest_list_moves_the_quote();
DROP TRIGGER IF EXISTS guest_chapter_not_invited_move_the_quote_del ON public.guest_chapter_not_invited;
CREATE TRIGGER guest_chapter_not_invited_move_the_quote_del AFTER DELETE ON public.guest_chapter_not_invited
  REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.tg_guest_list_moves_the_quote();

-- ── The fence must still be there ────────────────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF has_function_privilege('authenticated', 'public.event_vendor_left_out(uuid, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'event_vendor_left_out names guests — no browser role may call it';
  END IF;
  IF has_function_privilege('authenticated', 'public.guest_counts_for_chapters(uuid, uuid[])', 'EXECUTE') THEN
    RAISE EXCEPTION 'guest_counts_for_chapters names a guest — no browser role may call it';
  END IF;
END $$;

COMMIT;
