/**
 * GUARD — a couple, or anyone reading a public page, is never handed a way to
 * reach a shop OUTSIDE the app.
 *
 * Owner, verbatim, 2026-09-10:
 *
 *   "our goal is to let them integrate their event with the vendor they find.
 *    not to let them communicate outside the app"
 *
 * It is a product principle and the business model at once: the booking fee is
 * charged on SOURCED clients — couples who found the shop here. A couple who
 * finds a shop on Setnayan and then emails or phones it books off-platform: no
 * booking fee, no in-app record, no lock, no price freeze, no protection for
 * either side. Measured on `origin/main` the day the principle was set, TWO
 * surfaces printed an exit and three more carried one unprinted:
 *
 *   • the PUBLIC shop page (`/v/[slug]`, also served at the bare `/{slug}`)
 *     printed every bookable shop's email as `mailto:` and its phone as `tel:`,
 *     readable signed out — one scroll above an Inquire section promising the
 *     conversation happens in the Setnayan inbox;
 *   • the supplier card INSIDE the couple's own dashboard offered the same two;
 *   • the workspace's summary printed the booking row's contact, which a package
 *     lock fills with the SHOP's own email and phone;
 *   • the budget card pre-filled that copied address into the Messages page's
 *     "start a thread" box, in plain sight;
 *   • the couple's Vendors page carried every supplier's email and phone in a
 *     client prop — never printed, but in the page payload.
 *
 * ── HOW THE FILE SET IS CHOSEN — DERIVED, NEVER HAND-LISTED ─────────────────
 * A hand-listed guard is a list of the places somebody thought of, and the next
 * exit is always in a place nobody thought of (the fork is usually the
 * signed-out arm nobody loads). So the scanned set is:
 *
 *   every file TRANSITIVELY IMPORTED, at runtime, from every Next.js entry
 *   point (page / layout / template / not-found / error / default / loading)
 *   under `app/` — MINUS the entry points of the trees that are not a couple's
 *   or the public's (STAFF_OR_SHOP_OWN_TREES below, each with its reason).
 *
 * A component shared into a couple page from anywhere — `components/`, `lib/`,
 * even `app/vendor-dashboard/` — is scanned because it is RENDERED there. Only
 * the excluded trees' own ENTRY POINTS are skipped, never their files.
 *
 * ── WHAT FAILS ──────────────────────────────────────────────────────────────
 *   Rule 1 · A DYNAMIC contact scheme — `mailto:${…}`, `tel:${…}`, `sms:${…}`,
 *            `viber://…${…}`, `whatsapp://…`, `https://wa.me/${…}`,
 *            `https://m.me/${…}` — or one built by concatenation
 *            (`'mailto:' + x`). A STATIC `mailto:` to Setnayan's own address is
 *            not a shop's door and is allowed. Zero tolerance: no bill.
 *   Rule 2 · A contact FIELD printed as a JSX expression — `{x.contact_email}`,
 *            `{ev.contact_phone ?? ev.contact_email}`, `value={c.contact_email}`
 *            — outside an exact-match bill (CONTACT_TEXT_BILL), where each line
 *            is a decision with its reason. The bill is exact in BOTH
 *            directions: a new file fails, and a file that stops printing one
 *            fails until its line is deleted, so the bill can only shrink on
 *            purpose.
 *   Rule 3 · A `.from('vendor_profiles')` chain whose select names
 *            `contact_email` / `contact_phone` (a select held in a module
 *            constant is resolved) — outside SHOP_CONTACT_READ_BILL, exact in
 *            both directions. A value a page never FETCHES cannot leak by any
 *            route; the public shop page used to fetch both for every visitor.
 *   Rule 4 · BEHAVIOURAL: the couple's Vendors-page model — a CLIENT prop, so
 *            every field is in the page payload even if nothing prints it —
 *            carries no supplier email or phone.
 *   Rule 5 · A shop's own WEBSITE rendered as an `href` — `href={vendor.website}`
 *            or the like. Owner ruling 2026-09-11 (DECISION_LOG "SEVEN
 *            SUPPLIER-SIDE QUESTIONS" Q3): "Never show links" — no tappable
 *            website link on the shop page, before or after booking. Zero
 *            tolerance: no bill (the fix was to stop rendering it, not to
 *            reason about exceptions). The shop's saved `website` value is
 *            untouched in the database — this only bans the render.
 *   Rule 6 · A social / video LINK-OUT rendered as an `href` — the
 *            `originalUrl` a `kind: 'link'` platform gets from
 *            `lib/video-embed.ts` (Instagram / Facebook / TikTok / other —
 *            these don't give an embeddable inline player) or an Instagram
 *            synced-post `permalink`. Same Q3 ruling. An EMBEDDED video
 *            (`kind: 'iframe'`, YouTube/Vimeo, mounted as an `<iframe>`) is
 *            not a link and stays — Q3 says "never show links", the owner
 *            never asked to drop the videos themselves. Zero tolerance: no
 *            bill.
 *
 * ── WHAT IT DOES NOT COVER, said rather than buried ─────────────────────────
 *   • Serialization in general. Rule 4 pins the one client payload measured to
 *     carry the fields; another server→client prop built from a raw booking
 *     row would not be seen. `.from(<variable>)` is not resolved by Rule 3.
 *   • Contact details INSIDE a chat message or a quote's free text — that is
 *     `lib/chat-contact-filter.ts`'s job, not this guard's.
 *   • The DATABASE. `vendor_profiles.contact_email` is SELECT-granted to `anon`
 *     and `contact_phone` to `authenticated`, under a public-read row policy
 *     for every verified shop — measured in prod 2026-09-10. So the values are
 *     one PostgREST request away with the public key whatever this guard says.
 *     Closing that is a column revoke (a migration) plus moving the app's own
 *     user-session readers of the column; it is its own change. The same is
 *     true of `vendor_profiles.website` — Rules 5/6 close the RENDER, not the
 *     column grant.
 *   • Contact details a shop types into its own free text (a message, a
 *     quote) — still `lib/chat-contact-filter.ts`'s job, not Rules 5/6's.
 *   • `app/api/**` JSON (not a rendered surface; the public vendor API masks
 *     both fields and is flag-dark behind PUBLIC_API_ENABLED).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { stripComments } from './strip-comments';
import { buildPlanBudgetModel } from './vendors-plan-budget';

const WEB = path.join(import.meta.dirname, '..');

/**
 * Trees whose ENTRY POINTS are not a couple's or the public's. Each line is a
 * reason, not a convenience — adding one removes a whole tree from the guard.
 */
const STAFF_OR_SHOP_OWN_TREES: ReadonlyArray<{ prefix: string; why: string }> = [
  { prefix: 'app/admin/', why: 'Setnayan staff console — staff reach a shop by email on purpose.' },
  { prefix: 'app/vendor-dashboard/', why: "The shop's OWN dashboard — its own contact details belong here." },
  { prefix: 'app/open-shop/', why: 'A shop setting itself up, typing its own contact details.' },
  { prefix: 'app/api/', why: 'Machine endpoints, not rendered pages (see header).' },
  {
    prefix: 'app/dev/supplier-lab/',
    why:
      "The supplier dashboard's dev lab — it draws the shop's OWN dashboard screens (Your details, Your " +
      'collections) from fixtures and refuses to render in production (`notFound()`, pinned by ' +
      'app/dev/supplier-lab/the-lab-never-ships.test.ts). Never a couple\'s or the public\'s page.',
  },
  {
    prefix: 'app/dev/open-shop-lab/',
    why:
      "The \"Open your shop\" dev lab — it draws the shop's OWN setup wizard (a shop typing its own contact " +
      'details, like `app/open-shop/` above) from fixtures and refuses to render in production (`notFound()`, pinned ' +
      'by app/dev/open-shop-lab/the-lab-never-ships.test.ts). Never a couple\'s or the public\'s page.',
  },
  {
    prefix: 'app/dev/branch-requests-lab/',
    why:
      "The branch requests' dev lab (owner 8 Dec 2026, papers first) — it draws the shop's OWN Where you work card and " +
      "the admin's OWN Branch requests (from /admin/verify, whose actions reach a shop's papers) from fixtures, and " +
      'refuses to render in production (`notFound()`, pinned by app/dev/branch-requests-lab/the-lab-never-ships.test.ts). ' +
      'Never a couple\'s or the public\'s page.',
  },
  {
    prefix: 'app/dev/spotlight-lab/',
    why:
      "The spotlight tours' dev lab — it draws the supplier's OWN Today and Customers through " +
      '`/dev/supplier-lab` (above) and refuses to render in production (`notFound()`, pinned by ' +
      'app/dev/spotlight-lab/the-lab-never-ships.test.ts). Never a couple\'s or the public\'s page.',
  },
  {
    prefix: 'app/dev/find-lock-lab/',
    why:
      "The find-lock dev lab (DECISION_LOG 2026-11-07) — it mounts the admin desk's OWN find line, whose form " +
      "posts to app/admin/verify/actions.ts (staff, above), and refuses to render in production (`notFound()`, " +
      "pinned by app/dev/find-lock-lab/the-lab-never-ships.test.ts). Never a couple's or the public's page.",
  },
  {
    prefix: 'app/dev/admin-supplier-lab/',
    why:
      "The admin supplier slice's dev lab — it draws the STAFF console's Work / Hub tools / Messages from fixtures " +
      'and refuses to render in production (`notFound()`, pinned by app/dev/admin-supplier-lab/the-lab-never-ships.test.ts). ' +
      "It imports the admin console's own actions, so it reaches what staff reach. Never a couple's or the public's page.",
  },
  {
    prefix: 'app/dev/admin-shell-lab/',
    why:
      "The admin five-tab shell's dev lab — it draws the STAFF console's shell and, since slice 1b (13 Nov 2026), Work › All's " +
      "real work list (whose drawers post to the admin console's own actions) from fixtures, and refuses to render in " +
      "production (`notFound()`, pinned by app/dev/admin-shell-lab/the-lab-never-ships.test.ts). Never a couple's or the public's page.",
  },
  {
    prefix: 'app/dev/papers-renewal-lab/',
    why:
      "The papers-renewal dev lab — it draws the shop's OWN Today and verification screens and the STAFF console's " +
      "Renewals list and Renewal fold (which reach the admin's verification checks) from fixtures, and refuses to render " +
      "in production (`notFound()`, pinned by app/dev/papers-renewal-lab/the-lab-never-ships.test.ts). Never a couple's or the public's page.",
  },
  {
    prefix: 'app/vendor/claim/',
    why: 'A shop CLAIMING its own profile — the form is pre-filled with its own email and phone.',
  },
];

/**
 * CONTACT_TEXT_BILL — files allowed to print a contact field as a JSX
 * expression, with the EXACT count. Each is the COUPLE'S OWN typed record or a
 * destination that brings someone INTO the app, never a shop's door out.
 */
const CONTACT_TEXT_BILL: ReadonlyMap<string, { count: number; why: string; gate: RegExp }> =
  new Map([
  [
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/promote-coordinator-card.tsx',
    {
      count: 2,
      why:
        "A BOOKED, OFF-PLATFORM coordinator's own address, shown as the " +
        'destination of the in-app delegate invite that brings them INTO the ' +
        'event — there is no other channel for them yet. A marketplace-linked ' +
        "(Setnayan) coordinator's row never reaches this print: N2 " +
        '(2026-09-11) found that contact_email on THAT row is the shop\'s own ' +
        'account email, copied in by a package lock, not a business contact ' +
        'they chose to share — so it is routed to their existing chat thread ' +
        'instead (the on-platform branch, which prints no contact field). Moved ' +
        'here from the Hosts page in the Hosts fold (2026-09-30), whole.',
      // The reason claims BOTH the booked-only query filter AND the
      // off-platform split feed the print — so the bill proves both. Without
      // the isOffPlatformSupplier split, a marketplace-linked coordinator's
      // own account email would print here again (the original N2 defect).
      // "Booked" is handed over by the page, as its own head says it: the one leaf (`lib/booked-status.ts`, C2 29 Nov) or a
      // payment logged to a supplier added by hand (`lib/booked-by-payment.ts`; walk, 1 Jan 2027).
      gate: /const offPlatform = isOffPlatformSupplier\(vendor\);[\s\S]*const canPromote =\s*!promotePartlyRefused && vendor\.booked &&\s*plannerMayBeInvited\(\{ booked: vendor\.booked,[\s\S]*\{canPromote && offPlatform \? \(/,
    },
  ],
  [
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx',
    {
      count: 1,
      why:
        'The contact the COUPLE typed for an OFF-platform supplier (no Setnayan ' +
        'profile, so no in-app channel exists). Gated off for a marketplace-linked row.',
      // The reason claims the gate — so the bill proves it. A lock copies the SHOP's
      // email and phone into this row; without the gate the cell prints them.
      gate: /\{isOffPlatformSupplier\(ev\) && \(ev\.contact_email \|\| ev\.contact_phone\) \?/,
    },
  ],
  [
    'app/vendor/claim/[token]/_components/claim-parts.tsx',
    {
      count: 1,
      why:
        "The phone the COUPLE typed for this supplier, shown back to THAT supplier on their own claim door " +
        "(the couple's own link) so they can see it is them — the same field page.tsx always showed here, moved " +
        'with the door into its own component (2026-10-12). It is the shop\'s own number, not a door out.',
      gate: /\{contactPhone \? \(\s*<SnapshotField\s+label="Phone"/,
    },
  ],
]);

/**
 * SHOP_CONTACT_READ_BILL — Rule 3. Files reachable from a couple/public entry
 * point that READ `vendor_profiles` AND carry a column list naming
 * `contact_email` / `contact_phone`, with the exact number of such lists.
 *
 * 🔑 WHY THIS RULE EXISTS: Rules 1 and 2 look at what is PRINTED. Two of the
 * exits this change closed were never printed at all — the public page fetched
 * the shop's address for every visitor, and the couple's Vendors page carried
 * every supplier's email and phone inside a client prop (the page payload). A
 * value that is never fetched cannot leak by any route, so the read itself is
 * what needs a reason. Each line below is server-side and says why.
 */
/**
 * GUEST_CONTACT_BILL — Rule 1. The ONLY files allowed to compute a contact
 * scheme, with the exact number of them.
 *
 * 🔑 RULE 1 HAD NO BILL UNTIL 2026-09-14, AND THAT WAS DELIBERATE — zero
 * tolerance so nobody could argue a case into an exemption. It has one now
 * because the OWNER scoped the rule, not because a case was argued.
 *
 * Owner, 2026-09-14, asked directly whether tap-to-call on a GUEST should be
 * allowed given this rule: **"only for the couple and if coordinator is given
 * access."**
 *
 * The distinction the original rule could not express: it exists to stop a
 * couple reaching a SHOP outside the app, because the booking fee is charged on
 * sourced clients. A wedding GUEST is not a shop. There is no fee on a
 * bridesmaid, no in-app booking to protect, and the couple typed that number in
 * themselves. The harm model never reached this cell — but the rule was written
 * with no exemption mechanism on purpose, so the first one had to be the
 * owner's call.
 *
 * ⚠ THE SCOPE IS ACCESS, NOT SUBJECT. A guest contact is billable ONLY on a
 * surface already gated to the couple or to a coordinator holding
 * `guest_list` access (`resolveAreaLevel(perms, 'guest_list') !== null` —
 * lib/delegate-areas.ts). A guest-facing or public surface printing the same
 * field is still Rule 1 and still fails: the bill is by FILE, and no public
 * entry point may appear in it.
 *
 * Exact in both directions, like the other bills: a new file fails, and a file
 * that stops computing one fails until its line is deleted.
 */
// ⤷ 2026-09-30: the approved Fable rows dropped the roster's call + email icons
// ("no email to guests"); the same day the owner's full-width list brought
// Contact back as a column a header can PICK — the mobile only, one tel:.
// ⤷ 2026-10-09: this bill held ONE entry, the old roster's Contact column
// (`guest-list-multiselect.tsx`, one tel: for a guest of the event). That file
// was deleted with the retired GuestListMultiselect, and the live list
// (`guests-screen.tsx`) computes no tel: at all — so the bill is now EMPTY and
// "a new file fails" holds for every file.
// ⤷ 2026-10-26 (owner, verbatim: "Viber/Whatsapp invite buttons. we need to allow the invite to work seamlessly
// with messaging apps"): ONE entry — the guest-invite app links. They carry NO recipient at all (no phone, no
// handle): the host picks the chat inside their own app. Reached only from the couple's guest card, the one-by-one
// send run and the accepted-request card — all gated to the couple / a coordinator with guest_list access.
const GUEST_CONTACT_BILL: ReadonlyMap<string, { count: number; why: string }> = new Map([
  [
    'lib/invite-app-links.ts',
    {
      count: 2,
      why:
        'The couple sends a GUEST their own invitation from their own WhatsApp (wa.me/?text=) or Viber ' +
        '(viber://forward?text=). Neither link names a recipient — the host picks the chat in their app — and the ' +
        'text is the shipped invite message the share sheet already hands over. No shop, no contact field.',
    },
  ],
  // ⤷ 2026-11-04 (owner, verbatim: "Guest card 1. Yes."): Call (tel:) and Viber call (viber://chat?number=) next to
  // a guest's saved mobile — on the couple's guest card only. The test below holds that ONLY that card imports it.
  [
    'lib/guest-call-links.ts',
    {
      count: 2,
      why:
        'Call and Viber-call a GUEST from the couple\'s own guest card (owner 2026-11-04 "Guest card 1. Yes."): the ' +
        'mobile the couple typed in themselves. Imported only by guest-call-buttons.tsx, mounted only by the guest ' +
        'card (couple + coordinators with guest_list access) — never a guest-facing or public surface, never a shop.',
    },
  ],
]);

/**
 * BOOKED_HANDOFF_BILL — Rule 1's SECOND, NARROWER exemption: a shop ↔ couple Call / Viber call, ONLY once that shop
 * holds a confirmed booking on the event.
 *
 * Owner, 2026-11-04 (DECISION_LOG "SIX OWNER ANSWERS"), verbatim: *"Viber and phone call booked suppliers"* · *"We can
 * call and video call suppliers as well on the chat"*. The 2026-09-10 harm is the booking fee lost on a couple who
 * leaves the app BEFORE booking; after the booking it is earned, and a phone call between the two is the work itself.
 *
 * ⚠ KEYED ON THE BOOKING CHECK, NOT ON A FILE'S GOOD INTENTIONS. Each billed file must refuse without it: every
 * function that computes a scheme there takes `booked` and opens with `if (booked !== true …) return null` (counted
 * here — `gate` must match exactly `count` times), and the tests below EXECUTE the refusal: an unbooked call returns
 * null, an unbooked thread head renders no tel:/viber link. `booked` comes from `shopIsBookedOnEvent`
 * (lib/shop-booking.server.ts) — `event_vendors.status` in `CONFIRMED_VENDOR_STATUSES`, the database's own
 * `current_vendor_booked_event_ids()` set. Exact in both directions, like the other bills.
 */
const BOOKED_HANDOFF_BILL: ReadonlyMap<string, { count: number; why: string; gate: RegExp }> = new Map([
  [
    'lib/booked-handoff.ts',
    {
      count: 2,
      gate: /\bif \(booked !== true\b/g,
      why:
        'A Call (tel:) and a Viber call (viber://chat?number=) between a couple and a shop, made ONLY when the booking ' +
        'check says the shop is booked on the event (owner 2026-11-04 "Viber and phone call booked suppliers"). Both ' +
        'builders return null without it. Its callers are the booked chat head and the picked pages\' ⋯ Call · Viber rows ' +
        '(meetings are Jitsi only and dial nothing).',
    },
  ],
]);

const SHOP_CONTACT_READ_BILL: ReadonlyMap<string, { count: number; why: string }> = new Map([
  [
    'lib/claim-access-wait.server.ts',
    {
      count: 1,
      why:
        'readSetupHoldOfShop asks whether the shop\'s basics are filled in (the same checklist its own layout asks) so ' +
        'the notice to the SUPPLIER can say what is left. Only the names of the empty boxes leave the function, never a value.',
    },
  ],
  [
    'app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx',
    { count: 1, why: 'server: `rowsAtAddress` compares it whole with the address on the couple’s own record; the page keeps the shop’s id, name and page address' },
  ],
  [
    'lib/vendor-invites.ts',
    { count: 2, why: 'server: `rowsAtAddress` compares it whole with the invited address; both answers carry the shop’s id and name, never the email' },
  ],
  [
    'lib/admin-help/supplier.server.ts',
    {
      count: 2,
      why:
        'Staff only. It is in the scanned set because the admin View-as bar (owner 11 Dec 2026, ruling 26), drawn on the ' +
        'event dashboard ONLY for an admin\'s own support seat, posts its End to the admin find-and-help dispatcher ' +
        '(app/admin/find-and-help-actions.ts), which also routes the supplier ops. The reads are the shop\'s email/phone ' +
        'for the admin supplier record\'s Edit details (ruling 15), server-side behind requireAdminAction, never returned ' +
        'to a couple or public page.',
    },
  ],
  [
    'lib/verification-checks-server.ts',
    {
      count: 1,
      why:
        'Staff only, reached by the same edge as lib/admin-help/supplier.server.ts above: that file\'s "Run the checks ' +
        'again" (ruling 18) runs lib/auto-verify.server.ts, whose duplicate check compares the shop\'s contact with other ' +
        'shops server-side. Nothing it reads is returned to a couple or public page.',
    },
  ],
  [
    'app/admin/fraud/apply-wipe-ban.server.ts',
    {
      count: 1,
      why:
        'Staff only. It is in the scanned set because the home page\'s cron-free runner (lib/admin/self-approval-runner.ts, ' +
        'DECISION_LOG 2026-11-13) imports the admin approvals dispatcher, which executes an owner-confirmed fraud wipe-ban; ' +
        'the read is the banned shop\'s appeal address for the ban notice, server-side, never returned to any page.',
    },
  ],
  [
    'app/dashboard/[eventId]/access-requests/actions.ts',
    {
      count: 1,
      why:
        'A server action: on the couple\'s Approve of a supplier who joined from THEIR OWN link, the shop\'s phone is ' +
        'compared with the one the couple typed (DECISION_LOG 2026-11-07) and the new number is kept on the answered ' +
        'ask, which only that couple can read — the one surface SUPPLIER_CORRECTIONS_SURFACE (below) lets through.',
    },
  ],
  [
    'app/dashboard/[eventId]/vendors/packages/actions.ts',
    {
      count: 1,
      why:
        'A server action: a package lock copies the shop\'s email/phone into the booking ' +
        'row so the coordinator broadcast can email that supplier. Never returned to the ' +
        'page; every couple-facing reader of that row is gated to off-platform suppliers.',
    },
  ],
  [
    'lib/vendor-activity.ts',
    {
      count: 1,
      why:
        'The stats recompute reads the whole profile to score its completeness (is an ' +
        'email on file?). It returns scores, never the row, so nothing reaches a page.',
    },
  ],
  [
    'lib/vendor-email-triggers.ts',
    {
      count: 1,
      why:
        'Resolves where to send an email TO the shop (a new inquiry, a status change). ' +
        'Setnayan is the sender and no email here is addressed to a couple.',
    },
  ],
  [
    'app/dashboard/[eventId]/vendors/page.tsx',
    {
      count: 1,
      why:
        'Server-side only: matches a legacy row whose email the COUPLE typed to a shop ' +
        'profile id (a Map key). The address it reads is one the couple already wrote.',
    },
  ],
  [
    'lib/shop-booking.server.ts',
    {
      count: 1,
      why:
        'server-only: reads a shop\'s phone ONLY after shopIsBookedOnEvent says the shop is booked on the event ' +
        '(owner 2026-11-04 "Viber and phone call booked suppliers") — for the booked chat head\'s Call / Video call.',
    },
  ],
]);

const ENTRY_RE =
  /(^|\/)(page|layout|template|default|not-found|error|global-error|loading)(\.lab)?\.(ts|tsx)$/;

function sourceFiles(): string[] {
  const out = execSync(
    "grep -rl --include=*.ts --include=*.tsx '' app lib components || true",
    { cwd: WEB, encoding: 'utf8', shell: '/bin/bash', maxBuffer: 64 * 1024 * 1024 },
  );
  return out.split('\n').filter((f) => f && !f.includes('.test.'));
}

const FILES = sourceFiles();
const ALL = new Set(FILES);

function resolveImport(fromFile: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = spec.slice(2);
  else if (spec.startsWith('.')) {
    const dir = fromFile.split('/').slice(0, -1);
    for (const part of spec.split('/')) {
      if (part === '.' || part === '') continue;
      if (part === '..') dir.pop();
      else dir.push(part);
    }
    base = dir.join('/');
  } else return null; // a node_module — not our graph
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (ALL.has(cand)) return cand;
  }
  return null;
}

/**
 * Every import/re-export edge. Type-only imports are followed too, on purpose:
 * over-inclusion can only make this guard STRICTER, and a file reached only
 * through a type edge that also renders an exit is still worth a red line.
 */
// The clause between the keyword and `from` is only ever identifiers, braces,
// commas, `*`, `$` and whitespace — so it is matched by exactly that class.
// 🪤 A lazy `[\s\S]*?` there scans from EVERY `export function …` to the next
// `from` anywhere in the file: quadratic, and it made this guard take 120s.
const EDGE_RE =
  /(?:import|export)\s+[\w*${},\s]*?\bfrom\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s+['"]([^'"]+)['"]/g;

function reachableFrom(entries: string[]): Set<string> {
  const seen = new Set(entries);
  const queue = [...entries];
  while (queue.length > 0) {
    const file = queue.pop()!;
    const src = stripComments(readFileSync(path.join(WEB, file), 'utf8'));
    for (const m of src.matchAll(EDGE_RE)) {
      const target = resolveImport(file, m[1] ?? m[2] ?? m[3] ?? '');
      if (target && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return seen;
}

const ENTRIES = FILES.filter(
  (f) =>
    f.startsWith('app/') &&
    ENTRY_RE.test(f) &&
    !STAFF_OR_SHOP_OWN_TREES.some((t) => f.startsWith(t.prefix)),
);
const SCANNED = [...reachableFrom(ENTRIES)].sort();

/**
 * Rule 1 — a contact scheme whose target is computed, not a fixed literal.
 *
 * Group 1 captures the FIRST interpolated expression. One shape is exempt: a
 * bare SCREAMING_CASE identifier is a module constant — Setnayan's own address
 * (`mailto:${STD_SUPPORT_EMAIL}` in an email's List-Unsubscribe header). A
 * shop's field always arrives off a row (`x.contact_email`, `contact.phone`),
 * which can never be spelled that way.
 */
const DYNAMIC_SCHEME_RES: ReadonlyArray<RegExp> = [
  /\b(?:mailto|tel|sms|smsto|viber|whatsapp|facetime|skype):[^`'"\s]*?\$\{([^}]*)\}/gi,
  /\bhttps?:\/\/(?:wa\.me|api\.whatsapp\.com|m\.me|t\.me|msng\.link)\/[^`'"\s]*?\$\{([^}]*)\}/gi,
  /['"`](?:mailto|tel|sms|smsto|viber|whatsapp):[^'"`]*['"`]\s*\+\s*([\w.?!]+)/gi,
];
const SETNAYAN_CONSTANT_RE = /^[A-Z][A-Z0-9_]*$/;

function dynamicSchemes(src: string): string[] {
  const out: string[] = [];
  for (const re of DYNAMIC_SCHEME_RES) {
    for (const m of src.matchAll(new RegExp(re.source, re.flags))) {
      const expr = (m[1] ?? '').trim();
      if (SETNAYAN_CONSTANT_RE.test(expr)) continue;
      out.push(m[0].slice(0, 60));
    }
  }
  return out;
}

/**
 * Rule 5 — a shop's own WEBSITE rendered as an `href`. Bites `href={vendor.
 * website}`, `href={s.website}`, a template with `${x.website}` inside it, or
 * the field concatenated in. Owner 2026-09-11 Q3: "Never show links".
 */
const WEBSITE_HREF_RES: ReadonlyArray<RegExp> = [
  /\bhref\s*=\s*\{\s*[\w.?!]*\bwebsite\b[^}]*\}/gi,
  /\bhref\s*=\s*\{\s*`[^`]*\$\{[\w.?!]*\bwebsite\b[^}]*\}[^`]*`\s*\}/gi,
];

/**
 * Rule 6 — a social / video LINK-OUT rendered as an `href`: the `originalUrl`
 * a `kind: 'link'` platform gets from `lib/video-embed.ts` (Instagram /
 * Facebook / TikTok / other — no embeddable inline player), or an Instagram
 * synced-post `permalink`. An embedded `kind: 'iframe'` player (YouTube /
 * Vimeo, mounted as an `<iframe src=…>`, never an `<a href=…>`) does not
 * match — it is a video, not a link, and Q3 never asked to drop it.
 */
const LINK_OUT_HREF_RES: ReadonlyArray<RegExp> = [
  /\bhref\s*=\s*\{\s*[\w.?!]*\boriginalUrl\b[^}]*\}/gi,
  /\bhref\s*=\s*\{\s*[\w.?!]*\bpermalink\b[^}]*\}/gi,
];

function hrefMatches(src: string, res: ReadonlyArray<RegExp>): string[] {
  const out: string[] = [];
  for (const re of res) {
    for (const m of src.matchAll(new RegExp(re.source, re.flags))) {
      out.push(m[0].slice(0, 80));
    }
  }
  return out;
}

/** Rule 2 — a contact field rendered as a JSX expression. */
const CONTACT_TEXT_RE = /\{\s*[\w?.!]*\bcontact_?(?:email|phone)\b\s*(?:\?\?[^{}]*)?\}/gi;
/**
 * Rule 2, second shape — a contact field interpolated into a template string:
 * a URL (`?prefill_vendor_email=${encodeURIComponent(v.contact_email)}` put the
 * shop's copied address into a visible Messages box), or copy. Counted into the
 * SAME bill: printing it through a template is still printing it.
 */
const CONTACT_TEMPLATE_RE = /\$\{[^}]*\bcontact_?(?:email|phone)\b[^}]*\}/gi;

function count(src: string, re: RegExp): number {
  return [...src.matchAll(new RegExp(re.source, re.flags))].length;
}

const STRIPPED = new Map(
  SCANNED.map((f) => [f, stripComments(readFileSync(path.join(WEB, f), 'utf8'))]),
);

test('the corpus is real and the walk actually walks', () => {
  // An emptied corpus passes forever; so does a walk that resolves nothing.
  assert.ok(FILES.length > 1000, `expected the app+lib+components sources, found ${FILES.length}`);
  assert.ok(ENTRIES.length > 150, `expected many couple/public entry points, found ${ENTRIES.length}`);
  assert.ok(
    SCANNED.length > ENTRIES.length * 2,
    `the walk resolved almost no imports (${SCANNED.length} scanned vs ${ENTRIES.length} entries)`,
  );
});

test('the surfaces that carried the exits are IN the scanned set (derived, not assumed)', () => {
  // If the derivation ever stopped reaching these, every rule below would pass
  // over nothing on exactly the pages the owner's principle was written about.
  for (const f of [
    'app/v/[slug]/page.tsx', // the public shop page
    'app/[slug]/page.tsx', // the bare-root address that renders it too
    'app/dashboard/[eventId]/_components/vendor-marketplace-info.tsx', // the couple's supplier card
    'app/v/[slug]/_components/inquire-sheet.tsx', // the one Inquire pop-up (13 Nov 2026: replaced the inline composers)
    'app/v/[slug]/_components/service-details-sheet.tsx',
    'app/v/[slug]/booth/page.tsx', // the shop's walk-in booth
    'app/(shell)/explore/_lib/marketplace-view.tsx', // the marketplace
    'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx', // a supplier's workspace
    'app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', // the budget card
    'app/dashboard/[eventId]/messages/page.tsx', // where a prefill lands, in plain sight
    'app/dashboard/[eventId]/vendors/page.tsx', // the Vendors page (its model is a client prop)
    'lib/tours.ts', // the couple's first-run tour copy
  ]) {
    assert.ok(STRIPPED.has(f), `${f} is no longer reached from a couple/public entry point`);
  }
});

test('Rule 1 — no couple-facing or public surface computes a mailto:/tel:/sms:/chat-app link', () => {
  const hits: string[] = [];
  const billedSeen = new Map<string, number>();
  for (const [f, src] of STRIPPED) {
    const found = dynamicSchemes(src);
    const booked = BOOKED_HANDOFF_BILL.get(f);
    if (booked) {
      billedSeen.set(f, found.length);
      if (found.length !== booked.count) {
        hits.push(`${f}  →  billed for ${booked.count} BOOKED hand-off(s), found ${found.length}. Reason: ${booked.why}`);
      }
      const gates = count(src, booked.gate);
      if (gates !== booked.count) {
        hits.push(
          `${f}  →  ${booked.count} booked hand-off(s) but ${gates} booking refusal(s) (\`if (booked !== true\`). ` +
            'Every link here must refuse an unbooked shop.',
        );
      }
      continue;
    }
    const billed = GUEST_CONTACT_BILL.get(f);
    if (billed) {
      billedSeen.set(f, found.length);
      // A billed file may carry EXACTLY what its line says. One more is a new
      // exit nobody reasoned about, so it fails like any other.
      if (found.length !== billed.count) {
        hits.push(
          `${f}  →  billed for ${billed.count} contact link(s), found ${found.length}. ` +
            `Reason on file: ${billed.why}`,
        );
      }
      continue;
    }
    for (const h of found) hits.push(`${f}  →  ${h}`);
  }
  // Exact in the other direction too: a bill line that no longer matches real
  // code is a permission nobody is using, and it must be deleted on purpose.
  for (const [f, billed] of [...GUEST_CONTACT_BILL, ...BOOKED_HANDOFF_BILL]) {
    if (!billedSeen.has(f)) {
      hits.push(
        `${f}  →  billed for ${billed.count} contact link(s) but the file is not ` +
          'reachable/scanned any more. Delete the GUEST_CONTACT_BILL line.',
      );
    }
  }
  assert.deepEqual(
    hits,
    [],
    'A couple or a public visitor is handed a way to reach someone outside the app. ' +
      'Owner 2026-09-10: "our goal is to let them integrate their event with the vendor ' +
      'they find. not to let them communicate outside the app". Route them to the in-app ' +
      'inquiry / conversation instead.\n  ' +
      hits.join('\n  '),
  );
});

test('Rule 1 matches the shapes it claims to, and exempts only a constant', () => {
  // A regex that cannot match is not a negative result — prove each shape bites.
  const bites = [
    'href={`mailto:${vendor.contact_email}`}',
    'href={`tel:${contact.contact_phone.replace(/\\s/g, "")}`}',
    'href={`sms:${p}?&body=x`}',
    'href={`https://wa.me/${digits}`}',
    "href={'mailto:' + shop.email}",
  ];
  for (const b of bites) assert.equal(dynamicSchemes(b).length, 1, `did not bite: ${b}`);
  assert.equal(dynamicSchemes('`<mailto:${STD_SUPPORT_EMAIL}?subject=unsubscribe>`').length, 0);
  assert.equal(dynamicSchemes('href="mailto:iscasasolaii@gmail.com"').length, 0);
});

test("Rule 5 — no couple-facing or public surface links to a shop's own website", () => {
  const hits: string[] = [];
  for (const [f, src] of STRIPPED) {
    for (const h of hrefMatches(src, WEBSITE_HREF_RES)) hits.push(`${f}  →  ${h}`);
  }
  assert.deepEqual(
    hits,
    [],
    'A couple or a public visitor is handed the shop\'s own website. Owner ruling ' +
      '2026-09-11 (DECISION_LOG "SEVEN SUPPLIER-SIDE QUESTIONS" Q3): "Never show links" — ' +
      'no tappable website link, before or after booking. The saved value stays in the ' +
      "database; it must not reach a render.\n  " + hits.join('\n  '),
  );
});

test('Rule 5 matches the shapes it claims to', () => {
  const bites = [
    'href={vendor.website}',
    'href={s.website}',
    'href={`${vendor.website}`}',
  ];
  for (const b of bites) assert.equal(hrefMatches(b, WEBSITE_HREF_RES).length, 1, `did not bite: ${b}`);
  assert.equal(hrefMatches('<p>{vendor.website}</p>', WEBSITE_HREF_RES).length, 0);
  assert.equal(hrefMatches('href={vendor.business_slug}', WEBSITE_HREF_RES).length, 0);
});

test('Rule 6 — no couple-facing or public surface links out to a social/video platform', () => {
  const hits: string[] = [];
  for (const [f, src] of STRIPPED) {
    for (const h of hrefMatches(src, LINK_OUT_HREF_RES)) hits.push(`${f}  →  ${h}`);
  }
  assert.deepEqual(
    hits,
    [],
    'A couple or a public visitor is handed a link out to Instagram/Facebook/TikTok/etc. ' +
      'Owner ruling 2026-09-11 Q3: "Never show links". An embedded (iframe) YouTube/Vimeo ' +
      "player is fine — this only bans a click-through <a href> out of the app.\n  " +
      hits.join('\n  '),
  );
});

test('Rule 6 matches the shapes it claims to, and does not bite an embedded iframe', () => {
  const bites = ['href={v.originalUrl}', "href={m.permalink ?? '#'}"];
  for (const b of bites) assert.equal(hrefMatches(b, LINK_OUT_HREF_RES).length, 1, `did not bite: ${b}`);
  assert.equal(hrefMatches('<iframe src={v.embedUrl} />', LINK_OUT_HREF_RES).length, 0);
  assert.equal(hrefMatches('href={vendor.website}', LINK_OUT_HREF_RES).length, 0);
});

test('Rule 2 — a contact field is printed only where the bill says why, at the exact count', () => {
  const actual = new Map<string, number>();
  for (const [f, src] of STRIPPED) {
    const n = count(src, CONTACT_TEXT_RE) + count(src, CONTACT_TEMPLATE_RE);
    if (n > 0) actual.set(f, n);
  }
  const problems: string[] = [];
  for (const [f, n] of actual) {
    const billed = CONTACT_TEXT_BILL.get(f);
    if (!billed) problems.push(`NEW  ${f} prints a contact field ${n}× and is not on the bill`);
    else if (billed.count !== n) problems.push(`MOVED ${f}: bill says ${billed.count}, found ${n}`);
    else if (!billed.gate.test(STRIPPED.get(f) ?? '')) {
      problems.push(`UNGATED ${f}: the bill's reason names a gate the code no longer has`);
    }
  }
  for (const [f, billed] of CONTACT_TEXT_BILL) {
    if (!actual.has(f)) {
      problems.push(`STALE ${f} is on the bill (${billed.count}) but prints none — delete its line`);
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

/**
 * Rule 3 — a `.from('vendor_profiles')` chain whose `.select(…)` names a contact
 * field. The chain runs to the statement's end (`;`), so a sibling query on
 * `event_vendors` in the same file is NOT counted — that row is the couple's
 * own record, governed by Rule 2. A select held in a module constant
 * (`.select(fullSelect)`, the public shop page's own shape) is resolved to the
 * constant's literal, including a `+`-joined one.
 */
const FROM_VENDOR_PROFILES_RE = /\.from\(\s*['"`]vendor_profiles['"`]\s*\)/g;
const SELECT_ARG_RE = /\.select\(\s*(?:(['"`])([\s\S]*?)\1|([A-Za-z_$][\w$]*))/;
const CONTACT_FIELD_RE = /\bcontact_(?:email|phone)\b/;

function constantLiteral(src: string, name: string): string {
  const m = new RegExp(`\\bconst\\s+${name}\\b[^=]*=\\s*([^;]*);`).exec(src);
  return m?.[1] ?? '';
}

function shopContactReads(src: string): number {
  let n = 0;
  for (const m of src.matchAll(new RegExp(FROM_VENDOR_PROFILES_RE.source, 'g'))) {
    const rest = src.slice(m.index + m[0].length);
    const semi = rest.indexOf(';');
    const chain = semi === -1 ? rest : rest.slice(0, semi);
    const sel = SELECT_ARG_RE.exec(chain);
    if (!sel) continue;
    const cols = sel[3] ? constantLiteral(src, sel[3]) : (sel[2] ?? '');
    if (CONTACT_FIELD_RE.test(cols)) n += 1;
  }
  return n;
}

test('Rule 2 matches the shapes it claims to', () => {
  const n = (src: string) => count(src, CONTACT_TEXT_RE) + count(src, CONTACT_TEMPLATE_RE);
  assert.equal(n('<p>{c.contact_email}</p>'), 1);
  assert.equal(n('<dd>{ev.contact_phone ?? ev.contact_email}</dd>'), 1);
  assert.equal(n("<input value={c.contact_email ?? ''} />"), 1);
  assert.equal(n('`/m?prefill_vendor_email=${encodeURIComponent(vendor.contact_email)}`'), 1);
  assert.equal(n('<p>{vendor.website}</p>'), 0);
});

test('Rule 3 — a shop\'s contact is READ from vendor_profiles only where the bill says why', () => {
  const actual = new Map<string, number>();
  for (const [f, src] of STRIPPED) {
    const n = shopContactReads(src);
    if (n > 0) actual.set(f, n);
  }
  const problems: string[] = [];
  for (const [f, n] of actual) {
    const billed = SHOP_CONTACT_READ_BILL.get(f);
    if (!billed) {
      problems.push(
        `NEW  ${f} reads a shop's email/phone off vendor_profiles ${n}× — a couple or public ` +
          'surface should never fetch what it must never show. Drop the column, or bill it with a reason.',
      );
    } else if (billed.count !== n) problems.push(`MOVED ${f}: bill says ${billed.count}, found ${n}`);
  }
  for (const [f, billed] of SHOP_CONTACT_READ_BILL) {
    if (!actual.has(f)) {
      problems.push(`STALE ${f} is on the bill (${billed.count}) but reads none — delete its line`);
    }
  }
  assert.deepEqual(problems, [], problems.join('\n'));
});

test('Rule 3 matches the shapes it claims to', () => {
  // A regex that cannot match is not a negative result — prove each shape bites.
  const vp = "supabase.from('vendor_profiles')";
  assert.equal(shopContactReads(`${vp}.select('website,contact_email,public_visibility').eq('a', b);`), 1);
  assert.equal(shopContactReads(`${vp}\n  .select('contact_phone')\n  .maybeSingle();`), 1);
  assert.equal(
    shopContactReads(`const fullSelect =\n  'a,contact_phone,b';\nawait admin.from('vendor_profiles').select(fullSelect).ilike('s', x);`),
    1,
  );
  // A filter naming the column is not a read; neither is a sibling event_vendors query.
  assert.equal(shopContactReads(`${vp}.select('id').ilike('contact_email', x);`), 0);
  assert.equal(
    shopContactReads(`${vp}.select('id');\nsupabase.from('event_vendors').select('vendor_id, contact_email');`),
    0,
  );
});

test("the couple's Vendors-page model carries no supplier email or phone (it is a CLIENT prop)", () => {
  // BEHAVIOURAL, not source-matching. This model is handed to a 'use client'
  // component, so every field on it is in the page payload whether or not any
  // JSX prints it. A package lock copies a Setnayan shop's own email and phone
  // into the booking row, so a field that merely rides along is still a door out.
  const EMAIL = 'shop-owner-door@example.test';
  const PHONE = '+63 917 555 0199';
  const model = buildPlanBudgetModel({
    vendorRows: [
      {
        vendor_id: 'v-1',
        vendor_name: 'A Setnayan shop',
        category: 'venue',
        status: 'contracted',
        contact_email: EMAIL,
        contact_phone: PHONE,
        marketplace_vendor_id: 'vp-1',
      },
    ],
    estimatedBudgetCentavos: 50_000_000,
    daysUntilWedding: 120,
    ceremonyType: null,
    venueSetting: null,
  });
  const payload = JSON.stringify(model);
  // Anti-vacuity: the row really did make it into the model.
  assert.ok(payload.includes('A Setnayan shop'), 'the fixture row never reached the model — this test proves nothing');
  assert.ok(!payload.includes(EMAIL), "the shop's email rides in the Vendors page payload");
  assert.ok(!payload.includes(PHONE), "the shop's phone rides in the Vendors page payload");
});

test('no couple-facing or public surface still promises the retired sentences', () => {
  // The shop page said "Identity stays masked until you choose to share" one
  // scroll below the shop's printed email and phone, and the tour said to reach
  // a shop "by their contact email". Both are promises the product no longer
  // makes. Comments are stripped, so the notes recording the correction do not count.
  const RETIRED = [/identity stays masked/i, /by their contact email/i, /contact email above/i, /contact email is\s+on their card/i];
  const hits: string[] = [];
  for (const [f, src] of STRIPPED) {
    for (const re of RETIRED) if (re.test(src)) hits.push(`${f}  →  ${re.source}`);
  }
  assert.deepEqual(hits, [], hits.join('\n'));
});

// ── 📞 THE ONE SURFACE THAT SHOWS A SUPPLIER'S NEW PHONE AND ADDRESS — TO THE COUPLE WHO INVITED THEM ───────────────
/**
 * Owner, verbatim, 2026-11-07:
 *
 *   "we are giving them more freedom to talk outside since we already tracked them from our website that they have
 *    been discovered by others. we allow their calling on the app and video calls on the app. that is already built.
 *    but only for booked."
 *
 * When a couple approves a supplier who joined from the couple's OWN invite link, the couple's notice and the Booked
 * row's ⓘ show the corrected phone and address in full ("Phone: +63 918 111 2222 (was +63 917 000 0000)"). The
 * couple brought this supplier here, so the sourcing is already recorded and no booking fee is lost. Nothing else
 * moves: the value leaves the server ONLY through `lib/supplier-corrections.ts`, ONLY from the answered claim ask
 * (`event_access_requests`, couple-scoped RLS — no other couple, guest or signed-out reader can see it), and ONLY
 * into the files listed here. Every other surface stays under Rules 1–6, unchanged.
 */
const SUPPLIER_CORRECTIONS_SURFACE: ReadonlyMap<string, string> = new Map([
  ['app/dashboard/[eventId]/access-requests/actions.ts', 'The Approve action: compares, keeps the corrections on the ask, sends the in-app notice.'],
  ['app/dashboard/[eventId]/vendors/page.tsx', "The couple's Suppliers page: reads the asks on the couple's OWN session and hands them to the Booked rows."],
  ['lib/booked-rows.ts', "The Booked row model: turns the kept corrections into the row's mark and the ⓘ lines."],
  ['app/dashboard/[eventId]/vendors/_components/booked-row.tsx', 'Draws the mark (the short word only) and the ⓘ lines the model built.'],
  ['app/dev/suppliers-lab/booked-fixtures.ts', 'The suppliers lab: a fictional fixture, no database read, nothing real.'],
  ['app/dev/notifications-lab/page.lab.tsx', 'The notifications lab: a fictional fixture, no database read, nothing real.'],
]);

const CORRECTIONS_IMPORT_RE = /from\s+['"](?:@\/lib|\.{1,2}(?:\/\.\.)*(?:\/lib)?)\/supplier-corrections['"]/;

test("📞 a supplier's corrected phone reaches only the inviting couple's surface (owner 2026-11-07)", () => {
  const readers = [...STRIPPED].filter(([, src]) => CORRECTIONS_IMPORT_RE.test(src)).map(([f]) => f);
  // Anti-vacuity: the derivation really does reach the surface it exempts.
  assert.ok(readers.includes('lib/booked-rows.ts'), `the walk never reached the Booked row model: ${readers.join(', ')}`);
  const stray = readers.filter((f) => !SUPPLIER_CORRECTIONS_SURFACE.has(f));
  assert.deepEqual(stray, [], `NEW  a couple or public surface reads a supplier's corrected contact: ${stray.join(', ')}`);
  for (const f of SUPPLIER_CORRECTIONS_SURFACE.keys()) {
    assert.ok(readers.includes(f), `STALE ${f} is on the corrections surface but no longer reads it — delete its line`);
  }
  // The page feeds the rows ONLY from the couple's own read of the ask, never the admin client.
  const page = STRIPPED.get('app/dashboard/[eventId]/vendors/page.tsx') ?? '';
  assert.equal(count(page, /\bcorrections:/g), 1, 'the Suppliers page feeds corrections to the rows from one place only');
  assert.match(page, /corrections: revealFor\(claimRevealByRow, /);
  assert.match(page, /\bsupabase\s*\.from\('event_access_requests'\)/, "the asks must be read on the couple's own session");
  assert.doesNotMatch(page, /\b(?:enrichmentAdmin|admin)\s*\.from\('event_access_requests'\)/, 'an admin read reveals to every viewer');
});

test("📞 the Booked row carries the supplier's phone only in the inviting couple's ⓘ", async () => {
  const { bookedView } = await import('./booked-rows');
  const { teamRows } = await import('./your-team-rows');
  const { supplierCorrections } = await import('./supplier-corrections');
  const PHONE_DIGITS = '9181112222';
  const rows = teamRows(
    [
      {
        vendorId: 'V1', name: 'Kusina ni Lola Catering', service: 'Catering', logoUrl: null, status: 'contracted',
        lockRequestState: null, lockRequestExpiresAt: null, inBuild: false, lockGroupId: null, lockBlocked: null,
        inquiryStatus: null, threadId: null, pricePhp: 50000, depositStep: null, reviewStatus: null, quoteWaitingOnCouple: false,
      },
    ] as unknown as Parameters<typeof teamRows>[0],
    { eventId: 'E1', lockHandshakeEnabled: true },
  );
  const viewFor = (corrections: unknown) =>
    bookedView({
      rows,
      facts: [{ vendorId: 'V1', groupId: 'catering', own: false, shopId: 'S1', pricePhp: 50000, threadId: null, moneyMoved: false, lockRequestExpiresAt: null, corrections }],
      money: null,
      plans: null,
    } as unknown as Parameters<typeof bookedView>[0]);
  const digits = (x: unknown) => JSON.stringify(x).replace(/\D/g, '');

  const couple = viewFor(supplierCorrections({ phone: '0917 000 0000' }, { phone: '+639181112222' }));
  const row = couple.booked.find((b) => b.vendorId === 'V1');
  assert.ok(row?.updated, 'anti-vacuity: the inviting couple’s row never carried the correction');
  assert.ok(digits(row.updated).includes(PHONE_DIGITS), 'the inviting couple is shown the new number in full');
  const { updated: _shown, ...rest } = row;
  assert.ok(!digits(rest).includes(PHONE_DIGITS), 'the number rides somewhere on the row besides the ⓘ');
  // Every other viewer reads no ask, so the page hands no corrections: the row carries no number at all.
  assert.ok(!digits(viewFor(null)).includes(PHONE_DIGITS), 'a viewer who is not the inviting couple was handed the number');
});

test('the bill and the exclusions carry reasons', () => {
  for (const [f, b] of CONTACT_TEXT_BILL) assert.ok(b.why.length > 40, `${f} has no real reason`);
  for (const [f, b] of SHOP_CONTACT_READ_BILL) assert.ok(b.why.length > 40, `${f} has no real reason`);
  for (const [f, b] of GUEST_CONTACT_BILL) assert.ok(b.why.length > 40, `${f} has no real reason`);
  for (const [f, b] of BOOKED_HANDOFF_BILL) assert.ok(b.why.length > 40, `${f} has no real reason`);
  for (const t of STAFF_OR_SHOP_OWN_TREES) assert.ok(t.why.length > 20, `${t.prefix} has no reason`);
  for (const [f, why] of SUPPLIER_CORRECTIONS_SURFACE) assert.ok(why.length > 40, `${f} has no real reason`);
});

// ── THE TWO 2026-11-04 EXEMPTIONS, EXECUTED — a bill line says a file MAY; these say it REFUSES ────────────────────

test('BOOKED hand-offs: an unbooked shop gets no tel:/viber link — from the builders, a meeting, or the thread head', async () => {
  const { bookedTelHref, bookedViberHref } = await import('./booked-handoff');
  const { virtualHandoff, parseVirtualLocation } = await import('./virtual-meeting');
  for (const phone of ['0917 123 4567', '+639171234567', '02 8123 4567']) {
    assert.equal(bookedTelHref(false, phone), null, `unbooked tel: for ${phone}`);
    assert.equal(bookedViberHref(false, phone), null, `unbooked viber: for ${phone}`);
  }
  assert.equal(bookedTelHref(true, '0917 123 4567'), 'tel:+639171234567');
  assert.equal(bookedViberHref(true, '0917 123 4567'), 'viber://chat?number=%2B639171234567');
  // Meetings are Jitsi only (owner 2026-11-04) — an older row's number is shown, never dialled.
  assert.equal(virtualHandoff(parseVirtualLocation('viber|+639171234567')), null, 'a meeting opened Viber');
  assert.equal(virtualHandoff(parseVirtualLocation('phone|+639171234567')), null, 'a meeting dialled');

  const React = (await import('react')).default;
  (globalThis as unknown as { React: unknown }).React = React;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { BookedCallButtons } = await import('../app/_components/chat/booked-call-buttons');
  const head = (booked: boolean, phone: string | null) =>
    renderToStaticMarkup(React.createElement(BookedCallButtons, { booked, phone, who: 'Lumière Studio' }));
  const unbooked = head(false, '0917 123 4567');
  assert.doesNotMatch(unbooked, /tel:|viber:/, 'an UNBOOKED thread head renders a phone or Viber link');
  assert.equal(unbooked, '', 'an unbooked thread head renders anything at all');
  assert.equal(head(true, null), '', 'a booked thread with no saved number renders a button');
  const booked = head(true, '0917 123 4567');
  assert.match(booked, /href="tel:\+639171234567"/);
  assert.match(booked, /href="viber:\/\/chat\?number=%2B639171234567"/);
});

test('BOOKED hand-offs: the thread pages pass the ONE booking check, never a literal', () => {
  for (const rel of ['app/dashboard/[eventId]/messages/[threadId]/page.tsx', 'app/vendor-dashboard/messages/[threadId]/page.tsx']) {
    const src = stripComments(readFileSync(path.join(WEB, rel), 'utf8'));
    assert.match(src, /shopIsBookedOnEvent\(/, `${rel} no longer asks the booking check`);
    for (const m of src.matchAll(/<BookedCallButtons\b[^>]*>/g)) {
      assert.match(m[0], /\bbooked=\{shopBooked\}/, `${rel}: the head's buttons are not keyed on the booking check`);
    }
  }
  // Meetings dial nothing: no meeting file reaches the booked hand-offs.
  for (const rel of ['lib/virtual-meeting.ts', 'app/_components/appointment-join.tsx', 'app/_components/appointments-actions.ts', 'app/_components/negotiation-actions.ts']) {
    assert.doesNotMatch(readFileSync(path.join(WEB, rel), 'utf8'), /booked-handoff/, `${rel} reaches the booked tel:/viber builders`);
  }
});

test('GUEST calls: only the couple\'s guest card reaches lib/guest-call-links.ts, and it needs a saved mobile', async () => {
  const importers = (target: string) =>
    FILES.filter((f) => {
      const src = stripComments(readFileSync(path.join(WEB, f), 'utf8'));
      return [...src.matchAll(EDGE_RE)].some((m) => resolveImport(f, m[1] ?? m[2] ?? m[3] ?? '') === target);
    });
  assert.deepEqual(importers('lib/guest-call-links.ts'), ['app/dashboard/[eventId]/guests/_components/guest-call-buttons.tsx']);
  assert.deepEqual(importers('app/dashboard/[eventId]/guests/_components/guest-call-buttons.tsx'), [
    'app/dashboard/[eventId]/guests/_components/guest-card-body.tsx',
  ]);
  const { guestTelHref, guestViberHref } = await import('./guest-call-links');
  assert.equal(guestTelHref(null), null);
  assert.equal(guestViberHref(''), null);
  assert.equal(guestViberHref('02 8123 4567'), null, 'Viber needs a mobile');
  assert.equal(guestTelHref('0917 123 4567'), 'tel:+639171234567');
});
