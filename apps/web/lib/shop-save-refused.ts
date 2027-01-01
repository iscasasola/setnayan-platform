import { logQueryError } from '@/lib/supabase/error-detect';

/** The words for a shop save the database turned down for a reason the shop cannot act on. */
export const SHOP_SAVE_REFUSED = 'Couldn’t save that just now. Nothing was changed — please try again.';

/**
 * A shop save the database refused, in words. The raw answer ("permission denied for function …") goes to the logs, where
 * it helps, and never to the screen, where it does not (shop walk, 25 Dec 2026). `adminsOnly` is the sentence for the one
 * refusal the person can act on: they are on the team, but not a Shop Manager.
 */
export function shopSaveRefused(where: string, error: { message: string; code?: string | null }, adminsOnly?: string): string {
  if (adminsOnly && /row-level security/i.test(error.message)) return adminsOnly;
  logQueryError(where, error);
  return SHOP_SAVE_REFUSED;
}

/** The shop's own row is its owner's to write, and it is always there: no row back means that somebody else pressed. */
export const SHOP_ROW_IS_THE_OWNERS = 'Only the shop’s owner can change this. Nothing was changed.';
