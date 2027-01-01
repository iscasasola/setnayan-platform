-- A request to change a shop's locked detail keeps who asked for it.
--
-- The shop's owner and its Shop Managers ask; the answer goes to the owner and to the person who asked. The app files a
-- request for the shop it is open on and writes the asker itself. An owner who files with their own session can name
-- nobody but themselves. Requests filed before this column keep it empty.

ALTER TABLE public.vendor_correction_requests
  ADD COLUMN IF NOT EXISTS requested_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.vendor_correction_requests.requested_by IS
  'Who asked: the shop''s owner or a Shop Manager. Written by the server. NULL = filed before 2027-01-01, or the account is gone.';

CREATE INDEX IF NOT EXISTS vendor_correction_requests_requested_by_idx
  ON public.vendor_correction_requests (requested_by) WHERE requested_by IS NOT NULL;

ALTER POLICY vendor_correction_requests_owner_insert ON public.vendor_correction_requests
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.vendor_profiles vp
      WHERE vp.vendor_profile_id = vendor_correction_requests.vendor_profile_id
        AND vp.user_id = (SELECT auth.uid())
    )
    AND status = 'open'
    AND resolved_at IS NULL
    AND resolved_by IS NULL
    AND (requested_by IS NULL OR requested_by = (SELECT auth.uid()))
  );
