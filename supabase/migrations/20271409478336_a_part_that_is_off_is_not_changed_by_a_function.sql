-- a_part_that_is_off_is_not_changed_by_a_function
-- The rule of 20271408419736 and 20271408436528, for the functions that run as their owner and for one table: a seat
-- changes only the part it may see. The hosts, a coordinator at work, the shops, the guests and the server keep what they do.

-- 1 · Every function that asks "may this helper change this part" also asks whether the part is Off. Each caller names its
-- own part already: Suppliers (acknowledge_handover, chat_may_write), Photos (the wall's four and a shop's challenge) and
-- the Mood Board (the four of a finished part). A seat nobody limited, with the part On, is answered as before.
CREATE OR REPLACE FUNCTION public.helper_may_change(p_event_id UUID, p_area TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(p_event_id NOT IN (SELECT public.seat_closed_event_ids(p_area)), TRUE)
     AND (NOT COALESCE(public.is_limited_helper(p_event_id), FALSE)
          OR COALESCE(public.moderator_area_level(p_event_id, p_area) = 'edit', FALSE));
$$;
COMMENT ON FUNCTION public.helper_may_change(UUID, TEXT) IS
  'False for a limited helper the hosts did not set to Edit on this area, and for a seat whose area is Off. It is a refusal, never a permission: ask it beside a membership check.';

-- 2 · Four functions with a check of their own get one line more. Written over each as it stands, so the rest of it is
-- whatever the newest version gave it.
DO $do$
DECLARE
  v_row record;
  v_def text;
BEGIN
  FOR v_row IN
    SELECT * FROM (VALUES
      -- Photos. The server builds a guest's board with nobody signed in, and is not asked.
      ('public.ensure_papic_board(uuid)',
       E'    RAISE EXCEPTION ''not authorized to build the Papic board for event %'', p_event_id;\n  END IF;\n',
       E'    RAISE EXCEPTION ''not authorized to build the Papic board for event %'', p_event_id;\n  END IF;\n'
       || E'  IF NOT public.is_admin() AND p_event_id IN (SELECT public.seat_closed_event_ids(''photos'')) THEN\n'
       || E'    RAISE EXCEPTION ''not authorized to build the Papic board for this event'' USING ERRCODE = ''42501'';\n  END IF;\n'),
      ('public.ensure_papic_auto_missions(uuid)',
       E'  RETURN public.papic_generate_booth_missions_unchecked(p_event_id);\n',
       E'  IF NOT public.is_admin() AND p_event_id IN (SELECT public.seat_closed_event_ids(''photos'')) THEN\n'
       || E'    RAISE EXCEPTION ''not authorized to generate missions for this event'' USING ERRCODE = ''42501'';\n  END IF;\n\n'
       || E'  RETURN public.papic_generate_booth_missions_unchecked(p_event_id);\n'),
      -- The guest list, read by a seat at any level of it.
      ('public.generate_event_connections(uuid,uuid)',
       E'           AND m.role_subtype <> ''viewer''\n',
       E'           AND m.role_subtype <> ''viewer''\n           AND public.moderator_area_level(p_event_id, ''guest_list'') IS NOT NULL\n'),
      -- The Schedule: a supplier's call time is told to the seats that read it, and to the supplier. (A coordinator
      -- who is a member without a seat is answered as before.)
      ('public.chat_call_time_for(uuid,uuid)',
       E'p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids())',
       E'(p_event_id IN (SELECT public.current_couple_or_coordinator_event_ids())\n'
       || E'                    AND (p_event_id IN (SELECT public.current_couple_event_ids())\n'
       || E'                         OR p_event_id NOT IN (SELECT public.current_moderator_event_ids())\n'
       || E'                         OR public.moderator_area_level(p_event_id, ''schedule'') IS NOT NULL))')
    ) AS x(fn, was, now)
  LOOP
    v_def := pg_get_functiondef(v_row.fn::regprocedure);
    CONTINUE WHEN position(v_row.now IN v_def) > 0;
    IF array_length(string_to_array(v_def, v_row.was), 1) IS DISTINCT FROM 2 THEN
      RAISE EXCEPTION '%: the line to add to is not where it was', v_row.fn;
    END IF;
    EXECUTE replace(v_def, v_row.was, v_row.now);
  END LOOP;
END
$do$;

-- 3 · What a supplier sent for the story. Only the couple reads this table with their own session: the page shows it to a
-- co-host after its own door, with the server's key. So no reading rule could close the writing, and it asks the Hub here.
-- A shop keeps its own rows.
DROP POLICY IF EXISTS pt_upd_editorial_vendor_media ON public.editorial_vendor_media;
CREATE POLICY pt_upd_editorial_vendor_media ON public.editorial_vendor_media AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (event_id NOT IN (SELECT public.seat_closed_event_ids('invitations'))
         OR vendor_profile_id IN (SELECT public.current_vendor_ids()));

-- 4 · Which guest a shop scanned is of the guest list. A helper without it is refused already (off_read_…); a
-- coordinator the hosts switched Off is refused here. A person of the shop keeps the shop's own rows.
DROP POLICY IF EXISTS so_read_supplier_scan_claims ON public.supplier_scan_claims;
CREATE POLICY so_read_supplier_scan_claims ON public.supplier_scan_claims AS RESTRICTIVE FOR SELECT TO authenticated
  USING (event_id NOT IN (SELECT public.switched_off_event_ids())
         OR vendor_profile_id IN (SELECT public.current_vendor_ids()));
