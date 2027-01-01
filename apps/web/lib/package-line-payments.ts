import type { SupabaseClient } from '@supabase/supabase-js';
import { countedOnMainLine, mainLinesOf, PACKAGE_LINE_FACTS, type CountedPayment, type PackageLineFacts } from '@/lib/package-money';
import type { GivenBack } from '@/lib/refunds-taken-off';
import { refundsTakenOff } from '@/lib/refunds-taken-off-read';
import { logQueryError } from '@/lib/supabase/error-detect';

/**
 * For a reader of ONE booking: the payments logged on the lines its package covers, as they count on it. None for a row
 * that is not a package's main line. null = a read was refused, which is never "nothing was paid there".
 */
export async function readLinePayments<T extends { vendor_id: string }>(
  db: SupabaseClient,
  main: PackageLineFacts,
  columns: string,
): Promise<CountedPayment<T & GivenBack>[] | null> {
  if (main.package_role !== 'anchor' || !main.event_vendor_package_id) return [];
  const refused = (what: string, error: { message: string; code?: string }) => {
    logQueryError(`readLinePayments.${what}`, error, {}, 'graceful_degrade');
    return null;
  };
  const lines = await db
    .from('event_vendors')
    .select(`vendor_id, deposit_declined_at, ${PACKAGE_LINE_FACTS}`)
    .eq('event_vendor_package_id', main.event_vendor_package_id)
    .eq('package_role', 'covered');
  if (lines.error) return refused('lines', lines.error);
  const rows = (lines.data ?? []) as unknown as (PackageLineFacts & { deposit_declined_at: string | null })[];
  const mainLines = mainLinesOf([...rows, main]);
  const ids = [...mainLines].flatMap(([line, to]) => (to ? [line] : []));
  if (ids.length === 0) return [];
  const pays = await db
    .from('event_vendor_payments')
    .select(`vendor_id, is_deposit_record, vendor_confirmed_at, payment_refused_at, ${columns}`)
    .in('vendor_id', ids)
    .order('paid_at', { ascending: true });
  if (pays.error) return refused('payments', pays.error);
  const kept = await refundsTakenOff((pays.data ?? []) as unknown as T[]);
  if (kept === null) return null; // logged by its reader
  return countedOnMainLine(kept, mainLines, new Map(rows.map((r) => [r.vendor_id, r.deposit_declined_at])));
}
