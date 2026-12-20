/**
 * manila-clock.ts — an INSTANT, said on Manila's clock, for the hosts' screens.
 *
 * Ship's decision, 20 Dec 2026 (couple walk, round 2), made under the owner's Dec 20 word "you do not ask decisions
 * from me": hosts see Manila time everywhere — Setnayan is a Philippine event platform. A formatter with no `timeZone` says the server's UTC hour when the page is drawn there, and the
 * browser's own zone when it is drawn on a phone abroad; the same moment then reads three ways.
 *
 * These are for INSTANTS (a `timestamptz`, `Date.now()`). A bare calendar day (`2026-12-18`, a DATE column) has no
 * zone: build it from its parts and format it as it is — do not pass it through here.
 *
 * Pure and client-safe. A value that is not a date reads as ''.
 */
export const MANILA_TZ = 'Asia/Manila';

type At = string | number | Date;

function instant(at: At | null | undefined): Date | null {
  if (at === null || at === undefined || at === '') return null;
  const d = at instanceof Date ? at : new Date(at);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "4:15 PM" */
export function manilaTime(at: At | null | undefined): string {
  const d = instant(at);
  return d ? d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: MANILA_TZ }) : '';
}

/** "Dec 19, 2026" — the Manila day an instant fell on. */
export function manilaDay(at: At | null | undefined): string {
  const d = instant(at);
  return d ? d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: MANILA_TZ }) : '';
}

/** "Dec 19, 4:15 PM" */
export function manilaStamp(at: At | null | undefined): string {
  const d = instant(at);
  return d
    ? d.toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: MANILA_TZ })
    : '';
}

/** `YYYY-MM-DD` — the Manila calendar day of an instant (now, by default). */
export function manilaDayKey(at: At = new Date()): string {
  const d = instant(at);
  return d ? d.toLocaleDateString('en-CA', { timeZone: MANILA_TZ }) : '';
}
