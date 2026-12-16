-- commit weld is one write
-- Created via `pnpm migration:new`. Idempotent (CREATE OR REPLACE; grants re-run safely).
--
-- 🪑 A JOINED SET'S SPOTS ARE SAVED IN ONE TRANSACTION (seating QA, PR #9108). The `commitWeld` server action
-- (apps/web/app/dashboard/[eventId]/seating/actions.ts) saves every piece of a weld, a joined set or a serpentine —
-- each table's (x_pos, y_pos, rotation_deg) — after Flip, Curve / S-curve or a connective snap. It used to send one
-- UPDATE per piece, so a failure midway left part of the set moved and part not. This does the whole batch in ONE
-- statement, inside one transaction, after checking the caller still holds the seating editor lock:
--   0. the caller holds a LIVE seating lock on the event (`assert_seating_lock_held`, optionally pinned to p_lock_id;
--      it raises check_violation 23514 'seating_lock_not_held' otherwise — the action maps that to SeatingLockError);
--   1. the batch is a non-empty array of at most 200 poses, each a table id and three numbers, no table twice;
--   2. every pose is written in one UPDATE, with the action's clamps (x/y to -300..900, rotation to 0..359).
-- Any refusal raises, so NOTHING is written. It never writes `link_group_id` (positioning, NOT linking). A table id
-- that is not this event's is simply not touched, exactly as the per-row writes behaved. Returns how many rows moved.
--
-- SECURITY INVOKER: the caller's own RLS on event_tables authorises every write, exactly as the action's direct writes
-- did (same precedent as apply_seat_plan, 20271366023002). anon cannot execute it.

BEGIN;

CREATE OR REPLACE FUNCTION public.commit_weld(
  p_event_id UUID,
  p_lock_id  UUID,
  p_poses    JSONB
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  r       JSONB;
  v_ids   TEXT[] := '{}';
  v_moved INTEGER;
BEGIN
  -- 0 · The caller holds the seating editor lock (same transaction as the write).
  PERFORM public.assert_seating_lock_held(p_event_id, p_lock_id);

  -- 1 · The batch is well formed.
  IF p_poses IS NULL OR jsonb_typeof(p_poses) <> 'array' OR jsonb_array_length(p_poses) = 0 THEN
    RAISE EXCEPTION 'commit_weld: empty weld batch';
  END IF;
  IF jsonb_array_length(p_poses) > 200 THEN
    RAISE EXCEPTION 'commit_weld: a weld moves at most 200 tables';
  END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(p_poses) LOOP
    IF jsonb_typeof(r) <> 'object'
       OR jsonb_typeof(r->'tableId') <> 'string'
       OR jsonb_typeof(r->'xPct') <> 'number'
       OR jsonb_typeof(r->'yPct') <> 'number'
       OR jsonb_typeof(r->'rotationDeg') <> 'number' THEN
      RAISE EXCEPTION 'commit_weld: weld pose must be a table id and numbers';
    END IF;
    IF (r->>'tableId') = ANY (v_ids) THEN
      RAISE EXCEPTION 'commit_weld: a table appears twice in one weld';
    END IF;
    v_ids := v_ids || (r->>'tableId');
  END LOOP;

  -- 2 · Every pose, one statement.
  UPDATE public.event_tables t
     SET x_pos        = LEAST(900, GREATEST(-300, p.x)),
         y_pos        = LEAST(900, GREATEST(-300, p.y)),
         rotation_deg = (((round(p.deg) % 360) + 360) % 360)::INTEGER,
         updated_at   = NOW()
    FROM (
      SELECT (e->>'tableId')::UUID          AS table_id,
             (e->>'xPct')::NUMERIC          AS x,
             (e->>'yPct')::NUMERIC          AS y,
             (e->>'rotationDeg')::NUMERIC   AS deg
        FROM jsonb_array_elements(p_poses) AS e
    ) p
   WHERE t.table_id = p.table_id
     AND t.event_id = p_event_id;
  GET DIAGNOSTICS v_moved = ROW_COUNT;
  RETURN v_moved;
END;
$$;

REVOKE ALL ON FUNCTION public.commit_weld(UUID, UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.commit_weld(UUID, UUID, JSONB) TO authenticated;

COMMENT ON FUNCTION public.commit_weld(UUID, UUID, JSONB) IS
  'Saves every piece of a welded set (x_pos, y_pos, rotation_deg) in ONE transaction, after assert_seating_lock_held; any refusal writes nothing. SECURITY INVOKER: the caller''s RLS on event_tables authorises the writes. Never writes link_group_id.';

COMMIT;
