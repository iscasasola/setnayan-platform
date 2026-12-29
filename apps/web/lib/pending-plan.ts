/**
 * pending-plan.ts — THE ADDRESS A PLAN WITHOUT AN ACCOUNT IS WAITING FOR. Pure: the shape, the words, the clock.
 *
 * "Secure my plan" asks an email. Until its link is opened AND pressed, that address is only pending: it is kept in the
 * account's `app_metadata` (which only the server writes), it is not the account's address, it keeps nobody else from
 * signing up with it, and nothing but the link is mailed to it. The work is in `pending-plan.server.ts`.
 */
export const PENDING_PLAN_KEY = 'plan_email';
/** How long the emailed link works. */
export const PLAN_LINK_HOURS = 24;

export type PendingPlan = {
  email: string;
  /** Changes with every send, so only the newest link works. */
  nonce: string;
  at: string;
  /** Where the plan was open. */
  next: string;
  /** A `/signup?refc=` code, counted once the account is made. */
  refc?: string;
};

type WithMeta = { app_metadata?: Record<string, unknown> | null } | null | undefined;

export function pendingPlanOf(user: WithMeta): PendingPlan | null {
  const p = user?.app_metadata?.[PENDING_PLAN_KEY] as Partial<PendingPlan> | null | undefined;
  if (!p || typeof p.email !== 'string' || !p.email || typeof p.nonce !== 'string' || typeof p.at !== 'string') return null;
  return { email: p.email, nonce: p.nonce, at: p.at, next: typeof p.next === 'string' ? p.next : '/dashboard', ...(typeof p.refc === 'string' ? { refc: p.refc } : {}) };
}

/** Is its link still inside its day? */
export function planLinkLive(p: PendingPlan | null, nowMs: number): p is PendingPlan {
  const at = p ? Date.parse(p.at) : NaN;
  return Number.isFinite(at) && nowMs - at < PLAN_LINK_HOURS * 60 * 60 * 1000;
}

export const PLAN_LINK_WORDS = {
  title: 'Is this your plan?',
  becomes: 'Press Yes and this email becomes its account:',
  elsewhere: 'Phones where the plan is open now will need to sign in again.',
  yes: 'Yes, it’s mine',
  no: 'This isn’t mine',
  refused: 'Thank you. Nothing was saved to your email.',
  gone: 'This link was used already, or a newer one was sent. If your plan is saved, sign in. If not, open the plan and send yourself a new link.',
} as const;
