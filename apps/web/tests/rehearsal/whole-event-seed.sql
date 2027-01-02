-- ONE WHOLE EVENT — the cast of `whole-event.spec.ts`: a couple with one wedding, a photographer they have not met, a
-- coordinator already on the event, and a guest who has not replied. Everything between them is done by the walk, on
-- the screens, so nothing here books, pays, chats or replies for anyone.
--
-- Run by `seed.mts` (psql, one transaction) in the THROW-AWAY stack only, after `seed.sql`; and by
-- `tests/db/the-whole-event-seed-fits-the-schema.db.test.ts` on the replayed schema. Reads one setting, `whole.cast`
-- (WHOLE_EVENT of fixture.ts plus the terms version and the tours). Amounts are fixture numbers, not prices.
DO $whole$
DECLARE
  c jsonb := current_setting('whole.cast')::jsonb;
  v_event uuid := (c->>'eventId')::uuid;
  v_people jsonb := '{}'::jsonb;
  v_id uuid;
  v_groom uuid;
  v_shop uuid;
  v_guest jsonb;
  r record;
BEGIN
  -- 1 · THE SIGN-INS (made through the auth server; the real trigger made each public.users row).
  FOR r IN SELECT * FROM jsonb_each(c->'accounts') LOOP
    SELECT id INTO v_id FROM auth.users WHERE lower(email) = lower(r.value->>'email');
    IF v_id IS NULL THEN RAISE EXCEPTION 'whole event seed: the % has no sign-in', r.key; END IF;
    v_people := v_people || jsonb_build_object(r.key, v_id);
    -- is_internal stays FALSE: an internal account passes every paid gate. is_test_account waives the booking fee, so
    -- the walk reaches the event without a fee payment. The caterer is billed like any shop: their yes makes a fee.
    UPDATE public.users
       SET first_name = split_part(r.value->>'fullName', ' ', 1),
           last_name = substr(r.value->>'fullName', length(split_part(r.value->>'fullName', ' ', 1)) + 2),
           display_name = r.value->>'fullName',
           terms_accepted_at = now(), terms_version = c->>'termsVersion',
           tour_seen_keys = ARRAY(SELECT jsonb_array_elements_text(c->'toursSeen')),
           is_test_account = (r.key <> 'caterer')
     WHERE user_id = v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'whole event seed: no public.users row for the %', r.key; END IF;
  END LOOP;

  -- 2 · WHAT IS SWITCHED ON for a rehearsal that must reach every feature: bookings, and the coordinator's day tools.
  -- Set before the app starts (it remembers these reads).
  UPDATE public.platform_settings SET bookings_open = true WHERE id = 1;
  UPDATE public.data_privacy_controls SET status = 'active'
   WHERE control_key IN ('coordinator_requests_inbox', 'coordinator_day_of_broadcast', 'coordinator_run_of_show');

  -- 2b · SETNAYAN'S OWN SIDE of an order: one team member who holds the payments desk, and an account to be paid into.
  UPDATE public.users SET is_team_member = true WHERE user_id = (v_people->>'team')::uuid;
  INSERT INTO public.admin_scopes (user_id, area, level) VALUES ((v_people->>'team')::uuid, 'payments', 'basic');
  UPDATE public.platform_settings
     SET receiving_accounts = '[{"id":"bdo","kind":"bank","label":"BDO","account_name":"Fixture Setnayan","number":"0000-0000-00","enabled":true}]'::jsonb,
         default_vat_rate_pct = 0 -- as live: Setnayan is not VAT-registered; a new database starts at the column's 12
   WHERE id = 1;

  -- 3 · THE WEDDING, 120 days out.
  INSERT INTO public.events (
    event_id, event_type, display_name, slug, is_primary, landing_page_visibility,
    event_date, event_date_precision, date_mode, venue_name, venue_address, venue_latitude, venue_longitude, venue_setting,
    ceremony_type, is_mixed_ceremony, ceremony_type_locked_at, ceremony_type_locked_by, bride_name, groom_name, estimated_pax)
  VALUES (
    v_event, 'wedding', c->>'eventName', c->>'slug', true, 'public',
    ((now() AT TIME ZONE 'Asia/Manila') - interval '6 hours')::date + 120, 'day', 'specific',
    'Whole Event Hall', '1 Walk Street, Manila', 14.5995, 120.9842, 'banquet_hall',
    'catholic', false, now(), (v_people->>'couple')::uuid, c->>'brideName', c->'accounts'->'couple'->>'fullName', 40);
  INSERT INTO public.event_members (event_id, user_id, member_type, joined_via)
  VALUES (v_event, (v_people->>'couple')::uuid, 'couple', 'created_event');

  INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status, photo_consent, custom_tags)
  VALUES (v_event, split_part(c->>'brideName', ' ', 1), substr(c->>'brideName', length(split_part(c->>'brideName', ' ', 1)) + 2),
          'bride', 'other', 'bride', 'attending', true, '{}');
  INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status, photo_consent, custom_tags)
  SELECT v_event, u.first_name, u.last_name, 'groom', 'other', 'groom', 'attending', true, '{}'
    FROM public.users u WHERE u.user_id = (v_people->>'couple')::uuid
  RETURNING guest_id INTO v_groom;
  UPDATE public.event_members SET guest_id = v_groom, role = 'groom'
   WHERE event_id = v_event AND user_id = (v_people->>'couple')::uuid AND guest_id IS NULL;

  -- The one guest who replies in the walk, and a few who already said yes.
  v_guest := c->'guest';
  INSERT INTO public.guests (guest_id, event_id, first_name, last_name, side, group_category, role, rsvp_status, photo_consent, custom_tags, qr_token)
  VALUES ((v_guest->>'id')::uuid, v_event, v_guest->>'firstName', v_guest->>'lastName', 'bride', 'friends', 'guest', 'pending', true, '{}', v_guest->>'qrToken');
  INSERT INTO public.guests (event_id, first_name, last_name, side, group_category, role, rsvp_status, rsvp_set_by, rsvp_responded_at,
                             invitation_sent_at, meal_preference, photo_consent, custom_tags, qr_token)
  SELECT v_event, (ARRAY['Isabel','Ramon','Lourdes','Felipe','Corazon','Danilo'])[g], 'Navarro', 'groom', 'family', 'guest',
         'attending', 'guest', now() - interval '1 day', now() - interval '3 days', 'no_preference', true, '{}', md5('whole-event-guest-' || g)
    FROM generate_series(1, 6) AS g;

  -- One table with the guest at it, so their pass has a seat to show at the door.
  WITH t AS (
    INSERT INTO public.event_tables (event_id, table_label, capacity, table_type, x_pos, y_pos, sort_order)
    VALUES (v_event, 'Table 1', 8, 'round_8', 36, 45, 1) RETURNING table_id
  )
  INSERT INTO public.event_seat_assignments (event_id, table_id, guest_id, seat_number, placed_by, placed_at)
  SELECT v_event, t.table_id, (v_guest->>'id')::uuid, 1, 'couple', now() FROM t;
  -- A second, empty one, so somebody can be moved.
  INSERT INTO public.event_tables (event_id, table_label, capacity, table_type, x_pos, y_pos, sort_order)
  VALUES (v_event, 'Table 2', 8, 'round_8', 76, 45, 2);

  -- The day's programme, so The Day has something to run (and to run late). The schedule keeps the clock on the wall
  -- as if it were UTC (the app reads it back the same way).
  INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, end_at, sort_order)
  SELECT v_event, x.label, 'custom',
         (e.event_date + x.at) AT TIME ZONE 'UTC', (e.event_date + x.at + interval '1 hour') AT TIME ZONE 'UTC', x.n
    FROM public.events e,
         (VALUES (1, 'Whole event ceremony', time '15:00'), (2, 'Whole event dinner', time '18:00'), (3, 'Whole event send-off', time '21:00')) AS x(n, label, at)
   WHERE e.event_id = v_event;
  -- One chapter with no time yet, there all day: it is never what starts next, and never what runs late.
  INSERT INTO public.event_schedule_blocks (event_id, label, block_type, start_at, time_tba, is_public, sort_order)
  SELECT v_event, 'Whole event surprise', 'custom', e.event_date::timestamp AT TIME ZONE 'UTC', true, false, 4
    FROM public.events e WHERE e.event_id = v_event;

  -- 4 · THE SHOPS: published, verified, one live card, a schedule, a way to be paid, gifts in stock (every booking
  -- needs one: Agree refuses without).
  FOR r IN SELECT * FROM jsonb_each(c->'shops') LOOP
    v_shop := (r.value->>'id')::uuid;
    INSERT INTO public.vendor_profiles (
      vendor_profile_id, user_id, business_name, business_slug, tagline, services, location_city, event_types, is_published,
      public_visibility, verification_state, last_verified_at, contact_email, hq_latitude, hq_longitude, hq_address, tier_state)
    VALUES (v_shop, (v_people->>r.key)::uuid, r.value->>'name', r.value->>'slug', 'Whole event fixture shop',
            ARRAY[r.value->>'category'], 'Manila', ARRAY['wedding'], true, 'verified', 'verified', now(),
            c->'accounts'->r.key->>'email', 14.5995, 120.9842, 'Manila, Philippines', 'pro');
    INSERT INTO public.vendor_team_members (vendor_profile_id, user_id, role, duty)
    VALUES (v_shop, (v_people->>r.key)::uuid, 'owner', 'shop_manager') ON CONFLICT DO NOTHING;
    INSERT INTO public.vendor_services (vendor_service_id, vendor_profile_id, category, title, starting_price_php, pricing_basis, primary_photo_r2_key, is_active)
    VALUES ((r.value->>'cardId')::uuid, v_shop, r.value->>'category', r.value->>'cardTitle', (r.value->>'pricePhp')::int, 'fixed',
            'r2://media/test-fixtures/service-cover.webp', true);
    INSERT INTO public.vendor_service_inclusions (vendor_service_id, vendor_profile_id, label)
    VALUES ((r.value->>'cardId')::uuid, v_shop, 'Everything in the package');
    IF NOT EXISTS (SELECT 1 FROM public.vendor_schedule_pools WHERE vendor_profile_id = v_shop AND is_active) THEN
      INSERT INTO public.vendor_schedule_pools (vendor_profile_id, pool_label) VALUES (v_shop, 'Main team');
    END IF;
    INSERT INTO public.vendor_payment_methods (vendor_profile_id, method_type, label, provider, account_name, account_number, is_primary)
    VALUES (v_shop, 'bank', 'Fixture account', 'Fixture Bank', r.value->>'name', '0000-0000-00', true);
    INSERT INTO public.shop_gift_stock_entries (vendor_profile_id, gift_kind, delta, kind, pack_code, packs)
    SELECT v_shop, 'papic', p.points * 5, 'bought', p.service_code, 5 FROM public.shop_gift_smallest_papic_pack() p;
  END LOOP;

  -- 4a · THE BAND'S SONG BANK, already bought in the Toolkit.
  INSERT INTO public.orders (user_id, vendor_profile_id, service_key, description, requested_total_php, confirmed_total_php, status, reference_code)
  VALUES ((v_people->>'band')::uuid, (c->'shops'->'band'->>'id')::uuid, 'vendor_tool_song_bank', 'Whole event: Song bank', 1, 1, 'paid', 'WHOLE-SONGBANK');

  -- 4b · THE CATERER'S PACKAGE: one price, two lines.
  INSERT INTO public.vendor_packages (package_id, vendor_profile_id, package_name, primary_canonical_service, is_active, total_price_centavos)
  VALUES ((c->'package'->>'id')::uuid, (c->'shops'->'caterer'->>'id')::uuid, c->'package'->>'name', 'catering', true, (c->'package'->>'pricePhp')::bigint * 100);
  INSERT INTO public.vendor_package_items (package_id, canonical_service, service_description, replacement_value_centavos, display_order, is_default_included)
  SELECT (c->'package'->>'id')::uuid, 'catering', l.words, 100000, l.n, true
    FROM jsonb_array_elements_text(c->'package'->'lines') WITH ORDINALITY AS l(words, n);

  -- 5 · THE COORDINATOR, booked and seated before the walk begins (the seat a booked coordinator holds).
  INSERT INTO public.event_vendors (event_id, category, vendor_name, status, total_cost_php, marketplace_vendor_id, service_id)
  VALUES (v_event, 'planner_coordinator', c->'shops'->'coordinator'->>'name', 'contracted',
          (c->'shops'->'coordinator'->>'pricePhp')::int, (c->'shops'->'coordinator'->>'id')::uuid, (c->'shops'->'coordinator'->>'cardId')::uuid);
  INSERT INTO public.event_moderators (event_id, user_id, role_subtype, display_label, permissions_json, invited_by_user_id, accepted_at)
  VALUES (v_event, (v_people->>'coordinator')::uuid, 'wedding_planner_external', c->'shops'->'coordinator'->>'name',
          jsonb_build_object('areas', c->'coordinatorAreas'), (v_people->>'couple')::uuid, now())
  ON CONFLICT (event_id, user_id) DO UPDATE SET accepted_at = now(), removed_at = NULL, permissions_json = EXCLUDED.permissions_json;
END
$whole$;
