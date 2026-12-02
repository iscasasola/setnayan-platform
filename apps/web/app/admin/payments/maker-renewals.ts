import 'server-only';

import { runClaimedJob } from '@/lib/periodic-jobs';
import { MAKER_RENEWALS_GAP_MS } from '@/lib/periodic-job-registry';
import { runMakerRenewals, retryMakerRenewal, type RenewalResult } from '@/lib/maker-renewals.server';
import { siteOrigin } from '@/lib/site-origin';
import type { MakerStoreTool } from '@/lib/supplier-store';
import { settleMaya } from './maya';

/**
 * 🔁 The renewal charge's doors (owner 2026-12-01, DECISION_LOG f22db349; scope §4). The work is
 * `runMakerRenewals` (lib/maker-renewals.server.ts); this file hands it the ONE settle path (`settleMaya`, which a lib
 * module may not import) and the claim. Three doors, one claim (`claim_periodic_job` 'maker-renewals'), so a double
 * fire is harmless:
 *   · the GitHub Actions workflow → POST /api/cron/maker-renewals (00:05 Manila and every hour);
 *   · public traffic (`after()` on the home page) — the backstop;
 *   · the supplier's Try again (`retryMakerRenewalNow`, no claim: one shop, one maker, the supplier present).
 */
export async function runMakerRenewalsNow(): Promise<void> {
  await runClaimedJob('maker-renewals', MAKER_RENEWALS_GAP_MS, async () => {
    const { paid } = await runMakerRenewals({ settle: settleMaya, origin: siteOrigin() });
    return paid;
  });
}

export async function retryMakerRenewalNow(vendorProfileId: string, tool: MakerStoreTool): Promise<RenewalResult> {
  return retryMakerRenewal(vendorProfileId, tool, { settle: settleMaya, origin: siteOrigin() });
}
