import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { HOLD_DAYS, planPapersHold, type HoldApplication, type HoldRow } from '@/lib/papers-hold';

/**
 * 🕰 The server half of `lib/papers-hold.ts`, and the ONLY writer of `vendor_profiles.renewal_held_due_at`. SERVICE ROLE,
 * made here: the renewal day is a trust column no session reads or writes. Every caller names a shop it already proved.
 *
 * Every write is conditional on the dates that were read, so an approval that lands in between is never undone.
 * The column may not be there yet (the migration follows the code): then nothing is held, and nothing else changes.
 */
const COLS = 'vendor_profile_id, verification_state, next_renewal_due_at, renewal_held_due_at, papers_lapsed_at';
const PAGE = 100;

type Row = HoldRow & { vendor_profile_id: string };

/** The database says the column does not exist (Postgres 42703 · PostgREST's schema cache PGRST204). Nothing else. */
export function holdColumnMissing(error: { code?: string | null } | null): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

/** `undefined` = not read; null = not held; a date = the shop's true renewal day. */
export async function readHeldDueAt(vendorProfileId: string): Promise<string | null | undefined> {
  const { data, error } = await createAdminClient()
    .from('vendor_profiles')
    .select('renewal_held_due_at')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (holdColumnMissing(error)) return null;
  if (error) {
    logQueryError('papers-hold: held day', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return undefined;
  }
  return (data as { renewal_held_due_at: string | null } | null)?.renewal_held_due_at ?? null;
}

/** What a writer that gives the shop a NEW renewal day adds to its own update: the hold is over. Only when one stands. */
export async function endOfHold(vendorProfileId: string): Promise<{ renewal_held_due_at?: null }> {
  return (await readHeldDueAt(vendorProfileId)) === null ? {} : { renewal_held_due_at: null };
}

/** shop → its true renewal day and since when its papers wait, for the held ones of `ids`. null = not read. */
export async function readHeldShops(ids: readonly string[]): Promise<Map<string, { trueDueAt: string; waitingSince: string | null }> | null> {
  const out = new Map<string, { trueDueAt: string; waitingSince: string | null }>();
  if (ids.length === 0) return out;
  const admin = createAdminClient();
  for (let i = 0; i < ids.length; i += PAGE) {
    const some = ids.slice(i, i + PAGE);
    const { data, error } = await admin.from('vendor_profiles').select('vendor_profile_id, renewal_held_due_at').in('vendor_profile_id', some).not('renewal_held_due_at', 'is', null);
    if (holdColumnMissing(error)) return out;
    if (error) {
      logQueryError('papers-hold: held shops', error, { shops: some.length }, 'graceful_degrade');
      return null;
    }
    const held = (data ?? []) as Array<{ vendor_profile_id: string; renewal_held_due_at: string }>;
    const apps = held.length > 0 ? await latestApplications(admin, held.map((h) => h.vendor_profile_id)) : new Map<string, HoldApplication>();
    for (const h of held) out.set(h.vendor_profile_id, { trueDueAt: h.renewal_held_due_at, waitingSince: apps?.get(h.vendor_profile_id)?.submitted_at ?? null });
  }
  return out;
}

/** Each shop's latest application. null = not read: nothing may be decided about any of them. */
async function latestApplications(admin: SupabaseClient, ids: readonly string[]): Promise<Map<string, HoldApplication> | null> {
  const out = new Map<string, HoldApplication>();
  for (const id of ids) {
    const { data, error } = await admin
      .from('vendor_verification_applications')
      .select('status, submitted_at')
      .eq('vendor_profile_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      logQueryError('papers-hold: latest application', error, { vendor_profile_id: id }, 'graceful_degrade');
      return null;
    }
    out.set(id, (data as HoldApplication) ?? null);
  }
  return out;
}

async function settleRenewalHold(admin: SupabaseClient, row: Row, app: HoldApplication, now: Date): Promise<boolean> {
  const plan = planPapersHold(row, app, now);
  if (plan.kind === 'none') return true;
  let q = admin
    .from('vendor_profiles')
    .update({
      next_renewal_due_at: plan.dueAt,
      renewal_held_due_at: plan.kind === 'hold' ? plan.trueDueAt : null,
      updated_at: now.toISOString(),
    })
    .eq('vendor_profile_id', row.vendor_profile_id)
    .eq('verification_state', 'verified')
    .is('papers_lapsed_at', null)
    .eq('next_renewal_due_at', row.next_renewal_due_at!);
  q = row.renewal_held_due_at === null ? q.is('renewal_held_due_at', null) : q.eq('renewal_held_due_at', row.renewal_held_due_at);
  const { error } = await q;
  if (error) logQueryError('papers-hold: write', error, { vendor_profile_id: row.vendor_profile_id });
  return !error;
}

/** One shop, right after its papers were sent or answered. NEVER THROWS: the daily pass settles what this could not. */
export async function settlePapersHold(vendorProfileId: string, now: Date = new Date()): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from('vendor_profiles').select(COLS).eq('vendor_profile_id', vendorProfileId).maybeSingle();
    if (error) {
      if (!holdColumnMissing(error)) logQueryError('papers-hold: shop', error, { vendor_profile_id: vendorProfileId });
      return;
    }
    if (!data) return;
    const apps = await latestApplications(admin, [vendorProfileId]);
    if (apps) await settleRenewalHold(admin, data as Row, apps.get(vendorProfileId) ?? null, now);
  } catch (e) {
    console.error('[papers-hold] not settled:', e instanceof Error ? e.message : String(e));
  }
}

/**
 * The daily pass, BEFORE anything is reminded or lapsed: every held shop, and every shop whose day is inside the margin
 * or over. `false` = something could not be read or written; the caller then lapses nobody and reports the error.
 */
export async function settleAllPapersHolds(now: Date = new Date()): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const horizon = new Date(now.getTime() + HOLD_DAYS * 86_400_000).toISOString();
    let ok = true;
    let after = '';
    for (;;) {
      let q = admin
        .from('vendor_profiles')
        .select(COLS)
        .eq('verification_state', 'verified')
        .is('papers_lapsed_at', null)
        .or(`renewal_held_due_at.not.is.null,next_renewal_due_at.lte.${horizon}`)
        .order('vendor_profile_id', { ascending: true })
        .limit(PAGE);
      if (after) q = q.gt('vendor_profile_id', after);
      const { data, error } = await q;
      if (holdColumnMissing(error)) return true;
      if (error) {
        logQueryError('papers-hold: candidates', error);
        return false;
      }
      const rows = (data ?? []) as Row[];
      const apps = await latestApplications(admin, rows.map((r) => r.vendor_profile_id));
      if (!apps) return false;
      for (const row of rows) ok = (await settleRenewalHold(admin, row, apps.get(row.vendor_profile_id) ?? null, now)) && ok;
      if (rows.length < PAGE) return ok;
      after = rows[rows.length - 1]!.vendor_profile_id;
    }
  } catch (e) {
    console.error('[papers-hold] pass failed:', e instanceof Error ? e.message : String(e));
    return false;
  }
}
