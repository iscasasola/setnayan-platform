/**
 * 👟 THE SHOE MAKER'S CLIENT DOOR — `shoeAction(input)`.
 *
 * Not a server action of its own: it calls the Specialized tools' existing dispatcher `supplierScan` with
 * `{ op: 'shoe_tool', input }`, which runs `runShoeAction` (`./shoe-actions`, server-only) — the Cake Maker's way
 * (`../cake-maker/cake-call.ts`). Every refused or failed call comes back as `{ ok: false, message }` — never a throw.
 */
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import type { ShoeActionInput, ShoeActionResult } from './shoe-actions';

const CALL_FAILED = 'Couldn’t reach the Shoe Maker — try again.';

export async function shoeAction(input: ShoeActionInput): Promise<ShoeActionResult> {
  try {
    const r = await supplierScan({ op: 'shoe_tool', input });
    return r.op === 'shoe_tool' ? r.result : { ok: false, message: CALL_FAILED };
  } catch {
    return { ok: false, message: CALL_FAILED };
  }
}
