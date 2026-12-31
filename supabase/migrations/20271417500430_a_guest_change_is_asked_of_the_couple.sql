-- a_guest_change_is_asked_of_the_couple
-- KEEP THIS MIGRATION IDEMPOTENT (it may be re-applied).
--
-- 👥💸 A change in the guest count never moves a booked price by itself (owner 2026-11-21, "Yes to all" item 1: "price
-- changes go through the quote"). The shop sends the new price as a CHANGE ORDER and the couple answers it.
-- `guest_count` marks such an order and keeps the count it was made for, so the next change in the count starts from what
-- the couple agreed to, and the same count is never asked twice.

BEGIN;

ALTER TABLE public.vendor_change_orders
  ADD COLUMN IF NOT EXISTS guest_count INTEGER;

COMMENT ON COLUMN public.vendor_change_orders.guest_count IS
  'The guest count this price change was made for (a shop''s order only). NULL = any other change.';

ALTER TABLE public.vendor_change_orders
  DROP CONSTRAINT IF EXISTS vendor_change_orders_guest_count_check;
ALTER TABLE public.vendor_change_orders
  ADD CONSTRAINT vendor_change_orders_guest_count_check
  CHECK (guest_count IS NULL OR (guest_count > 0 AND raised_by = 'vendor'));

-- One open question about the count for a booking: a second press, or a second person of the shop, sends nothing more.
CREATE UNIQUE INDEX IF NOT EXISTS vendor_change_orders_one_open_guest_count
  ON public.vendor_change_orders (event_vendor_id)
  WHERE status = 'proposed' AND guest_count IS NOT NULL;

-- Inserts are granted column by column on this table. Who may insert a row is unchanged (its policies).
GRANT INSERT (guest_count) ON public.vendor_change_orders TO authenticated;

COMMIT;
