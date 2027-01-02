/**
 * lib/basic-setup-gate.ts — 🧰 BASIC SETUP FIRST (owner, verbatim, 2026-10-29: *"I want her to create her address and
 * basic shop information. Meaning we want them to complete the basic setup of their shop. Which is a must before they
 * can do anything."*). Pure — no I/O, no clock.
 *
 * ONE PLACE DECIDES. The supplier layout asks `basicSetupHoldOf` once (from the shop row it already read — no new
 * request) and hands the answer to `BasicSetupHold`, which asks `pageIsHeld` for the address on screen. No page carries
 * its own copy of the rule.
 *
 * WHAT "BASIC SETUP" IS: the shipped `businessProfileChecklist` — shop name · owner · address · contact number ·
 * email · EST · services covered (· a venue's room size). Not a second list.
 *
 * 🖼 THE LOGO GATES GOING LIVE, NOT THE SHOP PAGES (owner, verbatim, 2026-11-06: *"Yes, logo gates live"*). The logo
 * is on the same checklist but is NOT counted here (`NOT_A_HOLD`): a brand-new shop with no logo must still reach Shop
 * and make its first service card. Today keeps its "Add your logo" step. ⚠ Since 2026-11-14 (owner, DECISION_LOG
 * "VERIFICATION IS THREE PAPERS AND ONE SUBMIT"; profile gate: "Yes, remove it") the logo no longer gates going
 * live: `verificationSubmitMissing` asks for the three papers only, never the checklist.
 *
 * WHO IS HELD: the OWNER or ADMIN (`canManageVendor`) of a shop NOT YET VERIFIED — the people who can fill it in,
 * while Today still draws the six setup steps "Back to setup" returns to. A helper (agent ·
 * viewer) cannot write those fields, so holding one would be a dead end; a coordinator-only account has no shop at all
 * and never reaches this tree. A shop row that was not fully read (`legacy_read`, or no row) holds NOBODY — a read
 * that did not happen never locks anyone out.
 *
 * NEVER A DEAD END — what stays open while held:
 *   · Today (`/vendor-dashboard`, exact) — the six setup steps are there, in place;
 *   · Your details (`/profile`) and documents (`/verify`) — where the basic setup is done;
 *   · a client's own event (`/clients/<event>` and its day page `/on-the-day/live/<event>`, owner 2 Jan 2027), never the list of clients;
 *   · Events you run (`/events`) — a coordinator or co-host must still run the event before her shop is complete
 *     (the event itself, `/dashboard/<id>`, is outside this tree and never held);
 *   · chat — Messages (`/messages/…`) and Customers' People list (its default segment; Money and Dates are held);
 *   · the account — Settings, Notifications, Help, Helpers (`/team`), Plan (`/subscription`), switching shop
 *     (`/switch-shop`), and sign-out (the avatar sheet in the top bar, which this never wraps);
 *   · and the page where a missing step is DONE: "Services covered" is set on the shop's Coverage
 *     (`/shop`, `/services` redirects there) — so while services are missing those two are open too.
 *
 * 🔓 THE SHOP TAB ALWAYS OPENS (owner, 1 Dec 2026, specs DECISION_LOG 080ed37c: *"Yes, move it"* · *"Yes, merge it"*):
 * the five-tab Shop is the shop's public page EDITED IN PLACE, so a new shop must reach it to fill its basics there.
 * `/vendor-dashboard/shop` (the face itself, exact — `OPEN_EXACT_WHILE_SETTING_UP`) is never held. Its tool pages
 * (`/shop/promote`, `/shop/store`, `/shop/badges`) keep the hold as before: nothing else in the gate changed.
 * GOING PUBLIC still waits: an unapproved shop rests `hidden` (`PUBLIC_SURFACE_VISIBILITIES` is `verified` only), so
 * neither its page nor its cards reach a couple while it is held — the Shop face says so in one line.
 */
import type { BusinessProfileItem } from './vendor-profile';

export const BASIC_SETUP_HOME = '/vendor-dashboard';

/** Open while held — exact Today, and every page under each of these. */
export const OPEN_WHILE_SETTING_UP: readonly string[] = [
  '/vendor-dashboard/profile',
  '/vendor-dashboard/verify',
  '/vendor-dashboard/events',
  '/vendor-dashboard/messages',
  '/vendor-dashboard/customers',
  '/vendor-dashboard/notifications',
  '/vendor-dashboard/settings',
  '/vendor-dashboard/help',
  '/vendor-dashboard/team',
  '/vendor-dashboard/subscription',
  '/vendor-dashboard/switch-shop',
];

/** Open while held — these exact addresses only (not the pages under them). The Shop face, 080ed37c. */
export const OPEN_EXACT_WHILE_SETTING_UP: readonly string[] = ['/vendor-dashboard/shop'];

/**
 * 🚪 DOES A CLIENT'S EVENT WAIT FOR THE BASICS? No (owner, 2 Jan 2027): a supplier the hosts invited opens that event
 * before the basic setup is done. Everything else of the shop waits as before. THIS IS THE ONE CONDITION: the hold, the
 * "let you in" notice and Today's line all ask `clientEventWaits`, so the words follow it by themselves.
 */
export const CLIENT_EVENT_WAITS_FOR_SETUP: boolean = false;

/** Checklist keys that never hold a page — they gate going live only (the logo, owner 2026-11-06). */
export const NOT_A_HOLD: ReadonlySet<string> = new Set(['logo']);

/**
 * 🧰 A step that never holds THESE pages (owner-approved 2026-11-14, cut 4 of the supplier's eleven jobs — DECISION_LOG
 * "THE SEVEN SUPPLIER CUTS ARE APPROVED"): "In business since" no longer locks inspiration. It is still asked on setup,
 * where the years badge uses it — it simply never stands between a supplier and adding photos of their work.
 */
export const NOT_A_HOLD_ON: Readonly<Record<string, readonly string[]>> = {
  in_business_since_year: ['/vendor-dashboard/collections', '/vendor-dashboard/moodboard-library'],
};

/** Customers' segments that are the shop's business, not its chat — held. */
const HELD_CUSTOMER_SEGMENTS: ReadonlySet<string> = new Set(['money', 'dates']);

/** The page where a missing checklist step is done — open while that step is missing. */
const STEP_HOMES: Readonly<Record<string, readonly string[]>> = {
  services: ['/vendor-dashboard/shop', '/vendor-dashboard/services'],
};

export type BasicSetupHold = {
  /** The checklist keys still missing (for the step homes, and the one line). */
  missing: string[];
  /** The labels still missing — "Company address · Contact number". */
  missingLabels: string[];
};

/**
 * THE ONE READING OF THE HOLD, for the layout, Today and the notice a let-in supplier gets. "Approved" here is the
 * shop's own row as it stands: a shop past its renewal day was approved once and is never held out of its clients'
 * events again, so this is no badge and does not ask the badge's question.
 */
export function shopSetupHold(input: {
  measured: boolean;
  canManage: boolean;
  verificationState: string | null | undefined;
  publicVisibility: string | null | undefined;
  checklist: { items: ReadonlyArray<BusinessProfileItem>; complete: boolean } | null;
}): BasicSetupHold | null {
  const row = { verification_state: input.verificationState, public_visibility: input.publicVisibility };
  return basicSetupHoldOf({
    measured: input.measured,
    canManage: input.canManage,
    verified: row.verification_state === 'verified' || row.public_visibility === 'verified',
    checklist: input.checklist,
  });
}

/**
 * Is this shop held on its basic setup? Null = not held (complete, a helper, or not measured). `checklist` is the
 * shipped `businessProfileChecklist(profile)` — the layout computes it from the row it already read; this file stays
 * free of server imports so the client hold can ask `pageIsHeld`.
 */
export function basicSetupHoldOf(input: {
  /** The shop row was read in full (not absent, not the legacy fallback). */
  measured: boolean;
  /** Owner or admin (`canManageVendor`). */
  canManage: boolean;
  /**
   * The shop is VERIFIED — already approved, and Today no longer draws the six setup steps for it, so "Back to setup"
   * would land nowhere. A verified shop that later misses a field is never held (Your details still asks for it).
   */
  verified: boolean;
  checklist: { items: ReadonlyArray<BusinessProfileItem>; complete: boolean } | null;
}): BasicSetupHold | null {
  if (!input.measured || !input.canManage || input.verified || !input.checklist || input.checklist.complete) return null;
  const left = input.checklist.items.filter((i) => !i.ok && !NOT_A_HOLD.has(i.key));
  if (left.length === 0) return null;
  return { missing: left.map((i) => i.key), missingLabels: left.map((i) => i.label) };
}

/**
 * A client's event page (`/vendor-dashboard/clients/<event>` and everything under it) and that event's page for the day
 * (`/on-the-day/live/<event>`), never the lists themselves. Only the setup hold asks this: who is on the event, the days
 * it opens, the plan and the team's roles are asked by the pages.
 */
export function isClientEventPage(pathname: string): boolean {
  return /^\/vendor-dashboard\/(?:clients|on-the-day\/live)\/[^/]+/.test(pathname);
}

/** Does this shop's hold keep a client's event shut? The one question the page, the notice and Today ask. */
export function clientEventWaits(hold: BasicSetupHold | null, waits: boolean = CLIENT_EVENT_WAITS_FOR_SETUP): boolean {
  return waits && hold !== null;
}

/** Each box inside a sentence — "Add your company address and the year you started". */
const IN_A_SENTENCE: Readonly<Record<string, string>> = {
  business_name: 'your shop name',
  business_owner_name: 'your own name',
  maps_pin: 'your company address',
  contact_phone: 'your contact number',
  contact_email: 'your company email',
  services: 'what you offer',
  in_business_since_year: 'the year you started',
  venue_size: 'your room size',
};

/** "your company address and the year you started" — what is left, inside a sentence. */
export function setupLeftInWords(hold: BasicSetupHold): string {
  const words = hold.missing.map((key, n) => IN_A_SENTENCE[key] ?? (hold.missingLabels[n] ?? key).toLowerCase());
  if (words.length <= 1) return words[0] ?? 'the details that are left';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The title over the boxes, on a client's event that waits. */
export function clientEventHoldTitle(hold: BasicSetupHold): string {
  return hold.missing.length === 1 ? 'One detail first, then the event opens' : `${hold.missing.length} details first, then the event opens`;
}

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/**
 * Is THIS address held? `seg` is Customers' `?seg=` (absent = its default, People).
 */
export function pageIsHeld(pathname: string, hold: BasicSetupHold | null, seg?: string | null): boolean {
  if (!hold) return false;
  const path = pathname.replace(/\/+$/, '') || '/';
  if (!under(path, BASIC_SETUP_HOME)) return false; // outside the supplier tree (the event itself) — never held
  if (path === BASIC_SETUP_HOME) return false;
  if (OPEN_EXACT_WHILE_SETTING_UP.includes(path)) return false;
  if (isClientEventPage(path) && !clientEventWaits(hold)) return false;
  for (const key of hold.missing) {
    if ((STEP_HOMES[key] ?? []).some((b) => under(path, b))) return false;
  }
  /* 🧰 Only steps that hold THIS page count: with nothing else missing, the page is open (cut 4). */
  if (hold.missing.every((key) => (NOT_A_HOLD_ON[key] ?? []).some((b) => under(path, b)))) return false;
  if (under(path, '/vendor-dashboard/customers')) return HELD_CUSTOMER_SEGMENTS.has(seg ?? '');
  return !OPEN_WHILE_SETTING_UP.some((b) => under(path, b));
}

/** The one short line under the title — what is left, by its own words. */
export function basicSetupLine(hold: BasicSetupHold): string {
  const n = hold.missingLabels.length;
  if (n === 0) return 'A few details are left.';
  if (n <= 2) return `Left: ${hold.missingLabels.join(' · ')}.`;
  return `${n} details are left — ${hold.missingLabels.slice(0, 2).join(' · ')} and more.`;
}
