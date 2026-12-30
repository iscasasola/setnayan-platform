/** What a shop asked for on one booking, as the pay card shows it: only what is still to pay of it. */
export type PaymentAsked = { amountCentavos: number; dueDate: string | null };

export type AskRow = { ask_id: string; amount_php: number | string | null; due_date: string | null; created_at: string };
/** A payment on the booking. One the shop said never arrived is not handed in. */
export type AskPayment = { amountCentavos: number; loggedAt: string };

/**
 * What is still to pay of each open ask. An ask holds no payments of its own, so a payment logged after an ask counts
 * for it, the earliest due ask first; one logged before the ask was already known to the shop when it asked.
 * `left` null = the asked amount was not read.
 */
export function asksStillOpen<Row extends AskRow>(rows: readonly Row[], payments: readonly AskPayment[]): { row: Row; left: number | null }[] {
  const asks = rows
    .map((row) => ({ row, left: row.amount_php == null || !Number.isFinite(Number(row.amount_php)) ? null : Math.round(Number(row.amount_php) * 100) }))
    .sort((a, b) => (a.row.due_date ?? '9999').localeCompare(b.row.due_date ?? '9999') || Date.parse(a.row.created_at) - Date.parse(b.row.created_at));
  for (const p of [...payments].sort((a, b) => Date.parse(a.loggedAt) - Date.parse(b.loggedAt))) {
    let rest = p.amountCentavos;
    for (const a of asks) {
      if (!(rest > 0) || !a.left || !(Date.parse(a.row.created_at) <= Date.parse(p.loggedAt))) continue;
      const taken = Math.min(rest, a.left);
      a.left -= taken;
      rest -= taken;
    }
  }
  return asks.filter((a) => a.left === null || a.left > 0);
}

/** Which one comes next on the pay card. An amount that was not read is not named. */
export function nextPaymentAsk(rows: readonly AskRow[], payments: readonly AskPayment[]): PaymentAsked | null {
  const next = asksStillOpen(rows, payments).find((a) => a.left !== null);
  return next ? { amountCentavos: next.left!, dueDate: next.row.due_date } : null;
}
