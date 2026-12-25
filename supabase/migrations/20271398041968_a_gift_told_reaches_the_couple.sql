-- a_gift_told_reaches_the_couple
-- Created via `pnpm migration:new`. Idempotent: ADD VALUE IF NOT EXISTS. No row is written, no grant or policy moves.
--
-- A guest can tell the couple they sent a gift ("I sent it"). The record was kept and nobody was told: the couple found
-- it only by opening the Maker. This is the label of that in-app notice. A label the enum has never heard of is REFUSED,
-- NOT THROWN (`emitNotification` logs and carries on), so it lands here. In-app only: it is on no email allowlist
-- (owner 2026-10-11: no new emails without his word).
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'guest_gift_told';
