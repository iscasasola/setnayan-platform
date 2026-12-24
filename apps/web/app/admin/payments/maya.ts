import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { readMayaGate, mayaSettleDeps } from '@/lib/maya-checkout.server';
import { resolveMayaVaultConfig } from '@/lib/integration-config';
import { startMakerSubscriptionForCheckout, vaultCardOfCheckout } from '@/lib/maya-vault.server';
import { orderReferenceOfRrn } from '@/lib/maker-renewals';
import { noteRenewalSettle } from '@/lib/maker-renewals.server';
import { settleMayaPayment, type ApproveOutcome, type MayaSettleResult } from '@/lib/maya-settle';
import { approvePaymentCore } from './approve-payment.server';

/**
 * 💳 THE ONE PLACE A MAYA PAYMENT REACHES THE MONEY PATH (owner 2026-11-21).
 *
 * `settleMaya` is called by exactly two doors — the webhook
 * (app/api/webhooks/maya/route.ts) and the payer's return to
 * /pay/[reference]?maya=success — and both hand it HINTS only. The decision is
 * `settleMayaPayment` (lib/maya-settle.ts), which asks Maya's API with our
 * secret key before anything is approved.
 *
 * The approval is `approvePaymentCore` — the admin's own path, not a copy — with
 * `gateway: 'maya'`, so the duplicate rule, the shortfall guard, the promote
 * precondition, the receipt, payouts, notices and activation all run as they do
 * for a manual approval. `promoteOrder` is TRUE: settle has already checked that
 * Maya's amount is exactly what the order owes today.
 *
 * 🔒 lib/an-ai-may-not-approve-money.test.ts holds this file to the money-gate
 * rules (no receipt reader, no model verdict) and pins it as the only gateway
 * caller of `approvePaymentCore`.
 */

async function approveMayaPayment(args: {
  paymentId: string;
  buyerUserId: string;
  note: string;
}): Promise<ApproveOutcome> {
  try {
    const out = await approvePaymentCore({
      admin: createAdminClient(),
      // The BUYER is the ledger's actor for a gateway approval (as the App Store path records it).
      userId: args.buyerUserId,
      paymentId: args.paymentId,
      adminNotes: args.note,
      promoteOrder: true,
      gateway: 'maya',
    });
    return out.ok ? { ok: true } : { ok: false, message: out.message };
  } catch (e) {
    // "Payment already resolved", a write error — never approved twice, never a 500 to Maya.
    return { ok: false, message: e instanceof Error ? e.message : 'The approval could not run.' };
  }
}

/** Settle one Maya payment from hints. Never throws. */
export async function settleMaya(hint: {
  mayaPaymentId?: string | null;
  reference?: string | null;
  claimedPaid?: boolean;
}): Promise<MayaSettleResult> {
  try {
    // 💳 A saved-card charge (Maya Vault, owner 2026-12-01 723109bc) is asked about with the VAULT keys — the same
    // settle, the same approval, the same receipt. Once it is approved, the maker renews by itself (frame 7).
    const vaultCard = await vaultCardOfCheckout(hint);
    if (vaultCard) {
      // A renewal attempt's reference is the order's plus "-R<n>" (one per attempt, lib/maker-renewals.ts): what the
      // order is owed is read by the ORDER's reference; Maya's answer is still judged against the attempt's own.
      const deps = mayaSettleDeps(await resolveMayaVaultConfig(), approveMayaPayment);
      const result = await settleMayaPayment({ ...deps, owedNow: (ref) => deps.owedNow(orderReferenceOfRrn(ref)) }, hint);
      if (result.outcome === 'approved' || result.outcome === 'already') await startMakerSubscriptionForCheckout(hint);
      // 🔁 A renewal attempt (PR C): its charge row follows the verdict.
      await noteRenewalSettle(hint, result.outcome);
      return result;
    }
    const { config } = await readMayaGate();
    return await settleMayaPayment(mayaSettleDeps(config, approveMayaPayment), hint);
  } catch (e) {
    console.error('[maya] settle threw', e instanceof Error ? e.message : e);
    return { outcome: 'unverifiable', queued: false };
  }
}
