import { createClient } from '@/lib/supabase/server';
import { readFairSweep } from '@/lib/fair-presentation-sweep.server';
import { FairSweepList } from './fair-sweep-list';

/**
 * 🚫 "EDIT YOUR NAME" — the one sweep of live cards and shops (owner 2026-11-08, Build 2 item (5)).
 *
 * Every live name the supplier wrote (shop name · tagline · each live card · each live bundle) is asked the same
 * fair-presentation checks the editors ask; each one that needs an edit is a row with the ruled sentence and a door to
 * the field. In-app only: no email, no push, nothing written, NOTHING TAKEN DOWN — the card stays visible while it is
 * fixed, and the row is gone the moment it is.
 *
 * ONE READER (1 Dec 2026): the reads are `readFairSweep` (`lib/fair-presentation-sweep.server.ts`), the same one Today's
 * "Fix the name" rows use — never a second copy. Draws NOTHING when every name is fine. A read that failed says so in
 * one quiet line (never "all fine").
 */
export async function FairSweepNotice({ vendorProfileId, shopName, tagline }: { vendorProfileId: string; shopName: string | null; tagline: string | null }) {
  const supabase = await createClient();
  const { items, unread } = await readFairSweep(supabase, { vendorProfileId, shopName, tagline });
  return <FairSweepList items={items} unread={unread} />;
}
