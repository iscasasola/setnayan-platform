-- A Shop Manager answers a client's review, as the shop's owner does.
--
-- The owner's half of the rule is word for word what it was. The new half is a Shop Manager's working seat at the
-- review's own shop, and never on a review that person wrote. What an answer may touch does not change: the trigger
-- `vendor_reviews_a_each_side_writes_its_own_part` lets the shop's side write its reply and its stamp and nothing else,
-- and `vendor_reviews_lock_reply` keeps a posted reply as it is.

ALTER POLICY vendor_reviews_vendor_reply ON public.vendor_reviews
  USING (
    vendor_profile_id IN (
      SELECT vp.vendor_profile_id FROM public.vendor_profiles vp
      WHERE vp.user_id = (SELECT auth.uid())
    )
    OR (
      vendor_profile_id IN (SELECT public.current_vendor_ids('admin'))
      AND couple_user_id IS DISTINCT FROM (SELECT auth.uid())
    )
  )
  WITH CHECK (
    vendor_profile_id IN (
      SELECT vp.vendor_profile_id FROM public.vendor_profiles vp
      WHERE vp.user_id = (SELECT auth.uid())
    )
    OR (
      vendor_profile_id IN (SELECT public.current_vendor_ids('admin'))
      AND couple_user_id IS DISTINCT FROM (SELECT auth.uid())
    )
  );
