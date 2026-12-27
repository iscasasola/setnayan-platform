import { formatCount } from '@/lib/format-number';
import { scanNumberLabel } from '@/lib/supplier-scan';
import type { supplierScan } from '@/app/_actions/supplier-scan-actions';

/** What Next group did: how the last shot closed (null = it did not), the number now open (null = none), and the line. */
export type NextGroupResult = {
  closed: 'done' | 'cancelled' | 'none_open' | null;
  opened: { number: number; guests: number } | null;
  line: string | null;
};

/**
 * 📷 NEXT GROUP (owner 2026-12-07, Roaming): this shot closes, then the next number opens, in one press. It is Done then
 * New shot, on the same two ops — no third way to close a shot. The next number is asked for only once the last shot is
 * closed, and every half-way stop says which half happened: a shot is never lost, and never said to be.
 * `photos` = what this phone took for the closing shot: a shot with a photo keeps its number, even with nobody counted yet.
 * 🔒 the-scanner-is-the-camera.test.ts (13)
 */
export async function nextGroup(ask: typeof supplierScan, eventId: string, coverageId: number, photos = 0): Promise<NextGroupResult> {
  let closed: NextGroupResult['closed'] = null;
  try {
    const done = await ask({ op: 'session_done', eventId, coverageId, prints: null, photos });
    if (done.op !== 'session_done' || !done.result.ok) {
      return { closed, opened: null, line: done.op === 'session_done' && !done.result.ok ? done.result.error : 'Couldn’t close the shot. Try again.' };
    }
    const r = done.result;
    closed = r.outcome;
    const said = r.outcome === 'done' ? `✓ ${scanNumberLabel(r.number)} · ${formatCount(r.guests)} ${r.guests === 1 ? 'guest' : 'guests'}` : null;
    const next = await ask({ op: 'session_open', eventId, coverageId });
    if (next.op === 'session_open' && next.result.ok) {
      return { closed, opened: { number: next.result.number, guests: next.result.guests }, line: said };
    }
    return { closed, opened: null, line: `${said ? `${said}. ` : ''}The next number didn’t open. Tap New shot.` };
  } catch {
    return {
      closed,
      opened: null,
      line: closed
        ? 'No signal — the last shot is saved, the next number didn’t open. Tap New shot when the signal is back.'
        : 'No signal — the shot is still open. Tap Next group again when the signal is back.',
    };
  }
}
