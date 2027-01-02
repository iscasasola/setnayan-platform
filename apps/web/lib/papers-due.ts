/**
 * papers-due.ts — 📄 ONE RENEWAL DAY: 30 MARCH (owner, 12 Nov 2026). Pure.
 *
 * Owner, verbatim: *"Renewal deadline. March 30. Shops who did not submit and get verified has no renewal. No deadline
 * for any shop until the submit. The renewal is for the shops who already submitted their documents last year. So their
 * goal is to renew their documents because it expired."* — and for the shops verified before the papers check and the
 * founders: *"Yes, their due is on March 30, 2027."*
 *
 * So a shop verified in year Y — its papers approved, or founders-verified — owes its papers by the END of 30 March of
 * Y + 1 (Manila). Approved in Nov 2026 → 30 Mar 2027; approved in Feb 2027 → 30 Mar 2028. A shop never verified has no
 * deadline at all (nothing here is ever written for it). The badge reads the date (`vendor_profiles.next_renewal_due_at`,
 * `lib/verified-badge.ts`); the 60-day reminder and the lapse follow it.
 */

/** Manila is UTC+8, with no daylight saving. */
const MANILA_MS = 8 * 3_600_000;

/** The END of 30 March of `year` in Manila — 23:59:59 +08, i.e. 15:59:59 UTC. */
export function papersDueIn(year: number): string {
  return `${String(year).padStart(4, '0')}-03-30T15:59:59.000Z`;
}

/** The Manila calendar day of an instant, `YYYY-MM-DD`; null when it is no instant at all. */
export function manilaDayOf(at: string | Date | null | undefined): string | null {
  const ms = at instanceof Date ? at.getTime() : at ? Date.parse(at) : NaN;
  return Number.isFinite(ms) ? new Date(ms + MANILA_MS).toISOString().slice(0, 10) : null;
}

/**
 * 🗓 LAST YEAR'S MAYOR'S PERMIT (owner, 2 Jan 2027: *"Accept until January 31"*). City halls renew permits through
 * January, so a permit whose printed last day is 31 December still counts when the shop SENT it by the end of the
 * 31 January after that day, Manila time. The day it was sent decides, never the day somebody looks at it.
 */
export function sentInTimeForLastYears(endsOn: string, sentOn: string): boolean {
  const y = /^(\d{4})-12-31$/.exec(endsOn)?.[1];
  return y !== undefined && sentOn <= `${Number(y) + 1}-01-31`;
}

/**
 * HAS THIS MAYOR'S PERMIT ENDED FOR US? Its printed last day when it has, else null. The one answer for the upload, the
 * checks on Submit and the person who approves. Last year's permit is taken as above, and never beyond the 30 March its
 * shop owes the new one by. All three are Manila days, `YYYY-MM-DD`.
 */
export function permitEndedOn(endsOn: string | null | undefined, when: { sentOn: string; today: string }): string | null {
  if (!endsOn || endsOn >= when.today) return null;
  const taken = sentInTimeForLastYears(endsOn, when.sentOn) && when.today <= `${Number(endsOn.slice(0, 4)) + 1}-03-30`;
  return taken ? null : endsOn;
}

/** Is this last year's permit, taken all the same? (Its printed day is over and it has not ended for us.) */
export function lastYearsPermitTaken(endsOn: string | null | undefined, when: { sentOn: string; today: string }): boolean {
  return Boolean(endsOn) && endsOn! < when.today && permitEndedOn(endsOn, when) === null;
}

/** January, Manila time: the month last year's permit may still be sent. */
export function lastYearsPermitMonth(today: string): boolean {
  return today.slice(5, 7) === '01';
}

export const LAST_YEARS_PERMIT = {
  /** Before one is sent, and on a branch's row (a branch carries no badge of its own). */
  until: 'We accept last year’s permit until January 31.',
  /** The shop, once it is in. */
  shop: 'We accept last year’s permit until January 31. Send your new one by March 30 to keep your Verified badge.',
  /** The team, beside the paper. */
  team: 'Last year’s permit, accepted until January 31.',
} as const;

/**
 * The renewal day for a shop verified at `verifiedAt`: 30 March of the NEXT year (by the Manila calendar). A shop
 * approved on last year's permit has not shown this year's: it owes that one by 30 March of THIS year, so the day is
 * never later than the 30 March after its permit's printed last day. No permit day known → the verification alone.
 */
export function nextYearsPapersDue(verifiedAt: Date, permitEndsOn?: string | null): string {
  const next = new Date(verifiedAt.getTime() + MANILA_MS).getUTCFullYear() + 1;
  const permitYear = /^(\d{4})-\d{2}-\d{2}$/.exec(permitEndsOn ?? '')?.[1];
  return papersDueIn(permitYear === undefined ? next : Math.min(next, Number(permitYear) + 1));
}
