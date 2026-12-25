-- A VERIFIED SHOP CAN SAVE ITS OWN DETAILS AGAIN (shop walk, 25 Dec 2026).
--
-- `vendor_profiles_verified_registration_key_idx` (20271359913146) is an index on an EXPRESSION that calls
-- `booking_fee_registration_key(text)`. Postgres works out an index expression as the person doing the write, and that
-- function's EXECUTE was held by `service_role` only (20271319712279). So when a verified shop saved a detail through its
-- own session and the row had to be written afresh (a change to any indexed column, or simply no free room left on the
-- page), the save was refused: "permission denied for function booking_fee_registration_key". Other saves of the same
-- shop went through, which is why nothing noticed.
--
-- The function is a pure text tidy-up — letters and digits only, upper case, NULL under five characters. It reads no
-- table and returns nothing the caller did not pass in, so letting a signed-in person run it tells them nothing.
-- Who may read or write `vendor_profiles` is unchanged.
--
-- 🔒 apps/web/tests/db/a-write-can-run-its-own-index.db.test.ts asks this of every index, check and default.

GRANT EXECUTE ON FUNCTION public.booking_fee_registration_key(TEXT) TO authenticated;

