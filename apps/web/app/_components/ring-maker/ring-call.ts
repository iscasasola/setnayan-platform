/**
 * 💍 THE RING MAKER'S CLIENT DOOR — `ringAction(input)` (options · save · invite · status · open · design · send).
 *
 * Not a server action of its own: it calls the Specialized tools' existing dispatcher `supplierScan` with
 * `{ op: 'ring_tool', input }`, which runs `runRingAction` (`./ring-actions`, server-only). The action budget is full, so
 * the Ring Maker adds zero routes. Every refused or failed call comes back as `{ ok: false, message }` — never a throw.
 */
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import type { RingActionInput, RingActionResult } from './ring-actions';

const CALL_FAILED = 'Couldn’t reach the Ring Maker. Try again.';

export async function ringAction(input: RingActionInput): Promise<RingActionResult> {
  try {
    const r = await supplierScan({ op: 'ring_tool', input });
    return r.op === 'ring_tool' ? r.result : { ok: false, message: CALL_FAILED };
  } catch {
    return { ok: false, message: CALL_FAILED };
  }
}
