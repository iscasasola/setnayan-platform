/**
 * pending-plan.ts — THE ADDRESS A PLAN WITHOUT AN ACCOUNT IS WAITING FOR. Pure: the shape, the words, the clock.
 *
 * "Secure my plan" asks an email. Until its link is opened AND pressed, that address is only pending: it is kept in the
 * account's `app_metadata` (which only the server writes), it is not the account's address, it keeps nobody else from
 * signing up with it, and nothing but the link is mailed to it. The work is in `pending-plan.server.ts`.
 */
import { safeNext } from './safe-next';
export const PENDING_PLAN_KEY = 'plan_email';
/** Addresses whose reader said "This isn't mine" (hashed): this plan mails them nothing more. */
export const REFUSED_PLAN_EMAILS_KEY = 'plan_email_refused';
/** The link's secret, taken out of the address bar into this short httpOnly cookie before any page loads. */
export const PLAN_LINK_COOKIE = 'sn_plan_link';
/** How long the emailed link works. */
export const PLAN_LINK_HOURS = 24;

export type PendingPlan = {
  email: string;
  /** sha256 of the newest link's secret. `app_metadata` travels in the account's own token, so its browser can read
   *  this: the secret itself is only ever in the mail. */
  hash: string;
  at: string;
  /** Where the plan was open. */
  next: string;
  /** A `/signup?refc=` code, counted once the account is made. */
  refc?: string;
};

type WithMeta = { app_metadata?: Record<string, unknown> | null } | null | undefined;

export function pendingPlanOf(user: WithMeta): PendingPlan | null {
  const p = user?.app_metadata?.[PENDING_PLAN_KEY] as Partial<PendingPlan> | null | undefined;
  if (!p || typeof p.email !== 'string' || !p.email || typeof p.hash !== 'string' || typeof p.at !== 'string') return null;
  return { email: p.email, hash: p.hash, at: p.at, next: typeof p.next === 'string' ? p.next : '/dashboard', ...(typeof p.refc === 'string' ? { refc: p.refc } : {}) };
}

/** Is its link still inside its day? */
export function planLinkLive(p: PendingPlan | null, nowMs: number): p is PendingPlan {
  const at = p ? Date.parse(p.at) : NaN;
  return Number.isFinite(at) && nowMs - at < PLAN_LINK_HOURS * 60 * 60 * 1000;
}

/**
 * "Save it first": where the sign-up goes back to. The page she was on (a shop she asked for a quote), and her plan when that
 * page is nowhere of its own. Only ever a path of this site (`safeNext`).
 */
export function saveFirstHref(eventId: string, from?: string | null): string {
  const page = safeNext(from, '/');
  const back = ['/', '/dashboard', '/login', '/signup', '/forgot-password'].includes(page.split(/[?#]/)[0]!) ? `/dashboard/${eventId}` : page;
  return `/signup?next=${encodeURIComponent(back)}`;
}

/** The plan just went to the account that signed in: its page says so once (`PlanSavedNotice`). */
export const PLAN_SAVED_PARAM = 'plan_saved';
/**
 * `eventId`: the plan that moved. A sign-in that named no page (the front page, or Home in general) opens the plan
 * itself. A named page always wins: an invitation, a payment, another event.
 */
export function planSavedHref(next: string, eventId?: string | null): string {
  const to = eventId && ['/', '/dashboard'].includes(next.split(/[?#]/)[0]!) ? `/dashboard/${eventId}` : next;
  return to.startsWith('/dashboard') ? `${to}${to.includes('?') ? '&' : '?'}${PLAN_SAVED_PARAM}=1` : to;
}

export const PLAN_LINK_WORDS = {
  title: 'Is this your plan?',
  becomes: 'Press Yes and this email becomes its account:',
  elsewhere: 'Phones where the plan is open now will need to sign in again.',
  yes: 'Yes, it’s mine',
  no: 'This isn’t mine',
  held: 'That email already has an account, so nothing was changed. Your plan is still open on the phone you made it on. There, press “Secure my plan”, then “Sign in”, and it goes to that account.',
  refused: 'Thank you. Nothing was saved to your email.',
  gone: 'This link was used already, or a newer one was sent. If your plan is saved, sign in. If not, open the plan and send yourself a new link.',
} as const;
