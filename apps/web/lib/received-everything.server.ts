import type { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { mayAnswerQuotes } from './quote-answer-right';
import { receiptsThatWait, type ReceiptAsk, type ReceiptRow } from './received-everything';

type Client = Awaited<ReturnType<typeof createClient>>;

/** The suppliers who marked their service complete and wait for the hosts' "Yes, I got everything". Only for a host. Null = unread. */
export async function readReceiptsThatWait(supabase: Client, eventId: string): Promise<ReceiptAsk[] | null> {
  const { data, error } = await supabase
    .from('event_vendors')
    .select('vendor_id, vendor_name, status, archived_at, package_role, event_vendor_package_id, completion_status, service_marked_complete_at, customer_confirmed_received_at')
    .eq('event_id', eventId)
    .not('service_marked_complete_at', 'is', null)
    .is('customer_confirmed_received_at', null)
    .order('service_marked_complete_at', { ascending: true });
  if (error) {
    logQueryError('readReceiptsThatWait', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const waiting = receiptsThatWait((data ?? []) as unknown as ReceiptRow[], Date.now());
  if (waiting.length === 0) return [];
  return (await mayAnswerQuotes(supabase, eventId)) ? waiting : [];
}
