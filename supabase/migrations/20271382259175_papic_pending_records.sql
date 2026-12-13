-- ============================================================================
-- PAPIC: A SHOT IS RECORDED WHEN ITS FILE LANDS (app 1.1, PR 2 — record step (b))
-- ============================================================================
--
-- Today a Papic shot is recorded only when the PHONE calls `record` after its
-- PUT: the guest's pass cookie or the supplier's / seat claimer's sign-in rides
-- that call. A shot whose upload finishes after the person left the app (iOS's
-- background uploader runs without the page, and without its cookies) was never
-- recorded until the app was opened again.
--
-- Plan: build-sessions/next-app-version-plan-2026-12-08/PLAN.md § 2.2 · § 9.1b
-- (owner OK 8 Dec 2026; the migration GO was given in advance, "give the
-- migration GO for PR 2", for exactly this: one new table, RLS on at CREATE
-- TABLE, its indexes and grants, and NOTHING that alters, drops or backfills an
-- existing table, function or policy).
--
-- public.papic_pending_records — one row per STAGED phase of one shot:
--   · the phone calls `stage` in the foreground (cookie present) — the lane runs
--     its own sign checks, signs that phase's PUTs, and writes this row with the
--     record fields only the phone has (payload) and the HASH of a one-time
--     landing token;
--   · the native uploader PUTs the bytes and calls POST /api/papic/landed with
--     the token (no cookie). The route checks the hash, checks the objects are
--     in R2, and runs the lane's ONE record function with the identity stored
--     here (lib/papic-upload/landed.server.ts);
--   · the upload sweep (lib/papic-upload-sweep.ts, job 0) records any staged
--     row whose file landed without a ping, and forgets the rest once no signed
--     URL can still land.
--
-- SERVICE-ROLE ONLY, like papic_upload_intents: RLS on, no policy, no grant to
-- a browser role. The token itself is never stored (sha-256 hex only).
--
-- Never applied to production by a session — the pipeline pushes this file.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.papic_pending_records (
  pending_id         BIGSERIAL PRIMARY KEY,
  -- guest (/api/papic/guest-capture) · vendor (/api/vendor/papic-capture) · seat (/api/papic/seat-capture).
  lane               TEXT        NOT NULL,
  event_id           UUID        NOT NULL REFERENCES public.events(event_id) ON DELETE CASCADE,
  -- guest_id (guest) · vendor_profile_id (vendor) · seat_id (seat): the folder owner, as in papic_upload_intents.
  owner_id           UUID        NOT NULL,
  -- The signed-in person who staged it (vendor, seat); NULL for a guest's pass. Re-checked when it lands.
  actor_user_id      UUID,
  client_capture_id  UUID        NOT NULL,
  -- lib/papic-upload/tiers.ts PHASE_ORDER: record → display → full.
  phase              TEXT        NOT NULL,
  -- The pieces this phase PUTs: [{ "tier", "content_type", "size_bytes" }].
  pieces             JSONB       NOT NULL DEFAULT '[]'::jsonb,
  -- The record / attach fields only the phone has (lib/papic-upload/lanes.ts recordBody).
  payload            JSONB       NOT NULL DEFAULT '{}'::jsonb,
  -- sha-256 (hex) of the one-time landing token. The token is never stored.
  land_token_hash    TEXT        NOT NULL,
  staged_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Set once, by the first /api/papic/landed call that presents the token: a token works once.
  token_used_at      TIMESTAMPTZ,
  -- The last time /landed or the sweep tried to record it (a short lease, so two never run at once).
  tried_at           TIMESTAMPTZ,
  -- Set when the lane's record function answered that this phase is recorded.
  recorded_at        TIMESTAMPTZ,
  CONSTRAINT papic_pending_records_lane_chk CHECK (lane IN ('guest', 'vendor', 'seat')),
  CONSTRAINT papic_pending_records_phase_chk CHECK (phase IN ('record', 'display', 'full')),
  CONSTRAINT papic_pending_records_pieces_chk CHECK (jsonb_typeof(pieces) = 'array'),
  CONSTRAINT papic_pending_records_payload_chk CHECK (jsonb_typeof(payload) = 'object'),
  CONSTRAINT papic_pending_records_token_chk CHECK (land_token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT papic_pending_records_token_uniq UNIQUE (land_token_hash),
  CONSTRAINT papic_pending_records_phase_uniq UNIQUE (lane, owner_id, client_capture_id, phase)
);

ALTER TABLE public.papic_pending_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.papic_pending_records FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.papic_pending_records_pending_id_seq FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.papic_pending_records TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.papic_pending_records_pending_id_seq TO service_role;

-- The sweep's job 0: staged phases not recorded yet, oldest first.
CREATE INDEX IF NOT EXISTS papic_pending_records_open_idx
  ON public.papic_pending_records (staged_at)
  WHERE recorded_at IS NULL;

-- …and recorded ones it forgets a day later.
CREATE INDEX IF NOT EXISTS papic_pending_records_recorded_idx
  ON public.papic_pending_records (recorded_at)
  WHERE recorded_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS papic_pending_records_event_idx
  ON public.papic_pending_records (event_id);

COMMENT ON TABLE public.papic_pending_records IS
  'Papic record step (b): one row per staged phase of one shot, written by the lane''s stage op (cookie present) and recorded by the cookie-less POST /api/papic/landed (one-time token, hash only) or by the upload sweep''s job 0 once its file is in R2. Identity comes from this row; every pass, window, moderation and credit check runs again when it lands. Service-role only (lib/papic-upload/landed.server.ts, lib/papic-upload-sweep.ts).';

COMMIT;
