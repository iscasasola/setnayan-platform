import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { captureWindowState, seatWindowNow, type PapicWindowEvent } from '@/lib/papic-window';

/**
 * 📷 MAY THIS SEAT'S CAMERA SHOOT NOW? — `seatWindowNow` with the event read for it. The shutter (`recordSeatCapture`), the
 * upload's presign and the camera's page all ask THIS, so none of them can refuse what another lets through.
 *
 * The event's dates only ever open the window wider, so a seat that is open by its own dates needs no second read.
 * Dates that could not be read refuse nobody (`open`) — the posture this window has always had on missing bounds: one
 * photo too many is recoverable, a refused photo of the day is not.
 *
 * Service role: a claimer is no event member and could not read the row. Callers have proved the seat is theirs first.
 */
export async function seatCameraWindow(seat: {
  event_id: string;
  valid_from: string | null | undefined;
  valid_until: string | null | undefined;
}): Promise<{ state: 'open' | 'not_started' | 'closed'; opensDay: string | null }> {
  const opensDay = seat.valid_from ?? null;
  if (captureWindowState(seat.valid_from, seat.valid_until) === 'open') return { state: 'open', opensDay };
  try {
    const { data, error } = await createAdminClient()
      .from('events')
      .select('event_type, event_date, event_date_precision, event_end_date, papic_window_start, papic_window_end')
      .eq('event_id', seat.event_id)
      .maybeSingle();
    if (error) logQueryError('seatCameraWindow.event', error, { event_id: seat.event_id }, 'graceful_degrade');
    if (error || !data) return { state: 'open', opensDay };
    const now = seatWindowNow({ validFrom: seat.valid_from, validUntil: seat.valid_until }, data as PapicWindowEvent);
    return { state: captureWindowState(now.validFrom, now.validUntil), opensDay: now.validFrom };
  } catch {
    return { state: 'open', opensDay };
  }
}
