-- Functions that write are run by whom they were made for: grants say so by name, and nothing about what they do changes.
--   Called by the server only (service_role), or by another function that runs as its owner:
--     refresh_demand_radar_rollups
--     unlock_vendor_event_hold  (also offer_creator_reach_hold, SECURITY DEFINER)
--   Called signed in: every other one below. A phone without an account of its own (a Papic seat, a Panood camera) signs in
--   as a visitor first, and that is the same role, `authenticated`.
-- Idempotent. No function, table, column, row or policy changes.

REVOKE ALL ON FUNCTION public.refresh_demand_radar_rollups() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_demand_radar_rollups() TO service_role;
REVOKE ALL ON FUNCTION public.unlock_vendor_event_hold(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_vendor_event_hold(uuid, uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.acquire_seating_editor_lock(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acquire_seating_editor_lock(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_vendor_subscription(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_vendor_subscription(text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.link_creator_offer_deliverable(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_creator_offer_deliverable(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.offer_creator_reach_hold(uuid, uuid, text, text, integer, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_creator_reach_hold(uuid, uuid, text, text, integer, timestamp with time zone) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.panood_camera_heartbeat(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.panood_camera_heartbeat(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.panood_claim_camera(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.panood_claim_camera(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.papic_claim_seat(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.papic_claim_seat(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.papic_create_vendor_challenge(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.papic_create_vendor_challenge(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.papic_review_vendor_challenge(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.papic_review_vendor_challenge(uuid, boolean) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.papic_tag_capture(text, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.papic_tag_capture(text, uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.recompute_market_funnel_bands() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_market_funnel_bands() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.refresh_seating_editor_lock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_seating_editor_lock(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.refund_displaced_inquiry_unlock(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refund_displaced_inquiry_unlock(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.reject_vendor_subscription(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reject_vendor_subscription(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.release_schedule_pools(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_schedule_pools(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.release_seating_editor_lock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.release_seating_editor_lock(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.resolve_schedule_pool(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resolve_schedule_pool(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_vendor_calendar_day_state(uuid, uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_vendor_calendar_day_state(uuid, uuid, date, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.unlock_vendor_event_free(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlock_vendor_event_free(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_cancel_admin_motion(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_cancel_admin_motion(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_claim_locked_qr(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_claim_locked_qr(text, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_delete_cocktail_booth(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_delete_cocktail_booth(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_delete_sign(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_delete_sign(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_move_cocktail_booth(uuid, uuid, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_move_cocktail_booth(uuid, uuid, numeric, numeric) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_move_sign(uuid, uuid, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_move_sign(uuid, uuid, numeric, numeric, numeric) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_propose_admin_motion(uuid, uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_propose_admin_motion(uuid, uuid, text, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_set_booth_poster(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_set_booth_poster(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_set_booth_studio_content(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_set_booth_studio_content(uuid, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_upsert_cocktail_booth(uuid, uuid, text, text, numeric, numeric, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_upsert_sign(uuid, uuid, text, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_upsert_sign(uuid, uuid, text, numeric, numeric, numeric) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.vendor_vote_admin_motion(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendor_vote_admin_motion(uuid, boolean) TO authenticated, service_role;
