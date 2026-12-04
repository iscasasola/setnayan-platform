/**
 * payments-still-owed.ts — 💸 THE ONE LIST OF PAYMENTS STILL TO SETTLE (walkthrough 29 Nov, N4: Home's Budget card said
 * "8 payments to settle · 7 suppliers" while the Budget page listed 15, 9 of them overdue).
 *
 * Read from the ONE resolver's lines (`resolveEventMoney`, lib/budget-truth.ts): agreed money, owed to a supplier, still
 * owing, and a payment of its own — a line of the supplier's breakdown or a change agreed on top (the only money lines
 * that carry a due day). The Budget page's supplier dues (`buildBudgetList`) are this list's dated lines; Home's Budget
 * card (`homePaysFrom`) is this list. Pure, type-only imports — it rides in no bundle a page does not already carry.
 */
import type { MoneyLine } from './budget-truth';

export function paymentsStillOwed<L extends Pick<MoneyLine, 'kind' | 'vendorId' | 'stillOwedPhp' | 'source'>>(lines: readonly L[]): L[] {
  return lines.filter(
    (l) => l.kind === 'committed' && l.vendorId !== null && l.stillOwedPhp > 0 && (l.source === 'vendor_line_item' || l.source === 'vendor_change_delta'),
  );
}
