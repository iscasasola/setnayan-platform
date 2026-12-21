/**
 * 👜 THE BAG MAKER'S CLIENT DOOR — `bagAction(input)` (options · save · invite · status · open · design · send).
 *
 * Not a server action of its own: it calls the Specialized tools' existing dispatcher `supplierScan` with
 * `{ op: 'bag_tool', input }`, which runs `runBagAction` (`./bag-actions`, server-only). The action budget is full, so
 * the Bag Maker adds zero routes. Every refused or failed call comes back as `{ ok: false, message }` — never a throw.
 */
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import type { BagActionInput, BagActionResult } from './bag-actions';

const CALL_FAILED = 'Couldn’t reach the Bag Maker — try again.';

export async function bagAction(input: BagActionInput): Promise<BagActionResult> {
  try {
    const r = await supplierScan({ op: 'bag_tool', input });
    return r.op === 'bag_tool' ? r.result : { ok: false, message: CALL_FAILED };
  } catch {
    return { ok: false, message: CALL_FAILED };
  }
}
