-- admin_invite_takes_a_phone_and_an_event
-- Created via `pnpm migration:new`. Idempotent: it may be re-applied.
--
-- Admin › Suppliers › Invite a supplier (owner GO 13 Dec 2026, via the controller): the owner gathers suppliers by
-- hand, so Setnayan's own invite (source = 'admin') no longer needs an email.
--
--   1 · email is optional on an admin invite. A name alone, or a name and a mobile, still makes a link and a QR.
--       The source CHECK keeps a couple's invite needing its email, as before.
--   2 · vendor_invites.contact_phone: the mobile the admin wrote, for the admin's own list (Setnayan sends no SMS).
--   3 · vendor_invites.event_id: the event the admin invited them for, optional, admin invites only. A record for
--       the admin's list and the audit line. It books nothing and opens nothing of the event: only a host books.
--
-- Writers: `createAdminVendorInvite` · `resendAdminVendorInvite` (apps/web/app/admin/vendors/actions.ts).
-- Reader: the admin invite list (`readAdminInvites`, apps/web/lib/admin-vendor-invites.server.ts).
-- RLS is unchanged: the table already allows only the couple's own rows and admins (vendor_invites_admin_*).

ALTER TABLE public.vendor_invites
  ADD COLUMN IF NOT EXISTS contact_phone TEXT;

ALTER TABLE public.vendor_invites
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(event_id) ON DELETE SET NULL;

COMMENT ON COLUMN public.vendor_invites.contact_phone IS
  'Admin invites only: the supplier''s mobile as the admin wrote it, for the admin''s own list. Setnayan sends no SMS.';
COMMENT ON COLUMN public.vendor_invites.event_id IS
  'Admin invites only, optional: the event the supplier was invited for. A record; it books and opens nothing.';

CREATE INDEX IF NOT EXISTS vendor_invites_event_idx
  ON public.vendor_invites(event_id)
  WHERE event_id IS NOT NULL;

-- 1 · The source CHECK, with email optional on an admin invite.
ALTER TABLE public.vendor_invites
  DROP CONSTRAINT IF EXISTS vendor_invites_source_vendor_consistency;
ALTER TABLE public.vendor_invites
  ADD CONSTRAINT vendor_invites_source_vendor_consistency
  CHECK (
    (source = 'couple'           AND vendor_id IS NOT NULL AND email IS NOT NULL) OR
    (source = 'admin'            AND vendor_id IS NULL) OR
    (source = 'auto_share_link'  AND vendor_id IS NOT NULL)
  );

-- A phone and an event belong to Setnayan's own invite only.
ALTER TABLE public.vendor_invites
  DROP CONSTRAINT IF EXISTS vendor_invites_phone_and_event_are_admin_only;
ALTER TABLE public.vendor_invites
  ADD CONSTRAINT vendor_invites_phone_and_event_are_admin_only
  CHECK (source = 'admin' OR (contact_phone IS NULL AND event_id IS NULL));
