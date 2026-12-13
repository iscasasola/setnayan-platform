import 'server-only';

import { readMayaGate, isInternalUser } from '@/lib/maya-checkout.server';
import { mayaEnvironment } from '@/lib/maya-checkout';
import { getMaxPaymentPhp } from '@/lib/max-payment.server';
import { paymentWithinCeiling } from '@/lib/payment-ceiling';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * 💳 IS MAYA THE ROUTE FOR THIS AMOUNT, FOR THIS VIEWER? The ONE answer: the pay page (`mayaPayState.railOpenFor`, minus
 * its own "busy" phase) and the booking-fee bill (plan #8939 § 8 item 4: "the words follow the route that is on") both
 * ask it, so a bill can never explain the backup route while the pay page opens Maya, or the other way round.
 *
 * Maya is the route while the switch is on with both keys, the amount is above ₱0, a sandbox key is shown only to an
 * internal account, and the amount is within the admin ceiling (`max_payment_php`).
 */
export async function mayaRailOpen(args: { amountPhp: number; viewerId: string | null }): Promise<boolean> {
  // 🎟 ₱0 — a code covered the whole price: nothing for Maya to collect.
  if (!(args.amountPhp > 0)) return false;
  const { state, config } = await readMayaGate();
  if (!state.open) return false;
  // 🔒 SANDBOX KEYS ARE FOR THE OWNER'S TESTS (ship review @019beef4a, HIGH): payers never see a test checkout.
  if (mayaEnvironment(config.checkoutEndpoint) === 'sandbox' && !(args.viewerId && (await isInternalUser(args.viewerId)))) {
    return false;
  }
  // The admin setting `max_payment_php` (owner 2026-11-17), the same read the buy action makes.
  return paymentWithinCeiling(args.amountPhp, await getMaxPaymentPhp(createAdminClient()));
}
