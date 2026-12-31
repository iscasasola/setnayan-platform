/**
 * 💳 THE PAYMENT PLAN, FOLDED TO ONE ROW IN THE SUPPLIER CHAT (DECISION_LOG 2026-11-16 CHAT-09, owner "Yes, build it";
 * drawing `chat-room-proto.html` §1). The plan card sat open above the conversation and took ~45% of a phone; in the
 * chat it is now ONE 44 px row — "Plan · ₱0 of ₱8,750 · next ₱1,750 Nov 15" — that opens in place. The customer card's
 * Payment tab keeps the whole card (it is not folded there).
 *
 * Pure: the row's words, and the "a newly logged payment opens it once" rule (copied from the due-now pins'
 * remembered fold, `chat-pins.tsx`: the ids already seen on this device; a NEW one opens the row once).
 * 🔒 lib/the-plan-folds-to-one-row.test.ts
 */
import type { PlanRollup } from './vendor-service-payment-schedules';
import { formatPhp } from './php';
import { awaitsTheSupplier, type PaymentDispute } from './payment-refusal';

/**
 * What "of" says beside what was paid. A price lowered after its payments leaves a plan that adds up to what was PAID:
 * every row is, so none can shrink. The price agreed now is said instead, as the couple's page and the Budget say it.
 */
export function agreedBesidePlan(planTotalPhp: number, leftPhp: number, agreedNowPhp: number | null | undefined): number {
  return leftPhp <= 0 && agreedNowPhp != null && agreedNowPhp > 0 && agreedNowPhp < planTotalPhp ? agreedNowPhp : planTotalPhp;
}

const peso = (n: number) => formatPhp(Math.abs(Math.round(n)));

/** "Nov 15" — a frozen due date is DATE-ONLY (YYYY-MM-DD), anchored at UTC noon so Manila never shifts it a day. */
export function planShortDate(isoDate: string | null): string | null {
  if (!isoDate) return null;
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(d);
}

/**
 * The folded row's words, after the bold "Plan": the received-of-total roll-up, then the ONE thing that matters next —
 * the same facts, in the same order, the open card says (`vendor-payment-live.tsx`), cut to one line.
 */
export function planFoldLine(rollup: PlanRollup, cleared: boolean, hasSteps: boolean, todayIso: string | null, waitingPhp = 0): string {
  if (cleared) return 'cleared · nothing outstanding';
  if (!hasSteps || rollup.total <= 0) return 'no payment schedule';
  const head = `${peso(rollup.received)} of ${peso(rollup.total)}`;
  // What waits for an answer stands first: at 360 px the end of the row is cut off.
  if (rollup.pending > 0) return `${peso(rollup.pending)} to confirm · ${head}`;
  // A payment logged beside the plan (every line of it is paid) still waits for an answer: never "all confirmed".
  if (waitingPhp > 0) return `${peso(waitingPhp)} to confirm · ${head}`;
  const next = planNextWords(rollup, todayIso);
  return next ? `${head} · ${next}` : `${head} · all confirmed`;
}

/**
 * The same row on a booking with no plan: what waits for the shop's answer. A payment the shop said never arrived waits
 * for nobody, so it is not in the sum; when there is nothing else, the row says that instead.
 */
export function paymentsFoldLine(payments: readonly { amountPhp: number; dispute?: PaymentDispute | null }[]): string {
  const sum = (rows: typeof payments) => peso(rows.reduce((s, p) => s + p.amountPhp, 0));
  const waiting = payments.filter(awaitsTheSupplier);
  return waiting.length > 0 ? `${sum(waiting)} to confirm` : `${sum(payments)} not received`;
}

/**
 * The plan's next payment in a few words — "next ₱1,750 Nov 15", or "₱5,350 overdue since Nov 13" once its day has
 * passed (owner screenshot 17 Nov: "next ₱5,350 Nov 13" on the 17th). `todayIso` is Manila's today from the server;
 * null (unknown) keeps the plain "next" — never a guessed "overdue". Null when nothing is left to pay.
 * An estimate says so and is never late: nobody asked for it yet.
 * One source for the chat's plan row and the client's Details numbers.
 */
/**
 * Is a payment due on `dueDate` past due on `todayIso` (Manila's today)? The ONE rule the chat's plan row, Details and
 * the Payment page's Next line all read. An unknown day on either side is never "overdue" — never a guess.
 */
export function isPastDue(dueDate: string | null | undefined, todayIso: string | null | undefined): boolean {
  return Boolean(dueDate && todayIso && dueDate.slice(0, 10) < todayIso.slice(0, 10));
}

export function planNextWords(rollup: PlanRollup, todayIso: string | null): string | null {
  if (!rollup.next) return null;
  const when = planShortDate(rollup.next.dueDate);
  // Open again after a refund: it has no day until both sides agree one, and it is no guess.
  if (rollup.next.toAgree) return `next ${peso(rollup.next.amountPhp)} to agree`;
  if (rollup.next.estimated) return `next estimated ${peso(rollup.next.amountPhp)}${when ? ` ${when}` : ''}`;
  if (when && isPastDue(rollup.next.dueDate, todayIso)) {
    return `${peso(rollup.next.amountPhp)} overdue since ${when}`;
  }
  return `next ${peso(rollup.next.amountPhp)}${when ? ` ${when}` : ''}`;
}

/** The device's memory of the logged payments already shown, per chat. */
export const PLAN_FOLD_SEEN_KEY = (threadId: string) => `sn-chat-plan-seen:${threadId}`;

/**
 * Does the row open by itself? Only for a logged payment this device has NOT shown yet — once; after that the person's
 * own tap decides. `seenRaw` is what the device remembered (`null` = never), the ids joined by `|`.
 */
export function planFoldOpensFor(pendingIds: readonly string[], seenRaw: string | null): boolean {
  const seen = new Set((seenRaw ?? '').split('|').filter(Boolean));
  return pendingIds.some((id) => !seen.has(id));
}
