import type { EventTypeProfile } from '@/lib/event-type-profile';

/**
 * lib/supplier-inquiry-opening.ts — the first message a host sends a supplier,
 * in the register of THEIR occasion. A pure decision.
 *
 * ── WHAT WAS WRONG ─────────────────────────────────────────────────────────
 * Two files hard-coded one sentence — `unlock-category.ts` and
 * `app/v/[slug]/inquiry-actions.ts`, byte-identical:
 *
 *   "Hi! We're planning our wedding and would love to hear about your
 *    availability and packages for our date."
 *
 * Every celebration type sent it. A birthday, a corporate event, a trip — and
 * a WAKE. A family arranging a funeral introduced themselves to a florist by
 * saying they were planning a wedding and would love to hear about packages.
 *
 * ── THE ANSWER COMES FROM THE PROFILE, NOT FROM A LIST OF TYPE NAMES ───────
 * `ProfileTerminology` already carries `eventWord` ('wedding' · 'wake' ·
 * 'celebration'), `organizerNoun` and `register`. A new event type inherits the
 * right sentence from its row instead of re-opening this file — the same shape
 * `lib/guest-side-question.ts` used for the same family of defect (#5560).
 *
 * 🔑 THE SOLEMN ARM IS DRAFTED, NOT DERIVED. Swapping one noun into the
 * celebratory sentence would still say "would love to hear" to a grieving
 * family. `register: 'solemn'` is documented in the profile as "a TONE build
 * across the whole guest tree, not a row in a table", and each site renders a
 * deliberately-written quiet arm. This is that arm, not a find-and-replace.
 */

/**
 * The opening message body for a first supplier inquiry.
 *
 * ⚠ NO TRAILING CONTEXT. Both callers append their own package/service details
 * after this; the returned string is the greeting and the ask, nothing else.
 */
export function supplierInquiryBody(
  profile: EventTypeProfile,
  /**
   * 📅 Whether the event HAS a date (Build 5 F3, Lane W walk 2 item 3: an event with no date still said "for our
   * date"). `false` says "no date yet" instead; omitted keeps the dated wording (a caller that does not know).
   */
  opts: {
    dated?: boolean;
    /**
     * 📅 The couple's candidate day(s) when no date is set — `eventDaysConsidered` ("May 22, 2027" · "Jul 2027"). Said instead of
     * "no date yet" (walk 13 Nov 2026: a birthday with one candidate told the supplier it had no date).
     */
    candidateDays?: string | null;
    /** 🕰 The event is over (`eventIsOver`): it says so, and never that it is still being planned. */
    over?: boolean;
  } = {},
): string {
  const { eventWord, register, celebrantShape } = profile.terminology;
  // 🎂 "We're planning our birthday" was one person's own birthday (walk 31 Dec 2026). Only two people at the centre say
  // "our"; anybody else is the one person who writes, planning "a birthday" — true with one host or five.
  const two = celebrantShape === 'couple';
  const planning = two ? `We're planning our ${eventWord}` : `I'm planning ${/^[aeiou]/i.test(eventWord) ? 'an' : 'a'} ${eventWord}`;
  if (opts.over) {
    return register === 'solemn'
      ? `Hello. Our ${eventWord} has already taken place. We would like to ask about your availability and rates. Thank you.`
      : `Hi! ${two ? 'Our' : 'The'} ${eventWord} has already taken place, and ${two ? "we'd" : "I'd"} like to ask about your availability. ` +
          "Could you share your rates and what's included?";
  }
  const candidates = opts.candidateDays?.trim() || null;
  const undated = opts.dated === false && !candidates;
  if (opts.dated === false && candidates) {
    return register === 'solemn'
      ? `Hello. We are arranging a ${eventWord} and would like to ask about your availability and rates. ` +
          `We are considering ${candidates}. Thank you.`
      : `Hi! ${planning} — ${two ? "we're" : "I'm"} considering ${candidates} — and would love to hear about ` +
          "your availability and packages. Could you share your rates and what's included?";
  }

  if (register === 'solemn') {
    /*
      A wake. No exclamation mark, no "would love to", no "packages" — the word
      the celebratory arm uses for a product menu reads as shopping for a
      funeral. Asks the two things that are actually needed and stops.
    */
    return undated
      ? `Hello. We are arranging a ${eventWord} and would like to ask about your ` +
          'availability and rates. We have no date yet. Thank you.'
      : `Hello. We are arranging a ${eventWord} and would like to ask about your ` +
          'availability and rates for the date. Thank you.';
  }

  return undated
    ? `Hi! ${planning} — no date yet — and would love to hear about ` +
        "your packages. Could you share your rates and what's included?"
    : `Hi! ${planning} and would love to hear about your ` +
        `availability and packages for ${two ? 'our' : 'the'} date. Could you share your rates and ` +
        "what's included?";
}

/**
 * 📋 "Services: Mobile bar · Photo booth" — EVERY service the couple picked, named in the first message (Build 5 F3,
 * Lane W walk 2 item 1: the first message named none of them, only the note). Appended after the opening; '' when
 * there is nothing to name, so the concatenation is unconditional. Names in pick order, each once.
 */
export function inquiryServicesLine(names: readonly string[]): string {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const raw of names) {
    const n = (raw ?? '').replace(/\s+/g, ' ').trim();
    if (!n || seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    list.push(n);
  }
  return list.length > 0 ? `\n\n${list.length === 1 ? 'Service' : 'Services'}: ${list.join(' · ')}` : '';
}
