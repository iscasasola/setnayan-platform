-- ============================================================================
-- events.papic_style allows FLASH
-- ============================================================================
-- Owner 2026-12-05 (DECISION_LOG "PAPIC LOOKS PLAY THEIR TRUE ROLES"): the
-- couple's picker is five looks — ORIG · RETRO · MONO · CINE · FLASH — and Flash
-- replaces Lomo. LOMO stays a valid value: it left the picker, but an event that
-- already chose it keeps it (apps/web/lib/papic-photo-styles.ts
-- RETIRED_PAPIC_STYLES).
--
-- The original CHECK was declared inline on ADD COLUMN
-- (20270307004141_events_papic_style.sql), so its name is Postgres's default.
-- Drop whichever CHECK on events mentions papic_style, then add the named one.
-- Idempotent. No data changes: every stored value is already in the new list.
-- ============================================================================

DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'public.events'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%papic_style%'
  LOOP
    EXECUTE format('ALTER TABLE public.events DROP CONSTRAINT %I', c.conname);
  END LOOP;
END
$$;

ALTER TABLE public.events
  ADD CONSTRAINT events_papic_style_check
  CHECK (papic_style IN ('ORIG', 'RETRO', 'MONO', 'CINE', 'FLASH', 'LOMO'));

COMMENT ON COLUMN public.events.papic_style IS
  'Event-wide Papic capture look, chosen by the couple and applied to every camera. Picker: ORIG/RETRO/MONO/CINE/FLASH (owner 2026-12-05); LOMO is retired from the picker but kept for events that chose it. Default ORIG. Styling is on-device at capture; faces embed from the clean frame first. See apps/web/lib/papic-photo-styles.ts.';
