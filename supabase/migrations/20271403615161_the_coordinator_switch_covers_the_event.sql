-- the_coordinator_switch_covers_the_event
-- The hosts have one switch for their coordinator. Off means "they see only what you first shared" (7 Oct 2026):
-- the event itself, the Hub and the Mood Board to look at, their own seat, and what they hold as a booked supplier.
-- Everything else closes, to read and to change, until the hosts switch it on again. The rules already ask
-- `seat_closed_event_ids` which parts a seat opens (20271403505218); this adds the switch to its answer.

-- The events whose coordinator switch is Off for the caller: a coordinator's seat with an `areas` map that opens
-- nothing past a look at the Hub and the Mood Board. A seat with no map, or with any other part open, is not Off.
CREATE OR REPLACE FUNCTION public.switched_off_event_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND m.role_subtype = 'wedding_planner_external'
     AND jsonb_typeof(m.permissions_json -> 'areas') = 'object'
     AND NOT EXISTS (
       SELECT 1
         FROM jsonb_each_text(CASE WHEN jsonb_typeof(m.permissions_json -> 'areas') = 'object' THEN m.permissions_json -> 'areas' ELSE '{}'::jsonb END) a
        WHERE COALESCE(a.value, '') <> ''
          AND (a.key NOT IN ('invitations', 'mood_board')
               OR (a.value = 'edit'
                   -- The switch has no line for the Hub: with every planning part saved Off, a saved Hub Edit waits too.
                   AND NOT (a.key = 'invitations' AND (m.permissions_json -> 'areas') ?& ARRAY['guest_list', 'seat_plan', 'schedule', 'vendors'])))
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple'
     );
$function$;
REVOKE ALL ON FUNCTION public.switched_off_event_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.switched_off_event_ids() TO authenticated, service_role;

-- A part's level for the caller: as before, and the Hub at View while the switch is Off.
CREATE OR REPLACE FUNCTION public.moderator_area_level(p_event_id uuid, p_area text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
           WHEN s.role_subtype = 'wedding_planner_external'
            AND p_area IN ('payments', 'photos')
            AND public.supplier_proposes_only_for(p_event_id, s.user_id)
             THEN NULL
           WHEN s.lvl = 'edit'
            AND s.role_subtype = 'wedding_planner_external'
            AND public.supplier_proposes_only_for(p_event_id, s.user_id)
             THEN 'view'
           -- Switched Off, the Hub is there to look at.
           WHEN s.lvl = 'edit' AND p_area = 'invitations'
            AND p_event_id IN (SELECT public.switched_off_event_ids())
             THEN 'view'
           ELSE s.lvl
         END
    FROM (
      SELECT m.role_subtype,
             m.user_id,
             CASE
               WHEN m.permissions_json -> 'areas' ? p_area
                 THEN NULLIF(m.permissions_json -> 'areas' ->> p_area, '')
               WHEN m.permissions_json ? 'areas'
                 THEN NULL
               WHEN p_area = 'budget'
                 THEN CASE WHEN COALESCE((m.permissions_json ->> 'checkout')::boolean, FALSE)
                           THEN 'view' ELSE NULL END
               WHEN p_area = 'mood_board' THEN 'view'
               WHEN p_area IN ('guest_list', 'seat_plan', 'schedule', 'vendors', 'invitations')
                 THEN CASE WHEN COALESCE((m.permissions_json ->> 'edit_all')::boolean, FALSE)
                           THEN 'edit' ELSE 'view' END
               ELSE NULL
             END AS lvl
        FROM public.event_moderators m
       WHERE m.event_id = p_event_id
         AND m.user_id = auth.uid()
         AND m.accepted_at IS NOT NULL
         AND m.removed_at IS NULL
       LIMIT 1
    ) s;
$function$;

-- Which parts are not open to the caller's seat: a supplier's seat, and a coordinator the hosts switched Off.
CREATE OR REPLACE FUNCTION public.seat_closed_event_ids(p_area text)
RETURNS SETOF uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND (public.seat_is_a_suppliers(m.event_id, m.user_id)
          OR m.event_id IN (SELECT public.switched_off_event_ids()))
     AND (p_area IS NULL OR public.moderator_area_level(m.event_id, p_area) IS NULL)
  -- A helper's saved Off on the Hub or the Mood Board (20271403608614).
  UNION ALL
  SELECT m.event_id
    FROM public.event_moderators m
   WHERE p_area IN ('invitations', 'mood_board')
     AND m.user_id = auth.uid()
     AND m.accepted_at IS NOT NULL
     AND m.removed_at IS NULL
     AND m.role_subtype IN ('viewer', 'family_helper')
     AND jsonb_typeof(m.permissions_json -> 'areas') = 'object'
     AND (m.permissions_json -> 'areas') ? p_area
     AND COALESCE(m.permissions_json -> 'areas' ->> p_area, '') = ''
     AND NOT EXISTS (
       SELECT 1 FROM public.event_members c
        WHERE c.event_id = m.event_id AND c.user_id = m.user_id AND c.member_type = 'couple');
$function$;

-- A colour the coordinator was allowed to change waits for the switch too.
CREATE OR REPLACE FUNCTION public.apply_colour_change(p_event_id uuid, p_domain text, p_target_kind text, p_target_key text, p_target_index smallint, p_new_value text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid        UUID := auth.uid();
  v_actor_kind TEXT;
  v_vendor_id  UUID;
  v_label      TEXT;
  v_palette    JSONB;
  v_after      JSONB;
  v_arr        JSONB;
  v_old        TEXT;
  v_rd         JSONB;
  v_new        TEXT;
  v_change_id  UUID;
  v_landed     TEXT;
BEGIN
  IF p_event_id IS NULL OR p_domain IS NULL OR p_target_kind IS NULL
     OR p_target_key IS NULL OR p_new_value IS NULL THEN
    RETURN jsonb_build_object('status', 'bad_input');
  END IF;

  -- 🔑 NO ANONYMOUS AND NO SERVER-CONTEXT WRITES. A grant belongs to a person
  -- or a shop; "the server is asking" cannot hold one, so a NULL uid here is
  -- not a trusted context, it is an unanswerable question.
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'no_colour_grant' USING ERRCODE = '42501';
  END IF;

  v_new := upper(btrim(p_new_value));
  IF v_new !~ '^#[0-9A-F]{6}$' THEN
    RETURN jsonb_build_object('status', 'bad_colour');
  END IF;

  -- ══ WHO IS ASKING, AND MAY THEY ═══════════════════════════════════════
  -- A booked supplier holding an ACTIVE grant in this domain…
  SELECT 'vendor', g.vendor_id
    INTO v_actor_kind, v_vendor_id
    FROM public.event_colour_grants g
   WHERE g.event_id = p_event_id
     AND g.domain   = p_domain
     AND g.is_active
     AND g.vendor_id IN (SELECT public.current_vendor_event_vendor_ids())
   LIMIT 1;

  -- …or a coordinator holding one. Checked second and only if the first found
  -- nothing, so one person cannot be both and get two bites.
  IF v_actor_kind IS NULL THEN
    SELECT 'coordinator'
      INTO v_actor_kind
      FROM public.event_colour_grants_coordinator h
     WHERE h.event_id = p_event_id
       AND h.domain   = p_domain
       AND h.is_active
       AND h.user_id  = v_uid
       AND h.event_id NOT IN (SELECT public.switched_off_event_ids())
     LIMIT 1;
  END IF;

  -- 🛑 THE REFUSAL. `is_active = FALSE` lands here exactly like "never
  -- granted", which is the point: turning the switch off stops the write at
  -- the database, not merely by hiding a control.
  IF v_actor_kind IS NULL THEN
    RAISE EXCEPTION 'no_colour_grant' USING ERRCODE = '42501';
  END IF;

  -- ══ IS THE TARGET INSIDE THE LANE ═════════════════════════════════════
  -- A florist holding 'florals' asking for 'reception' dies here, in SQL,
  -- whatever the screen offered.
  IF NOT public.colour_domain_covers(p_domain, p_target_kind, p_target_key) THEN
    RAISE EXCEPTION 'target_outside_lane' USING ERRCODE = '42501';
  END IF;

  -- Who to print on the log row, resolved now because the booking may be gone
  -- when somebody reads it.
  IF v_actor_kind = 'vendor' THEN
    SELECT ev.vendor_name INTO v_label
      FROM public.event_vendors ev WHERE ev.vendor_id = v_vendor_id;
  ELSE
    SELECT COALESCE(NULLIF(btrim(u.display_name), ''), 'Your coordinator')
      INTO v_label FROM public.users u WHERE u.user_id = v_uid;
  END IF;

  -- ══ THE WRITE ═════════════════════════════════════════════════════════
  SELECT COALESCE(e.role_palette, '{}'::jsonb) INTO v_palette
    FROM public.events e WHERE e.event_id = p_event_id FOR UPDATE;
  IF v_palette IS NULL THEN
    RETURN jsonb_build_object('status', 'event_not_found');
  END IF;

  IF p_target_kind = 'palette' THEN
    IF p_target_index IS NULL OR p_target_index < 0 THEN
      RETURN jsonb_build_object('status', 'bad_input');
    END IF;
    v_arr := v_palette -> p_target_key;
    -- 🔑 A SLOT IS CHANGED, NEVER CREATED. Adding a colour to a role is the
    -- couple's own act (it changes how many colours that role has). Refusing
    -- here is also what lets `reject` be a clean in-place restore instead of
    -- an array splice — see event_colour_changes_palette_has_prior.
    IF v_arr IS NULL OR jsonb_typeof(v_arr) <> 'array'
       OR jsonb_array_length(v_arr) <= p_target_index THEN
      RETURN jsonb_build_object('status', 'no_such_slot');
    END IF;
    v_old := v_arr ->> p_target_index;
    IF v_old IS NULL THEN
      RETURN jsonb_build_object('status', 'no_such_slot');
    END IF;
    IF upper(v_old) = v_new THEN
      RETURN jsonb_build_object('status', 'unchanged');
    END IF;
    v_palette := jsonb_set(
      v_palette, ARRAY[p_target_key, p_target_index::TEXT], to_jsonb(v_new), FALSE);
  ELSE
    IF p_target_index IS NOT NULL THEN
      RETURN jsonb_build_object('status', 'bad_input');
    END IF;
    v_rd := COALESCE(v_palette -> 'room_dressing', '{}'::jsonb);
    IF jsonb_typeof(v_rd) <> 'object' THEN v_rd := '{}'::jsonb; END IF;
    -- NULL is legal here and means "no override yet — it was following the
    -- majors". Reverting such a change removes the key again rather than
    -- freezing it at whatever the derived colour happened to be that day.
    v_old := v_rd ->> p_target_key;
    IF v_old IS NOT NULL AND upper(v_old) = v_new THEN
      RETURN jsonb_build_object('status', 'unchanged');
    END IF;
    -- 🪤 `jsonb_set` CANNOT CREATE AN INTERMEDIATE OBJECT. With a two-element
    -- path, if `room_dressing` is absent it returns the input UNCHANGED and
    -- raises nothing — so the UPDATE below would have written the palette back
    -- exactly as it found it and reported success. Measured on a real board:
    -- most events carry no `room_dressing` key at all until somebody overrides
    -- a field, which is precisely the FIRST change a florist would ever make.
    -- The read-back further down caught it (it returned `frozen`, which was
    -- the wrong reason but the right refusal); this is the fix.
    IF jsonb_typeof(v_palette -> 'room_dressing') IS DISTINCT FROM 'object' THEN
      v_palette := jsonb_set(v_palette, '{room_dressing}', '{}'::jsonb, TRUE);
    END IF;
    v_palette := jsonb_set(
      v_palette, ARRAY['room_dressing', p_target_key], to_jsonb(v_new), TRUE);
  END IF;

  UPDATE public.events
     SET role_palette          = v_palette,
         mood_board_updated_at = NOW()
   WHERE event_id = p_event_id;

  -- ══ 🔑 DID IT ACTUALLY LAND ═══════════════════════════════════════════
  -- MB12's `events_hold_part_finalization_freeze` is a BEFORE UPDATE trigger
  -- that puts every AGREED part's colours back on EVERY write to
  -- role_palette, from every path — including this one, and correctly so: a
  -- supplier who signed off on a design must not have it moved under them.
  -- But the trigger reverts silently, inside the statement, and the UPDATE
  -- still reports success. Without this read-back a vendor would be told
  -- "saved", the log would carry a change that never happened, and the board
  -- would show the old colour. So the result is MEASURED, not assumed.
  SELECT COALESCE(e.role_palette, '{}'::jsonb) INTO v_after
    FROM public.events e WHERE e.event_id = p_event_id;
  IF p_target_kind = 'palette' THEN
    v_landed := v_after -> p_target_key ->> p_target_index;
  ELSE
    v_landed := v_after -> 'room_dressing' ->> p_target_key;
  END IF;
  IF v_landed IS NULL OR upper(v_landed) <> v_new THEN
    -- Nothing is logged and nothing is notified: nothing happened.
    RETURN jsonb_build_object('status', 'frozen', 'current', v_landed);
  END IF;

  INSERT INTO public.event_colour_changes
    (event_id, domain, target_kind, target_key, target_index,
     old_value, new_value, actor_kind, actor_user_id, vendor_id, actor_label)
  VALUES
    (p_event_id, p_domain, p_target_kind, p_target_key, p_target_index,
     CASE WHEN v_old IS NULL THEN NULL ELSE upper(v_old) END,
     v_new, v_actor_kind, v_uid, v_vendor_id, v_label)
  RETURNING change_id INTO v_change_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'change_id', v_change_id,
    'old_value', CASE WHEN v_old IS NULL THEN NULL ELSE upper(v_old) END,
    'new_value', v_new,
    'actor_label', v_label,
    'actor_kind', v_actor_kind);
END;
$function$;
