import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { eventDateWords } from '@/lib/event-date-words';
import { resolveGuestSessionSecret } from '@/lib/guest-session';
import { sendEmail } from '@/lib/email';
import { siteOrigin } from '@/lib/site-origin';
import { saveOnceMore } from '@/lib/save-once-more';
import { wholeSlug } from '@/lib/whole-slug';
import { ANON_EMAIL_DOMAIN, isPlaceholderEmail } from '@/lib/anon-onboarding';
import { PENDING_PLAN_KEY, PLAN_LINK_HOURS, REFUSED_PLAN_EMAILS_KEY, pendingPlanOf, planLinkLive, type PendingPlan } from '@/lib/pending-plan';

/**
 * 📝 A PLAN MADE BEFORE THE ACCOUNT GETS ITS ACCOUNT (29 Dec 2026).
 *
 * The email first, and the plan stays open on the phone it was made on: nothing here ends a session until the address
 * is proven. The link opens a page that names the plan and asks; OPENING it changes nothing (a mail scanner opens links
 * too) — one press does. The password comes after it, on the page every email-link account sets it on.
 *
 * 🔒 `email_confirm` below is the ONE place a deployed build marks an address as proven itself, and only on that press:
 * the signed link was mailed to this address alone, it names this account and this send, and it works once.
 */
const PURPOSE = 'plan_email';

function secret(): Uint8Array | null {
  const r = resolveGuestSessionSecret();
  return r.ok ? new TextEncoder().encode(r.material) : null;
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
/** One address, however it was typed. */
const addressHash = (email: string) => sha(`plan-email:${email.trim().toLowerCase()}`);
const refusedOf = (user: User | null | undefined): string[] => {
  const v = user?.app_metadata?.[REFUSED_PLAN_EMAILS_KEY];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
};

/**
 * Does another account already hold this address? Null: it could not be read. The profile row only points at the
 * account; the sign-in service says whose address it is. A row left behind by a press that was cut off names an address
 * its plan never proved, and must not stand in its real owner's way.
 */
async function heldByAnother(admin: SupabaseClient, email: string, userId: string): Promise<boolean | null> {
  const { data, error } = await admin.from('users').select('user_id').ilike('email', wholeSlug(email)).neq('user_id', userId).limit(10);
  if (error) return null;
  for (const row of data ?? []) {
    const { data: holder, error: holderError } = await admin.auth.admin.getUserById(row.user_id as string);
    if (holderError) return null;
    if (holder.user && !(holder.user.is_anonymous && !holder.user.email)) return true;
  }
  return false;
}

/** The plan's row back to its placeholder. It never keeps an address its account has not proved. */
async function putPlaceholderBack(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await saveOnceMore(() => admin.from('users').update({ email: `anon+${userId}${ANON_EMAIL_DOMAIN}` }).eq('user_id', userId).select('user_id'));
  if (error) console.error('[pending-plan] a plan’s row keeps an address it has not proved:', userId, error.message);
  return !error;
}

/**
 * Keep the address as pending and mail its link. The screen says the same whether or not the address has an account
 * (the answer here is only "did a mail go out"); the MAIL tells its reader which it is.
 */
export async function askPlanEmail(
  admin: SupabaseClient,
  input: { userId: string; email: string; next: string; refc?: string },
  send: typeof sendEmail = sendEmail,
): Promise<{ sent: boolean; refused?: true }> {
  const key = secret();
  if (!key) return { sent: false };
  const { data: mine } = await admin.auth.admin.getUserById(input.userId);
  // Its reader said "This isn't mine" to this plan: they are not written to again from here.
  if (refusedOf(mine?.user).includes(addressHash(input.email))) return { sent: false, refused: true };
  // The address is the account's only after the press. (Also puts right a press that was cut off half way.)
  if (mine?.user?.is_anonymous && !mine.user.email && !(await putPlaceholderBack(admin, input.userId))) return { sent: false };
  const linkSecret = randomBytes(32).toString('base64url');
  const pending: PendingPlan = { email: input.email, hash: sha(linkSecret), at: new Date().toISOString(), next: input.next, ...(input.refc ? { refc: input.refc } : {}) };
  // Written down only once the mail is out, so Home never says "sent" of a mail that wasn't, and a send that fails
  // leaves the link before it working.
  const keep = async (r: { ok: boolean }): Promise<{ sent: boolean }> => {
    if (!r.ok) return { sent: false };
    const { error } = await admin.auth.admin.updateUserById(input.userId, { app_metadata: { [PENDING_PLAN_KEY]: pending } });
    if (error) console.error('[pending-plan] the address was not kept:', error.message);
    return { sent: !error };
  };
  const held = await heldByAnother(admin, input.email, input.userId);
  // Not read: neither mail would be sure to be true, so none goes out and the page says so.
  if (held === null) return { sent: false };
  if (held) {
    const r = await send({
      to: input.email,
      subject: 'You already have a Setnayan account',
      text: [
        `Someone wants to save a plan on Setnayan with this email. This email already has an account, so nothing changed.`,
        ``,
        `If it was you: your plan is still open on the phone you made it on. To keep it, use another email there.`,
        `To open the account you have: ${siteOrigin()}/login`,
        ``,
        `If it wasn't you, you can ignore this email.`,
        ``,
        `—`,
        `Set na 'yan.`,
      ].join('\n'),
    });
    return keep(r);
  }
  const token = await new SignJWT({ purpose: PURPOSE, uid: input.userId, s: linkSecret })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${PLAN_LINK_HOURS}h`)
    .sign(key);
  const r = await send({
    to: input.email,
    subject: 'Save your plan on Setnayan',
    text: [
      `Open this link to save your plan to an account with this email. It works for ${PLAN_LINK_HOURS} hours, on any device:`,
      ``,
      `${siteOrigin()}/auth/confirm?plan=${encodeURIComponent(token)}`,
      ``,
      `If you didn't ask for this, you can ignore this email. Nothing is saved to it unless you press Yes on that page.`,
      ``,
      `—`,
      `Set na 'yan.`,
    ].join('\n'),
  });
  return keep(r);
}

export type PlanLink = { user: User; pending: PendingPlan };

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The plan a link names, while that link can still be used. Reads only: opening a link changes nothing. */
export async function readPlanLink(admin: SupabaseClient, token: string | null | undefined): Promise<PlanLink | null> {
  const key = secret();
  if (!key || !token) return null;
  try {
    const { payload } = await jwtVerify(token, key);
    if (payload.purpose !== PURPOSE || typeof payload.uid !== 'string' || typeof payload.s !== 'string') return null;
    const { data } = await admin.auth.admin.getUserById(payload.uid);
    const pending = pendingPlanOf(data.user);
    if (!data.user?.is_anonymous || !planLinkLive(pending, Date.now()) || !sameHash(pending.hash, sha(payload.s))) return null;
    return { user: data.user, pending };
  } catch {
    return null;
  }
}

/** What the page calls the plan: its name and its date, as far as it is known. Null: no event could be read. */
export async function planInWords(admin: SupabaseClient, userId: string): Promise<{ eventId: string; name: string; when: string } | null> {
  const { data } = await admin
    .from('event_members')
    .select('event_id, events!event_members_event_id_fkey!inner(display_name, event_date, event_date_precision)')
    .eq('user_id', userId)
    .eq('member_type', 'couple')
    .order('joined_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const e = data?.events as unknown as { display_name: string | null; event_date: string | null; event_date_precision: string | null } | undefined;
  return data && e ? { eventId: data.event_id as string, name: e.display_name || 'Your event', when: eventDateWords(e.event_date, e.event_date_precision) } : null;
}

/** "This isn't mine": the address is forgotten, the plan is untouched on its maker's phone. */
export async function refusePlanLink(admin: SupabaseClient, token: string | null | undefined): Promise<void> {
  const link = await readPlanLink(admin, token);
  if (!link) return;
  const refused = [...new Set([...refusedOf(link.user), addressHash(link.pending.email)])];
  await admin.auth.admin.updateUserById(link.user.id, { app_metadata: { [PENDING_PLAN_KEY]: null, [REFUSED_PLAN_EMAILS_KEY]: refused } });
}

/**
 * The press. The account gets its address, proven, and loses its "no account" mark. Pressed on a device that does not
 * hold the plan, every other session ends: two people never share one account because one of them mistyped an email.
 * `sameDevice`: this browser is the one the plan is open in.
 */
export async function confirmPlanLink(
  admin: SupabaseClient,
  own: SupabaseClient,
  token: string | null | undefined,
  endOtherSessions: (userId: string) => Promise<{ ok: boolean }>,
): Promise<{ state: 'gone' | 'held' | 'failed' } | { state: 'saved'; signedIn: boolean; user: User; pending: PendingPlan }> {
  const link = await readPlanLink(admin, token);
  if (!link) return { state: 'gone' };
  const { user, pending } = link;
  const held = await heldByAnother(admin, pending.email, user.id);
  if (held !== false) return { state: held ? 'held' : 'failed' };
  // 🔒 ONE PRESS WINS. The row takes the address only while it still carries its placeholder, so of two presses at once
  // the second finds nothing to take and is told the link was used. Put back below when the account can't be made.
  const { data: mineRow } = await admin.from('users').select('email').eq('user_id', user.id).maybeSingle();
  if (!mineRow || !isPlaceholderEmail(mineRow.email)) return { state: 'gone' };
  const { data: won, error: rowError } = await admin.from('users').update({ email: pending.email, account_type: 'customer' }).eq('user_id', user.id).eq('email', mineRow.email).select('user_id');
  if (rowError) return { state: (await heldByAnother(admin, pending.email, user.id)) ? 'held' : 'failed' };
  if (!won?.length) return { state: 'gone' };
  const { data: here } = await own.auth.getUser();
  const sameDevice = here.user?.id === user.id;
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    email: pending.email,
    email_confirm: true,
    user_metadata: { account_type: 'customer', needs_password: true },
    app_metadata: { [PENDING_PLAN_KEY]: null },
  });
  if (error) {
    // Somebody signed up with the address in between: the sign-in service keeps addresses unique, whole or not at all.
    console.error('[pending-plan] the account was not made:', error.message);
    // If even the second try fails, the next send puts it right.
    await putPlaceholderBack(admin, user.id);
    return { state: (await heldByAnother(admin, pending.email, user.id)) ? 'held' : 'failed' };
  }
  const saved = { state: 'saved', user, pending } as const;
  if (sameDevice) return { ...saved, signedIn: !(await own.auth.refreshSession()).error };
  // The account is made. Until the earlier phone is out, nobody is signed in here either.
  if (!(await endOtherSessions(user.id)).ok) return { ...saved, signedIn: false };
  const { data: made } = await admin.auth.admin.generateLink({ type: 'magiclink', email: pending.email });
  const hash = made?.properties?.hashed_token;
  if (!hash) return { ...saved, signedIn: false };
  const { error: inError } = await own.auth.verifyOtp({ type: 'magiclink', token_hash: hash });
  return { ...saved, signedIn: !inError };
}
