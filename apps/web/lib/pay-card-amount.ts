import type { MoneyStep } from './accepted-quote-terms';

/**
 * lib/pay-card-amount.ts: the one amount on the hosts' pay card, in centavos. The card shows it big, the code to pay with
 * carries it and nothing else, and no amount on the card means none in the code.
 *
 * A later payment has its own amount; the first payment's belongs to the first payment only.
 */
export function payCardAmount(input: {
  step: MoneyStep | null | undefined;
  /** The first payment is still to be sent, and this card offers it. */
  firstDue: boolean;
  /** The first payment the accepted quote names. */
  firstCentavos: number | null | undefined;
  /** What is still to pay of what the shop asked for. It stands only where the quote names no amount. */
  askedCentavos?: number | null;
}): number | null {
  const { step } = input;
  if (step?.kind === 'installment_due' || step?.kind === 'installment_not_due_yet') return step.amountCentavos ?? (step.kind === 'installment_due' ? (input.askedCentavos ?? null) : null);
  return input.firstDue ? input.firstCentavos || input.askedCentavos || null : null;
}
