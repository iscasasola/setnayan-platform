-- what_reaches_a_client_comes_from_who_has_it
-- A form, the shop's questions, a shared photo and a first conversation reach a client from the people who work with that
-- client: the same line its quotes and answers already have (`may_change_client`). Which cards a form goes with follows
-- the form itself. Restrictive, so each table's own rules stay as they are; reading is not touched.

DROP POLICY IF EXISTS event_form_sends_from_who_has_the_client_insert ON public.event_form_sends;
CREATE POLICY event_form_sends_from_who_has_the_client_insert ON public.event_form_sends
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_change_client(vendor_profile_id, event_id));
DROP POLICY IF EXISTS event_form_sends_from_who_has_the_client_update ON public.event_form_sends;
CREATE POLICY event_form_sends_from_who_has_the_client_update ON public.event_form_sends
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.may_change_client(vendor_profile_id, event_id));

DROP POLICY IF EXISTS event_question_requests_from_who_has_the_client_insert ON public.event_question_requests;
CREATE POLICY event_question_requests_from_who_has_the_client_insert ON public.event_question_requests
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_change_client(vendor_profile_id, event_id));
DROP POLICY IF EXISTS event_question_requests_from_who_has_the_client_update ON public.event_question_requests;
CREATE POLICY event_question_requests_from_who_has_the_client_update ON public.event_question_requests
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.may_change_client(vendor_profile_id, event_id));

DROP POLICY IF EXISTS event_supplier_story_shares_from_who_has_the_client ON public.event_supplier_story_shares;
CREATE POLICY event_supplier_story_shares_from_who_has_the_client ON public.event_supplier_story_shares
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.may_change_client(vendor_profile_id, event_id));

-- The event's own hosts start a conversation with any shop, also when they have a reading seat in it.
DROP POLICY IF EXISTS chat_threads_a_reading_seat_starts_none ON public.chat_threads;
CREATE POLICY chat_threads_a_reading_seat_starts_none ON public.chat_threads
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    vendor_profile_id IS NULL
    OR event_id IN (SELECT public.current_couple_event_ids())
    OR vendor_profile_id NOT IN (SELECT public.my_reader_shop_ids())
  );

-- Which cards a form goes with: whoever may change the form.
DROP POLICY IF EXISTS shop_reader_insert ON public.vendor_form_service_links;
CREATE POLICY shop_reader_insert ON public.vendor_form_service_links
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (form_id NOT IN (SELECT f.form_id FROM public.vendor_forms f WHERE f.vendor_profile_id IN (SELECT public.shops_i_only_read(FALSE))));
DROP POLICY IF EXISTS shop_reader_update ON public.vendor_form_service_links;
CREATE POLICY shop_reader_update ON public.vendor_form_service_links
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (form_id NOT IN (SELECT f.form_id FROM public.vendor_forms f WHERE f.vendor_profile_id IN (SELECT public.shops_i_only_read(FALSE))));
DROP POLICY IF EXISTS shop_reader_delete ON public.vendor_form_service_links;
CREATE POLICY shop_reader_delete ON public.vendor_form_service_links
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (form_id NOT IN (SELECT f.form_id FROM public.vendor_forms f WHERE f.vendor_profile_id IN (SELECT public.shops_i_only_read(FALSE))));

-- "Do it tomorrow" is the shop's record: whoever reads the shop's Today leaves its tasks where they are.
DROP POLICY IF EXISTS shop_reader_insert ON public.supplier_today_put_offs;
CREATE POLICY shop_reader_insert ON public.supplier_today_put_offs
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(FALSE)));
DROP POLICY IF EXISTS shop_reader_update ON public.supplier_today_put_offs;
CREATE POLICY shop_reader_update ON public.supplier_today_put_offs
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(FALSE)));
DROP POLICY IF EXISTS shop_reader_delete ON public.supplier_today_put_offs;
CREATE POLICY shop_reader_delete ON public.supplier_today_put_offs
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (vendor_profile_id NOT IN (SELECT public.shops_i_only_read(FALSE)));
