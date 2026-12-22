/**
 * 💐 THE BOUQUET MAKER'S CLIENT DOOR — `bouquetAction(input)` (options · save · invite · status · open · design · send).
 *
 * Not a server action of its own: it calls the Specialized tools' existing dispatcher `supplierScan` with
 * `{ op: 'bouquet_tool', input }`, which runs `runBouquetAction` (`./bouquet-actions`, server-only). The action budget is
 * full, so the Bouquet Maker adds zero routes. Every refused or failed call comes back as `{ ok: false, message }` —
 * never a throw.
 */
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import type { BouquetActionInput, BouquetActionResult } from './bouquet-actions';

const CALL_FAILED = 'Couldn’t reach the Bouquet Maker — try again.';

export async function bouquetAction(input: BouquetActionInput): Promise<BouquetActionResult> {
  try {
    const r = await supplierScan({ op: 'bouquet_tool', input });
    return r.op === 'bouquet_tool' ? r.result : { ok: false, message: CALL_FAILED };
  } catch {
    return { ok: false, message: CALL_FAILED };
  }
}
