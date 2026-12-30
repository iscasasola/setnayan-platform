import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { PayoutReadiness } from '@/lib/deposit-pay-step';
import { SHOP_FEE_PAYER, SHOP_MONEY_PEOPLE, type ClientFeeState } from '@/lib/shop-money-people';

/**
 * WHO DOES THE SHOP'S MONEY STEPS, BY NAME, for a teammate who may not: buying a gift, paying a booking fee, adding a way to
 * be paid. Asked only once the caller is known to work in this shop. A read that fails, or people without a name yet,
 * falls back to the roles ("the shop’s owner or a Shop Manager"): never a wrong name, never nobody.
 */
export async function shopMoneyPeople(vendorProfileId: string): Promise<string> {
  const admin = createAdminClient();
  const [shop, team] = await Promise.all([
    admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
    admin.from('vendor_team_members').select('user_id').eq('vendor_profile_id', vendorProfileId).in('role', ['owner', 'admin']).is('deactivated_at', null),
  ]);
  if (shop.error || team.error) {
    logQueryError('shopMoneyPeople', shop.error ?? team.error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return SHOP_MONEY_PEOPLE;
  }
  const owner = (shop.data as { user_id: string | null } | null)?.user_id ?? null;
  const ids = [...new Set([owner, ...((team.data ?? []) as Array<{ user_id: string | null }>).map((t) => t.user_id)])].filter((id): id is string => Boolean(id));
  if (ids.length === 0) return SHOP_MONEY_PEOPLE;
  const { data, error } = await admin.from('users').select('user_id, display_name').in('user_id', ids);
  if (error) {
    logQueryError('shopMoneyPeople.names', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return SHOP_MONEY_PEOPLE;
  }
  const named = new Map(((data ?? []) as Array<{ user_id: string; display_name: string | null }>).map((u) => [u.user_id, u.display_name?.trim() || null]));
  const names = [...new Set(ids.map((id) => named.get(id)).filter((n): n is string => Boolean(n)))].slice(0, 3);
  return names.length === 0 ? SHOP_MONEY_PEOPLE : names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}

/**
 * WHO A SHOP'S BOOKING FEES ARE BILLED TO: the shop row's own account (`mintBookingFeeOrder`'s payer), the only one the
 * fee's pay page opens for. A read that fails names the role and no id, so nobody is sent to a page that may not open.
 */
export async function shopFeePayer(vendorProfileId: string): Promise<{ userId: string | null; name: string }> {
  const admin = createAdminClient();
  const { data, error } = await admin.from('vendor_profiles').select('user_id').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) logQueryError('shopFeePayer', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
  const userId = (data as { user_id: string | null } | null)?.user_id ?? null;
  if (!userId) return { userId: null, name: SHOP_FEE_PAYER };
  const { data: person, error: nameErr } = await admin.from('users').select('display_name').eq('user_id', userId).maybeSingle();
  if (nameErr) logQueryError('shopFeePayer.name', nameErr, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
  return { userId, name: (person as { display_name: string | null } | null)?.display_name?.trim() || SHOP_FEE_PAYER };
}

/** Can this shop be paid at all? Yes or no, asked of the database for the person signed in; a refused read says nothing. */
export async function myShopsWayToBePaid(supabase: SupabaseClient, vendorProfileId: string): Promise<PayoutReadiness> {
  const { data, error } = await supabase.rpc('my_shop_has_a_way_to_be_paid', { p_vendor_profile_id: vendorProfileId });
  if (error) {
    logQueryError('myShopsWayToBePaid', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return 'unreadable';
  }
  return data === true ? 'ready' : data === false ? 'none' : 'unreadable';
}

/** Where this client's booking fee stands, without an amount. Null = nothing to say, or it could not be read. */
export async function myClientsFeeState(supabase: SupabaseClient, vendorProfileId: string, eventId: string): Promise<ClientFeeState | null> {
  const { data, error } = await supabase.rpc('my_client_fee_state', { p_vendor_profile_id: vendorProfileId, p_event_id: eventId });
  if (error) {
    logQueryError('myClientsFeeState', error, { vendor_profile_id: vendorProfileId, event_id: eventId }, 'graceful_degrade');
    return null;
  }
  const row = (Array.isArray(data) ? data[0] : data) as { fee_state?: string | null; due_on?: string | null } | null | undefined;
  return row?.fee_state ? { state: row.fee_state, dueOn: row.due_on ?? null } : null;
}
