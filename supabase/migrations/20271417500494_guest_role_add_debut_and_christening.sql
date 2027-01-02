-- guest_role_add_debut_and_christening
--
-- WHY. Owner, 2026-10-01 (DECISION_LOG "ELEVEN OWNER ANSWERS", 7 "yes"): a debut's court is 18 Roses, 18 Candles,
-- 18 Treasures and an Escort; a christening has its Ninong and Ninang. Until today both used the five generic roles,
-- so nobody could say who gives a rose.
--
-- `ninong` / `ninang` are NOT the wedding's `principal_sponsor_ninong` / `_ninang`: those walk in the March, are seated
-- and lettered as principal sponsors and weigh 3 in the Papic credits (papic_share_weight). A christening has none of it.
--
-- NO BEGIN/COMMIT: a new enum value cannot be used in the transaction that adds it. The UPDATE below touches only a
-- text column and names no new value. Additive and idempotent, no backfill: every guest keeps the role they have.
-- A role set the app does not know yet reads as the generic one, so this may land before the code.
-- Labels, order and who is offered them live in apps/web/lib/role-sets.ts, role-groups.ts and guests.ts.

ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'debut_rose';
ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'debut_candle';
ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'debut_treasure';
ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'debut_escort';
ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'ninong';
ALTER TYPE public.guest_role ADD VALUE IF NOT EXISTS 'ninang';

UPDATE public.event_type_profiles SET role_set_key = event_type
 WHERE event_type IN ('debut', 'christening') AND role_set_key = 'generic';
