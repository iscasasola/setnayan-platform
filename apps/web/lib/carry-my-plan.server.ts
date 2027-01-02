import 'server-only';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveGuestSessionSecret } from '@/lib/guest-session';
import { applyPersistentCookieDefaults, readClientType } from '@/lib/supabase/cookies';
import { createAdminClient } from '@/lib/supabase/admin';
import { planInWords } from '@/lib/pending-plan.server';

/**
 * 🧳 "TAKE THIS PLAN TO THE ACCOUNT I SIGN IN TO" (30 Dec 2026).
 *
 * A plan made before the account lives on an account without an email. Signing in with Google, Apple or an account the
 * person already has opens a DIFFERENT account, and the plan stayed behind. On "Secure my plan" the server now reads
 * whose plan is open HERE (its own `getUser`, never the browser's word) and notes it in a short signed cookie; the
 * sign-in that follows carries the plan over (`move_my_saved_plan`, all or nothing).
 *
 * 🔒 It moves only when all of it is true: the note is valid and under 15 minutes old, the session this browser holds at
 * that moment is still that plan's own, and the sign-in came from the page that said so (`CARRY_FIELD` in the form, or a
 * Google / Apple start that carried it; any other start throws the note away). The note is gone after any outcome.
 *
 * 🔑 IF IT FAILS SHE STILL HOLDS HER PLAN: the session cookies as they were are kept in hand during the request and put
 * back, so the answer the browser gets is the plan's own session again, never the new one. If it works, the old account
 * is empty and its sessions end.
 */
export const CARRY_FIELD = 'carry';
export const CARRY_COOKIE = 'sn_carry_plan';
const PURPOSE = 'carry_plan';
const MAX_AGE_S = 15 * 60;

export const CARRY_REFUSALS = {
  plan_has_money: 'There is an order on this plan, so it can’t move to another account. Your plan is still open here. Use an email that has no account yet, and everything stays as it is.',
  plan_seat_taken: 'That account is already on this event as a guest or a helper, so the plan can’t move to it. Your plan is still open here. Use an email that has no account yet, and everything stays as it is.',
  plan_not_moved: 'Your plan could not be moved to that account. It is still open here. Please try again.',
} as const;
export type CarryRefusal = keyof typeof CARRY_REFUSALS;

type Jar = Pick<Awaited<ReturnType<typeof cookies>>, 'get' | 'getAll' | 'set'>;
export type HeldPlan = { userId: string; session: { name: string; value: string }[] };

function secret(): Uint8Array | null {
  const r = resolveGuestSessionSecret();
  return r.ok ? new TextEncoder().encode(r.material) : null;
}

/** The user this browser holds, when it is a plan without an account. */
async function openPlanUser(supabase: SupabaseClient): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.is_anonymous && !data.user.email ? data.user.id : null;
}

export async function dropCarry(jar?: Jar): Promise<void> {
  const c = jar ?? (await cookies());
  if (c.get(CARRY_COOKIE)) c.set(CARRY_COOKIE, '', { path: '/', maxAge: 0 });
}

/** Note whose plan is open here. False: there is none, and nothing is noted. */
export async function noteCarry(supabase: SupabaseClient, jar?: Jar): Promise<boolean> {
  const c = jar ?? (await cookies());
  const key = secret();
  const uid = key ? await openPlanUser(supabase) : null;
  if (!key || !uid) {
    await dropCarry(c);
    return false;
  }
  const token = await new SignJWT({ purpose: PURPOSE, uid })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_S}s`)
    .sign(key);
  c.set(CARRY_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: MAX_AGE_S });
  return true;
}

/** The plan that is noted AND still the one open in this browser. Reads only. */
async function notedPlan(supabase: SupabaseClient, jar: Jar): Promise<string | null> {
  const key = secret();
  const token = jar.get(CARRY_COOKIE)?.value;
  if (!key || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    if (payload.purpose !== PURPOSE || typeof payload.uid !== 'string') return null;
    return (await openPlanUser(supabase)) === payload.uid ? payload.uid : null;
  } catch {
    return null;
  }
}

/** Before a sign-in: take the note (it is spent now) and keep the plan's session in hand. Null: nothing to carry. */
export async function holdPlan(supabase: SupabaseClient, jar?: Jar): Promise<HeldPlan | null> {
  const c = jar ?? (await cookies());
  const userId = await notedPlan(supabase, c);
  await dropCarry(c);
  if (!userId) return null;
  // Read after `getUser`, which may just have renewed the session.
  const session = c.getAll().filter((k) => k.name.startsWith('sb-')).map(({ name, value }) => ({ name, value }));
  return { userId, session };
}

/** The refusals `move_my_saved_plan` raises by name: nothing moved. */
const NAMED_REFUSAL = /plan_(?:not_a_saved_plan|no_such_account|has_money|seat_taken)/;

/** `said` null: moved (or it was there already). Else what went wrong, a lost connection included. */
async function moveOnce(admin: () => SupabaseClient, from: string, to: string): Promise<{ said: string | null; eventId: string | null }> {
  try {
    const { data, error } = await admin().rpc('move_my_saved_plan', { p_from: from, p_to: to });
    if (error) return { said: error.message || 'no words', eventId: null };
    const moved = (data as { moved?: unknown } | null)?.moved;
    return { said: null, eventId: Array.isArray(moved) && typeof moved[0] === 'string' ? moved[0] : null };
  } catch (e) {
    return { said: e instanceof Error ? e.message : String(e), eventId: null };
  }
}

/** 🔦 A tour is shown once to a person: the ones seen before the account count after it. Never a reason to fail the sign-in. */
async function keepToursSeen(admin: () => SupabaseClient, from: string, to: string): Promise<void> {
  try {
    const db = admin();
    const { data, error } = await db.from('users').select('user_id, tour_seen_keys').in('user_id', [from, to]);
    if (error) throw new Error(error.message);
    const keysOf = (id: string) => ((data ?? []).find((u) => u.user_id === id)?.tour_seen_keys ?? []) as string[];
    const seen = [...new Set([...keysOf(to), ...keysOf(from)])];
    if (seen.length === keysOf(to).length || !(data ?? []).some((u) => u.user_id === to)) return;
    const { error: unkept } = await db.from('users').update({ tour_seen_keys: seen }).eq('user_id', to);
    if (unkept) throw new Error(unkept.message);
  } catch (e) {
    console.error('[carry-my-plan] the tours seen were not kept:', e instanceof Error ? e.message : e);
  }
}

/** After the sign-in: move the plan, or put the plan's own session back as it was. */
export async function deliverPlan(
  held: HeldPlan,
  toUserId: string,
  supabase: SupabaseClient,
  endOldSessions: (userId: string) => Promise<unknown>,
  jar?: Jar,
  admin: () => SupabaseClient = createAdminClient,
): Promise<{ ok: true; eventId: string | null } | { ok: false; why: CarryRefusal }> {
  let { said, eventId } = await moveOnce(admin, held.userId, toUserId);
  // An answer that never came may be a move that did happen: "still open here" would then be untrue. The move is
  // safe to ask for twice, so ask once more; a refusal by name is an answer and is not asked again.
  if (said !== null && !NAMED_REFUSAL.test(said)) ({ said, eventId } = await moveOnce(admin, held.userId, toUserId));
  if (said === null) {
    await keepToursSeen(admin, held.userId, toUserId);
    await endOldSessions(held.userId).catch((e: unknown) => console.error('[carry-my-plan] the empty account keeps a session:', e));
    return { ok: true, eventId };
  }
  const refusal = said;
  console.error('[carry-my-plan] not moved:', refusal);
  const why = (Object.keys(CARRY_REFUSALS) as CarryRefusal[]).find((k) => refusal.includes(k)) ?? 'plan_not_moved';
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  const c = jar ?? (await cookies());
  const hint = readClientType(c.get('setnayan-client-type')?.value);
  const mine = new Set(held.session.map((k) => k.name));
  for (const k of c.getAll()) if (k.name.startsWith('sb-') && !mine.has(k.name)) c.set(k.name, '', { path: '/', maxAge: 0 });
  for (const k of held.session) c.set(k.name, k.value, applyPersistentCookieDefaults(undefined, hint));
  return { ok: false, why };
}

/** For the sign-in card: the plan that would go along, by name. */
export async function carryingInWords(supabase: SupabaseClient): Promise<string | null> {
  const uid = await notedPlan(supabase, await cookies());
  return uid ? ((await planInWords(createAdminClient(), uid))?.name ?? null) : null;
}
