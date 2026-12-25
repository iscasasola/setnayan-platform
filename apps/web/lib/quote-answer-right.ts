/**
 * WHO MAY SETTLE A PRICE ON THE HOSTS' SIDE — accept or decline a quote, a counter or a payment plan.
 *
 * The hosts; or somebody they let change Suppliers (Edit) and see the amounts — never for their own shop's quote.
 * The rule itself is the database's (`may_answer_quotes`, asked inside `respond_vendor_proposal`, `answer_change_ask`
 * and `ask_for_a_change`). The screens ask it here only so they do not draw a button that would be refused.
 *
 * A question that did not get an answer draws the button as before: a host must never lose Accept to a dropped
 * connection, and the press itself is still refused by the database when it is not theirs.
 */
export const QUOTE_IS_THE_HOSTS = 'The hosts answer this quote. You can read it, but not accept or decline it.';

/** The counter and payment-plan editors, for the same reader. */
export const QUOTE_PRICE_IS_THE_HOSTS = 'The hosts change the price or the payment plan. You can ask for a change in words.';

/** The `?notice=` code the answer action comes back with when the press was not theirs. */
export const QUOTE_IS_THE_HOSTS_NOTICE = 'quote_hosts_answer';

type AnswerClient = {
  rpc: (
    fn: 'may_answer_quotes',
    args: { p_event_id: string; p_vendor_profile_id: string },
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
};

export async function mayAnswerQuotes(client: unknown, eventId: string, vendorProfileId: string): Promise<boolean> {
  const { data, error } = await (client as AnswerClient).rpc('may_answer_quotes', {
    p_event_id: eventId,
    p_vendor_profile_id: vendorProfileId,
  });
  if (error) {
    console.error('[supabase-error] quote-answer-right · rpc:may_answer_quotes', error.message ?? error);
    return true;
  }
  return data !== false;
}
