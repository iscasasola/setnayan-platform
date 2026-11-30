-- one_ticket_order_words · walkthrough 29 Nov 2026, item 23 ("1 tickets" on /dashboard/billing).
--
-- The portfolio-pack writer (`portfolio-pack-actions.ts`) wrote "Gifts for your couples — 1 tickets (…)" until
-- 27 Nov, when it moved to `countNoun`. Rows written before that keep the old words in `orders.description`, and the
-- Billing list draws that column as stored. This rewrites ONLY those rows' wording: "1 tickets (" → "1 ticket (".
-- No money column is touched, and on 29 Nov every such row was an unpaid order with no receipt issued.
-- Idempotent: once rewritten, no row matches.
update public.orders
   set description = replace(description, '— 1 tickets (', '— 1 ticket (')
 where description like 'Gifts for your couples — 1 tickets (%';
