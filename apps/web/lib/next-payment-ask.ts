/**
 * What is still to pay of a shop's asks. One rule for every place that shows one: the hosts' pay card, their list of asks,
 * and the plan's steps (`asked-estimates.ts`).
 */

/** What a shop asked for on one booking, as the pay card shows it: only what is still to pay of it. */
export type PaymentAsked = { amountCentavos: number; dueDate: string | null };

export type AskRow = { amount_php: number | string | null; due_date: string | null; created_at: string };
/** A payment on the booking. One the shop said never arrived is not handed in. */
export type AskPayment = { amountCentavos: number; loggedAt: string };

/**
 * The asks still waiting for money, the oldest first. An ask holds no payments of its own, so a payment logged after an
 * ask answers it, the oldest one first; one logged before the ask was already known to the shop when it asked.
 * `left` null = the asked amount was not read: it stays on the list, without an amount.
 */
export function asksStillOpen<Row extends AskRow>(rows: readonly Row[], payments: readonly AskPayment[]): { row: Row; left: number | null }[] {
  const asks = [...rows]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map((row) => ({ row, left: row.amount_php == null || !Number.isFinite(Number(row.amount_php)) ? null : Math.round(Number(row.amount_php) * 100) }));
  for (const p of payments) {
    let rest = p.amountCentavos;
    for (const a of asks) {
      if (rest <= 0) break;
      if (!a.left || a.left <= 0 || Date.parse(a.row.created_at) > Date.parse(p.loggedAt)) continue;
      const taken = Math.min(rest, a.left);
      a.left -= taken;
      rest -= taken;
    }
  }
  return asks.filter((a) => a.left === null || a.left > 0);
}

/** Which one the pay card names: the earliest due, one without a day last. An amount that was not read is not named. */
export function nextPaymentAsk(rows: readonly AskRow[], payments: readonly AskPayment[]): PaymentAsked | null {
  const [next] = asksStillOpen(rows, payments)
    .filter((a) => a.left !== null)
    .sort((a, b) => (a.row.due_date ?? '9999').localeCompare(b.row.due_date ?? '9999'));
  return next ? { amountCentavos: next.left!, dueDate: next.row.due_date } : null;
}
