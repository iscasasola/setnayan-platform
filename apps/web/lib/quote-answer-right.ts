/**
 * WHO SETTLES A PRICE ON THE HOSTS' SIDE.
 *
 * Accept or Decline — a quote, a counter, a payment plan — is the hosts' alone (approved drawing 2026-11-20: the
 * coordinator does not Accept for the hosts). SENDING a counter or a payment plan is also open to somebody the hosts
 * let change Suppliers (Edit) and see the amounts, never for their own shop's quote.
 *
 * The rules are the database's (`may_answer_quotes` · `may_propose_price`, asked inside `respond_vendor_proposal`,
 * `answer_change_ask` and `ask_for_a_change`). The screens ask them here only so they do not draw a button that would
 * be refused.
 *
 * A question that did not get an answer draws the button as before: a host must never lose Accept to a dropped
 * connection, and the press itself is still refused by the database when it is not theirs.
 */
export const QUOTE_IS_THE_HOSTS = 'The hosts answer this quote. You can read it, but not accept or decline it.';

/** The counter and payment-plan editors, for a reader who may not send one. */
export const QUOTE_PRICE_IS_THE_HOSTS = 'The hosts change the price or the payment plan. You can ask for a change in words.';

/** The `?notice=` code the answer action comes back with when the press was not theirs. */
export const QUOTE_IS_THE_HOSTS_NOTICE = 'quote_hosts_answer';

/** Accept refused (`PACKAGE_PRICE_STANDS`): the shop's package is on the event. Booked, it takes a change order; only asked for, it can be taken back. */
export const PACKAGE_PRICE_NOTICE = 'quote_package_price';
export const PACKAGE_PRICE_STANDS =
  'You already have a package with this shop, and its price stays. To add or change something, send a change order from the shop’s page.';

type RightClient = {
  rpc: (fn: string, args: Record<string, string>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

async function may(client: unknown, fn: 'may_answer_quotes' | 'may_propose_price' | 'may_change_client', args: Record<string, string>): Promise<boolean> {
  const { data, error } = await (client as RightClient).rpc(fn, args);
  if (error) {
    console.error(`[supabase-error] quote-answer-right · rpc:${fn}`, error.message ?? error);
    return true;
  }
  return data !== false;
}

/** Accept or Decline: the hosts. */
export const mayAnswerQuotes = (client: unknown, eventId: string) => may(client, 'may_answer_quotes', { p_event_id: eventId });

/** Send a counter or a payment plan: the hosts, or somebody they let change Suppliers and see the amounts. */
export const mayProposePrice = (client: unknown, eventId: string, vendorProfileId: string) =>
  may(client, 'may_propose_price', { p_event_id: eventId, p_vendor_profile_id: vendorProfileId });

/** The shop's side: its owner, a Shop Manager, or the Account Manager who has this client. */
export const mayChangeThisClient = (client: unknown, eventId: string, vendorProfileId: string) =>
  may(client, 'may_change_client', { p_event_id: eventId, p_vendor_profile_id: vendorProfileId });
export const PACKAGE_ASKED_NOTICE = 'quote_package_asked';
export const PACKAGE_ASKED_WAITS =
  'You asked this shop to book its package, and it hasn’t answered yet. To accept this quote instead, take the package back first. The quote stays here.';

/** What the host reads for either notice; null for any other. */
export const packageRefusalWords = (notice: string | null | undefined): string | null =>
  notice === PACKAGE_PRICE_NOTICE ? PACKAGE_PRICE_STANDS : notice === PACKAGE_ASKED_NOTICE ? PACKAGE_ASKED_WAITS : null;
