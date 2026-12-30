/** What a shop asked for on one booking, as the pay card shows it. */
export type PaymentAsked = { amountCentavos: number; dueDate: string | null };

/** Which open ask comes next: the earliest due one, one without a day last. An amount that was not read is no ask. */
export function nextPaymentAsk(rows: readonly { amount_php: number | string | null; due_date: string | null }[]): PaymentAsked | null {
  const asks = rows
    .map((r) => ({ amountCentavos: r.amount_php == null ? Number.NaN : Math.round(Number(r.amount_php) * 100), dueDate: r.due_date }))
    .filter((a) => Number.isFinite(a.amountCentavos) && a.amountCentavos > 0)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  return asks[0] ?? null;
}
