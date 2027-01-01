/**
 * couple-supplier-notices-reach-email.test.ts — EVERY COUPLE ↔ SUPPLIER NOTICE
 * IS DECLARED: EMAILED (because it already was) OR TOLD IN THE APP — AND THE
 * DECLARATION IS TRUE.
 *
 * 🔴 HISTORY, because the file's name carries it. Written 2026-10-10 to put
 * eight in-app notices on the email allowlist. Owner, 2026-10-11: "i thought we
 * can manage without emails?" — emails cost money and the direction is fewer.
 * The eight came back off the list the next day, and this guard TURNED ROUND
 * with them: it now FAILS if one of them (or any notice declared app-only) is
 * emailed. The guard was moved, not deleted.
 *
 * WHAT IS HELD — the property, never a phrasing:
 *
 *   1 · AN EMAILED NOTICE HAS ALL ITS PARTS. Every type declared `email` in
 *       `lib/couple-supplier-notices.ts` is on the allowlist, NOT
 *       marketing-gated, and has its own reason line.
 *  1b · AN APP-ONLY NOTICE IS NOT EMAILED. Every type declared `app_only` is
 *       OFF the allowlist. This is the half that stops a new email.
 *   2 · NOBODY ADDS A ROUND TRIP WITHOUT DECLARING IT. Every notice type
 *       emitted from a couple ↔ supplier file is declared one way or the other.
 *   3 · THE BUTTON LANDS SOMEWHERE REAL, ON THE READER'S SIDE (emailed types).
 *       The link is read OUT OF EACH EMIT SITE (never typed here), must resolve
 *       to a page that exists, and must be on the recipient's side of the app.
 *   4 · AN EMAIL THAT ALREADY SHIPS SAYS WHICH EVENT AND WHEN. Rendered through
 *       the real template with fixture data.
 *   5 · AN UNSENT EMAIL IS WRITTEN DOWN — honesty about the emails that already
 *       ship: the emitter no longer skips the block silently when Resend is not
 *       configured, and every exit without a send records why.
 *   6–8 · the lapsed-request notice, the withdrawn-request notice and the
 *       change-order notices each have one home and reach every door.
 *
 * `the-email-allowlist-is-frozen.test.ts` holds the other side: the allowlist
 * is exactly what main sent, type for type.
 *
 * SABOTAGE (each run alone, seen red in the test named, restored from an
 * in-memory copy keyed on the full path, restore hash-checked):
 *   · put 'payment_logged' on the allowlist                       → test 1b
 *   · put 'quote_accepted' on the allowlist                       → test 1b
 *   · take 'payment_confirmed' (emailed on main) off the allowlist→ test 1
 *   · delete payment_confirmed's reason line                      → test 1
 *   · put 'lock_request_received' in the marketing-gated set      → test 1
 *   · emit an undeclared type from a supplier file                → test 2
 *   · remove `eventId` from the lock_request_received emit        → test 3
 *   · point a supplier's emailed notice at the couple's side      → test 3
 *   · put `(await isEmailConfigured()) &&` back on the gate       → test 5
 *   · delete the record in the catch around the send              → test 5
 *   (tests 6–8 carry their own, listed beside them in the commits that added them)
 *
 * Run from apps/web:  ../../node_modules/.bin/tsx --test lib/couple-supplier-notices-reach-email.test.ts
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { stripComments } from './strip-comments';
import { renderBrandedEmail } from './email-template';
import {
  NOTIFICATION_EMAIL_FALLBACK_REASON,
  NOTIFICATION_EMAIL_REASONS,
  notificationEmailReason,
} from './notification-email-reason';
import {
  COUPLE_SUPPLIER_NOTICES,
  NOTICE_DATE_NOT_SET,
  coupleSupplierEventSections,
  type CoupleSupplierNotice,
} from './couple-supplier-notices';
import type { NotificationType } from './notifications';
import { routes as appRoutes } from '@/lib/routes';
import { inlineBuilderCalls, routeExists } from '../scripts/lib/route-builders.mjs';

const WEB = process.cwd();
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const NOTICES = COUPLE_SUPPLIER_NOTICES as Record<string, CoupleSupplierNotice>;
const EMAILED = Object.entries(NOTICES).filter(([, n]) => n.reach === 'email');
const APP_ONLY = Object.entries(NOTICES).filter(([, n]) => n.reach === 'app_only');

/* ═══ Reading the emitter ═══════════════════════════════════════════════════ */

const EMIT = code('lib/notification-emit.ts');

/** The members of one Set literal in notification-emit.ts, comments stripped. */
function setMembers(name: string): Set<string> {
  const start = EMIT.indexOf(`const ${name}`);
  assert.ok(start > -1, `${name} moved — this guard is blind`);
  const open = EMIT.indexOf('new Set([', start);
  const close = EMIT.indexOf(']);', open);
  assert.ok(open > start && close > open, `could not bound ${name}`);
  return new Set([...EMIT.slice(open, close).matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]!));
}

/* ═══ Reading the emit sites ════════════════════════════════════════════════ */

/**
 * WHERE A COUPLE ↔ SUPPLIER NOTICE IS WRITTEN. Two whole trees (everything a
 * supplier does to a customer, everything a couple does to a supplier) plus the
 * shared files both sides call. A new file in either tree is covered the day it
 * is created; a new shared file has to be added here.
 */
const SCOPE_TREES = ['app/vendor-dashboard', 'app/dashboard/[eventId]/vendors'];
const SCOPE_FILES = [
  'lib/chat-actions.ts',
  'app/_actions/event-files-actions.ts',
  'lib/chat-notify.server.ts',
  'lib/booking-cancelled-notice.server.ts',
  'lib/offer-service-core.ts',
  'lib/reusable-bookings.server.ts',
  'lib/ghosting.ts',
  'lib/lock-request-expiry.ts',
  'lib/lock-request-notices.server.ts',
  'lib/booking-payment-plan.server.ts',
  'lib/date-change.server.ts',
  'lib/schedule-request-notify.server.ts',
  // The one accept path's "accepted / declined your timeline suggestion" moved here from schedule/actions.ts (Step 4b).
  'lib/schedule-suggestion-decide.server.ts',
  'lib/shop-change-order.server.ts',
  // 🤝 E1 (2026-11-02): a paid coordinator booking tells the coordinator their invite is waiting — in the app only.
  'lib/coordinator-grant.ts',
  // 🗓 D2 (2026-11-02): a host's or the coordinator's ask of a booked supplier — `schedule_ask`, in the app only.
  'lib/schedule-ask.server.ts',
  'lib/schedule-shift-notify.server.ts',
  'lib/stage-note-notice.server.ts',
  'lib/vendor-invite-actions.ts',
  'lib/vendor-claim-link.server.ts',
  'app/_components/negotiation-actions.ts',
  'app/dashboard/[eventId]/budget/actions.ts',
  'app/dashboard/[eventId]/schedule/actions.ts',
  'app/dashboard/[eventId]/delete-actions.ts',
  'lib/deletion-request-nudge.ts',
  'app/dashboard/[eventId]/studio/mood-board/finalization-actions.ts',
];

/**
 * Emitted from inside the two trees, and NOT a notice between a couple and a
 * supplier. One line of reason each — this is the only way out of test 2.
 */
const NOT_BETWEEN_A_COUPLE_AND_A_SUPPLIER: Record<string, string> = {
  creator_offer_received: 'a supplier to a CREATOR (the creators desk) — no couple is involved',
  order_cancelled: 'the buyer’s own Setnayan order, cancelled with the event it belonged to — no supplier is involved',
};

/**
 * An emit whose `type:` is a variable, and the types that variable can hold
 * (read off the function's own parameter type). A non-literal type anywhere
 * else fails test 2, because a type this file cannot read is a type it cannot
 * hold to anything.
 */
const VARIABLE_TYPE_SITES: Record<string, Record<string, string[]>> = {
  'lib/chat-actions.ts': { 'args.type': ['inquiry_accepted', 'inquiry_declined'] },
  'app/vendor-dashboard/clients/[eventId]/finalization-actions.ts': {
    'note.type': ['part_finalization_agreed', 'part_finalization_declined', 'part_reopen_answered'],
  },
  'app/dashboard/[eventId]/studio/mood-board/finalization-actions.ts': {
    'args.type': ['part_finalization_requested', 'part_reopen_requested'],
  },
};

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next') continue;
    const abs = join(dir, entry);
    if (statSync(abs).isDirectory()) out.push(...walk(abs));
    else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(abs);
  }
  return out;
}

/** End index (exclusive) of the `{ … }` that opens at `open`, string- and template-aware. */
function matchBrace(src: string, open: number): number {
  let depth = 0;
  const stack: string[] = []; // '`' = inside a template's text · '${' = inside its expression
  for (let i = open; i < src.length; i += 1) {
    const ch = src[i]!;
    const top = stack[stack.length - 1];
    if (top === '`') {
      if (ch === '\\') i += 1;
      else if (ch === '`') stack.pop();
      else if (ch === '$' && src[i + 1] === '{') {
        stack.push('${');
        i += 1;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      for (i += 1; i < src.length && src[i] !== ch; i += 1) if (src[i] === '\\') i += 1;
      continue;
    }
    if (ch === '`') stack.push('`');
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      if (top === '${') stack.pop();
      else {
        depth -= 1;
        if (depth === 0) return i + 1;
      }
    }
  }
  throw new Error('unbalanced emitNotification({ … })');
}

/** The source text of one top-level property's value inside an object literal body. */
function propertyValue(block: string, key: string): string | null {
  const at = block.search(new RegExp(`(^|[\\s,{])${key}\\s*:`));
  if (at < 0) return null;
  const from = block.indexOf(':', at) + 1;
  let depth = 0;
  let quote: string | null = null;
  for (let i = from; i < block.length; i += 1) {
    const ch = block[i]!;
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return block.slice(from, i).trim();
      depth -= 1;
    } else if (ch === ',' && depth === 0) return block.slice(from, i).trim();
  }
  return block.slice(from).trim();
}

/** Path literals returned by an exported route helper in lib/. */
function helperLinks(name: string): string[] {
  for (const abs of walk(join(WEB, 'lib'))) {
    const src = stripComments(readFileSync(abs, 'utf8'));
    const at = src.indexOf(`export function ${name}(`);
    if (at < 0) continue;
    const open = src.indexOf('{', src.indexOf(')', at));
    return pathLiterals(src.slice(open, matchBrace(src, open)));
  }
  return [];
}

type EmitSite = {
  file: string;
  types: string[];
  /** Every path literal the link can be — a ternary has two. */
  links: string[];
  /** TRUE when the call hands the emitter the event explicitly. */
  passesEventId: boolean;
  /** The addresses `lib/routes.ts` builders built for this link (Add 47 — a builder is read, never skipped). */
  built: string[];
};

/** Path literals (`'/x'`, `` `/x/${y}` ``) in an expression. */
const pathLiterals = (expr: string): string[] =>
  [...expr.matchAll(/`(\/[^`]*)`|'(\/[^']*)'|"(\/[^"]*)"/g)].map((m) => (m[1] ?? m[2] ?? m[3])!);

function emitSites(): EmitSite[] {
  const files = [
    ...SCOPE_TREES.flatMap((t) => walk(join(WEB, t))),
    ...SCOPE_FILES.map((f) => join(WEB, f)),
  ];
  const sites: EmitSite[] = [];
  for (const abs of files) {
    const file = relative(WEB, abs).split(sep).join('/');
    const src = stripComments(readFileSync(abs, 'utf8'));
    // `deps.emit({` is the same emitter, handed in so a db test can count the
    // notices a money function sends (lib/booking-payment-plan.server.ts). `emitShopNotice({` is the emitter for a notice
    // that goes to the shop's owner and to whoever holds the client (lib/shop-notice.server.ts).
    const calls = [...src.matchAll(/\b(?:emitNotification|emitShopNotice|deps\.emit)\(\{/g)].map((m) => m.index!);
    for (const at of calls) {
      const open = src.indexOf('{', at);
      const block = src.slice(open + 1, matchBrace(src, open) - 1);
      const typeExpr = propertyValue(block, 'type');
      assert.ok(typeExpr, `${file}: an emitNotification call with no type`);
      // `'x'` and `cond ? 'x' : 'y'` both name their types in the call itself.
      // A literal being COMPARED (`response === 'accepted' ? … : …`) is the
      // condition, not a notice type — drop comparisons before reading the arms.
      const arms = typeExpr.replace(/[!=]==?\s*'[^']*'/g, '');
      const literals = [...arms.matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]!);
      const types = literals.length > 0 ? literals : VARIABLE_TYPE_SITES[file]?.[typeExpr];
      assert.ok(
        types,
        `${file}: emitNotification with type \`${typeExpr}\` — this guard cannot read which notice that is. ` +
          'Write the type as a literal, or declare what the variable can hold in VARIABLE_TYPE_SITES.',
      );
      // 🧭 Add 47 (26 Nov 2026 — the route builders win): a link built by `lib/routes.ts` is resolved by calling the
      // REAL builder (scripts/lib/route-builders.mjs); its unknown values come back as `${seg}`, which isRealRoute
      // reads as a dynamic segment. Test 3b also holds every built address to the generated screens map.
      const built: string[] = [];
      const linkExpr = inlineBuilderCalls(propertyValue(block, 'relatedUrl') ?? '', appRoutes, (u: string) => built.push(u))
        .split('[seg]')
        .join('${seg}');
      let links = pathLiterals(linkExpr);
      // A link held in a constant (`relatedUrl: SUPPLIER_DESK`) is read from
      // where the constant is assigned, in the same file.
      const ident = /^[A-Za-z_$][\w$]*$/.exec(linkExpr)?.[0];
      if (links.length === 0 && ident) {
        const decl = new RegExp(`\\bconst ${ident}\\b[^=]*=([\\s\\S]*?);`).exec(src);
        links = decl ? pathLiterals(decl[1]!) : [];
      }
      // A link built by a route helper (`relatedUrl: studioHubHref(eventId)`) is
      // read from the helper's own body in lib/.
      const helper = /^([A-Za-z_$][\w$]*)\(/.exec(linkExpr)?.[1];
      if (links.length === 0 && helper) links = helperLinks(helper);
      // A ternary of route helpers (`toShop ? supplierChatHref(…) : coupleChatHref(…)`): every arm's helper is read, so
      // each side's button is checked — not only the first.
      if (links.length === 0 && /\?[\s\S]*:/.test(linkExpr)) {
        links = [...linkExpr.matchAll(/\b([A-Za-z_$][\w$]*)\(/g)].flatMap((m) => helperLinks(m[1]!));
      }
      // A file-local wrapper that forwards its caller's link
      // (`relatedUrl: args.relatedUrl`): the links are the ones its callers,
      // in the same file, wrote out.
      if (links.length === 0 && /^[A-Za-z_$][\w$]*\.relatedUrl$/.test(linkExpr)) {
        // …written out, or built by a lib/routes.ts builder (A3, 6 Dec 2026: every message link is built).
        links = [...src.matchAll(/\brelatedUrl\s*:\s*(`[^`]*`|'[^']*'|routes\.[\w.]+\([^)]*\))/g)].flatMap((m) =>
          pathLiterals(inlineBuilderCalls(m[1]!, appRoutes, (u: string) => built.push(u)).split('[seg]').join('${seg}')),
        );
      }
      sites.push({
        file,
        types,
        links,
        passesEventId: /(^|[\s,{])eventId\b/.test(block),
        built,
      });
    }
  }
  return sites;
}

const SITES = emitSites();
const sitesOf = (type: string) => SITES.filter((s) => s.types.includes(type));

/* ═══ Reading the route tree ════════════════════════════════════════════════ */

function routes(): string[] {
  const out: string[] = [];
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const abs = join(dir, entry);
      if (statSync(abs).isDirectory()) visit(abs);
      else if (entry === 'page.tsx') {
        const segs = relative(join(WEB, 'app'), dir).split(sep).filter((s) => s && !s.startsWith('('));
        out.push('/' + segs.join('/'));
      }
    }
  };
  visit(join(WEB, 'app'));
  return out;
}
const ROUTES = routes();

/** Does `/dashboard/${eventId}/vendors` (a literal off an emit site) name a page that exists? */
function isRealRoute(literal: string): boolean {
  const path = literal.split('#')[0]!.split('?')[0]!.replace(/\$\{[^}]+\}/g, '[*]').replace(/\/$/, '') || '/';
  // The root is `''` on both sides — `/?browse=1` (Discover's supplier view, 2026-11-12) is `app/(hub)/page.tsx`.
  const want = (path === '/' ? '' : path).split('/');
  return ROUTES.some((route) => {
    const have = (route === '/' ? '' : route).split('/');
    return (
      have.length === want.length &&
      have.every((seg, i) => (want[i] === '[*]' ? /^\[[^.\]]+\]$/.test(seg) : seg === want[i]))
    );
  });
}

/* ═══ 0 · THE GUARD IS LOOKING AT SOMETHING ═════════════════════════════════ */

test('0 · anchor — real files were read, and the counts are not zero', () => {
  const allow = setMembers('EMAIL_ENABLED_TYPES');
  console.log(
    `# declared: ${EMAILED.length} emailed + ${APP_ONLY.length} app-only · allowlist: ${allow.size} types · ` +
      `emit sites in scope: ${SITES.length} · routes: ${ROUTES.length}`,
  );
  assert.ok(allow.size >= 50, `read only ${allow.size} allowlisted types`);
  assert.ok(EMAILED.length >= 25, `only ${EMAILED.length} emailed notices declared`);
  assert.ok(APP_ONLY.length >= 12, `only ${APP_ONLY.length} app-only notices declared`);
  assert.ok(SITES.length >= 60, `found only ${SITES.length} emit sites — the scan is blind`);
  assert.ok(ROUTES.length >= 300, `found only ${ROUTES.length} pages — the route walk is blind`);
  // The parsers can tell a real route from a made-up one.
  assert.equal(isRealRoute('/vendor-dashboard/messages/${threadId}'), true);
  assert.equal(isRealRoute('/vendor-dashboard/no-such-page-anywhere'), false);
});

/* ═══ 1 · BOTH HALVES ═══════════════════════════════════════════════════════ */

test('1 · every notice the other party must act on has BOTH halves: the allowlist line and its own reason', () => {
  const allow = setMembers('EMAIL_ENABLED_TYPES');
  const gated = setMembers('MARKETING_GATED_EMAIL_TYPES');
  const reasons = NOTIFICATION_EMAIL_REASONS as Record<string, string | undefined>;
  for (const [type, notice] of EMAILED) {
    assert.ok(notice.why.length > 10, `${type} is declared with no reason`);
    assert.ok(
      allow.has(type),
      `${type} is declared as reaching the ${notice.to} by email (${notice.why}) but is NOT on EMAIL_ENABLED_TYPES — it is a tray badge only`,
    );
    assert.ok(
      !gated.has(type),
      `${type} is in MARKETING_GATED_EMAIL_TYPES — suppressed for everyone who has not opted into marketing, which is everyone by default`,
    );
    assert.ok(reasons[type], `${type} is emailed with no reason line of its own in notification-email-reason.ts`);
    assert.notEqual(
      notificationEmailReason(type as NotificationType),
      NOTIFICATION_EMAIL_FALLBACK_REASON,
      `${type} falls back to the generic reason line`,
    );
  }
});

test('1b · a notice declared app-only is NOT emailed — the declaration cannot quietly go stale', () => {
  const allow = setMembers('EMAIL_ENABLED_TYPES');
  for (const [type, notice] of APP_ONLY) {
    assert.ok(notice.why.length > 10, `${type} is declared app-only with no reason`);
    assert.ok(
      !allow.has(type),
      `${type} is on EMAIL_ENABLED_TYPES but lib/couple-supplier-notices.ts says it is app-only ("${notice.why}") — move it to reach: 'email' and give it its event rows`,
    );
  }
});

/* ═══ 2 · NOBODY ADDS A ROUND TRIP WITHOUT DECIDING ═════════════════════════ */

test('2 · every notice emitted from a couple ↔ supplier file is declared, one way or the other', () => {
  const emitted = new Map<string, string>();
  for (const s of SITES) for (const t of s.types) if (!emitted.has(t)) emitted.set(t, s.file);
  console.log(`# distinct types emitted in scope: ${emitted.size}`);
  // Every undeclared type at once — one run names the whole list.
  const undeclared = [...emitted]
    .filter(([type]) => !NOTICES[type] && !NOT_BETWEEN_A_COUPLE_AND_A_SUPPLIER[type])
    .map(([type, file]) => `${type} (${file})`);
  assert.deepEqual(
    undeclared,
    [],
    'Emitted from a couple ↔ supplier file, and lib/couple-supplier-notices.ts does not say whether it must reach the other party by email. ' +
      "Declare each there — reach: 'email' (then add the allowlist line and a reason line) or reach: 'app_only' with the reason.",
  );
  for (const [type, reason] of Object.entries(NOT_BETWEEN_A_COUPLE_AND_A_SUPPLIER)) {
    assert.ok(reason.length > 10, `${type} is excluded with no reason`);
    assert.ok(emitted.has(type), `${type} is excluded but nothing in scope emits it — delete the stale exclusion`);
    assert.ok(!NOTICES[type], `${type} is both declared and excluded`);
  }
  // And the other way: a declaration nobody emits is a list of intentions.
  for (const type of Object.keys(NOTICES)) {
    assert.ok(sitesOf(type).length > 0, `${type} is declared but no file in scope emits it — is its file missing from SCOPE_FILES?`);
  }
});

/* ═══ 3 · THE BUTTON LANDS SOMEWHERE REAL, ON THE READER'S SIDE ═════════════ */

test("3 · each emailed notice's link is a page that exists, on the recipient's side, and the email can name the event", () => {
  let checked = 0;
  for (const [type, notice] of EMAILED) {
    if (notice.reach !== 'email') continue;
    for (const site of sitesOf(type)) {
      assert.ok(site.links.length > 0, `${site.file}: the ${type} notice has no link this guard can read — a button with nowhere to go`);
      for (const link of site.links) {
        assert.ok(isRealRoute(link), `${site.file}: the ${type} email's button goes to ${link}, and no page exists there`);
        // A constant-held or slug link (`/${slug}`) names no side; the rest must match.
        const side = link.startsWith('/vendor-dashboard') ? 'supplier' : link.startsWith('/dashboard') ? 'couple' : null;
        if (notice.to !== 'either' && side) {
          assert.equal(side, notice.to, `${site.file}: ${type} is written to the ${notice.to} but its button opens the ${side}'s side (${link})`);
        }
        checked += 1;
      }
      // The emitter reads the event out of `/dashboard/<event id>/…` and out of
      // nothing else. A supplier-side link carries no event, so the call has to
      // hand it over — or the email goes out with no "Event · Date" rows.
      const derivable = site.links.some((l) => /^\/dashboard\/\$\{[^}]+\}(\/|$|[?#])/.test(l));
      if (notice.event !== 'none' && !derivable) {
        assert.ok(
          site.passesEventId,
          `${site.file}: the ${type} email cannot say which event it is about — its link (${site.links.join(' | ')}) carries no event and the call passes no eventId`,
        );
      }
    }
  }
  console.log(`# links checked: ${checked}`);
  assert.ok(checked >= 40, `only ${checked} links checked`);
});

/* ═══ 4 · THE EMAIL SAYS WHICH EVENT AND WHEN ═══════════════════════════════ */

const APP_URL = 'https://app.example.test';
const FIXTURE = {
  display_name: 'Ana & Ben — Tagaytay',
  event_date: '2027-03-06',
  event_date_precision: 'day',
} as const;
const FIXTURE_DATE = 'Saturday, March 6, 2027';

/** The emit site's own link with fixture ids in its slots. */
const filled = (link: string) => link.replace(/\$\{[^}]+\}/g, '11111111-2222-4333-8444-555555555555');

test('4 · rendered through the real template: the event, the date, and ONE button on the emit site\'s own link', () => {
  let rendered = 0;
  for (const [type, notice] of EMAILED) {
    if (notice.reach !== 'email') continue;
    const sections = coupleSupplierEventSections(type as NotificationType, FIXTURE);
    const rows = sections.flatMap((s) => s.rows);

    if (notice.event === 'none') {
      assert.equal(sections.length, 0, `${type} declares no event rows but got some`);
    } else {
      assert.deepEqual(rows.at(-1), { label: 'Date', value: FIXTURE_DATE }, `${type}: the date row is missing or wrong`);
      const names = rows.filter((r) => r.label === 'Event');
      assert.deepEqual(names, [{ label: 'Event', value: FIXTURE.display_name }], `${type}: the event is not named`);
    }

    for (const site of sitesOf(type)) {
      for (const link of site.links) {
        const href = `${APP_URL}${filled(link)}`;
        const html = renderBrandedEmail({
          heading: 'What happened',
          paragraphs: ['One sentence saying what happened.'],
          sections,
          ctaLabel: 'Open Setnayan',
          ctaHref: href,
          footer: notificationEmailReason(type as NotificationType),
        });
        assert.equal(html.split(`href="${href}"`).length - 1, 1, `${type}: expected exactly one button on ${href}`);
        assert.ok(html.includes(notificationEmailReason(type as NotificationType)), `${type}: the mail does not say why it came`);
        if (notice.event !== 'none') assert.ok(html.includes(FIXTURE_DATE), `${type}: the rendered mail has no date`);
        const namesEvent = html.includes('Ana &amp; Ben');
        assert.equal(namesEvent, notice.event !== 'none', `${type}: the rendered mail ${namesEvent ? 'names' : 'does not name'} the event`);
        rendered += 1;
      }
    }
  }
  console.log(`# emails rendered: ${rendered}`);
  assert.ok(rendered >= 40, `only ${rendered} emails rendered`);
});

test('4b · the rows are honest about what is not known', () => {
  // No date yet: said, never blank and never today's date.
  const undated = coupleSupplierEventSections('payment_confirmed', { display_name: 'Ana & Ben', event_date: null, event_date_precision: null });
  assert.deepEqual(undated[0]!.rows, [
    { label: 'Event', value: 'Ana & Ben' },
    { label: 'Date', value: NOTICE_DATE_NOT_SET },
  ]);
  // A month-only date is not promoted to a day.
  const month = coupleSupplierEventSections('payment_confirmed', { display_name: null, event_date: '2027-08-01', event_date_precision: 'month' });
  assert.deepEqual(month[0]!.rows, [{ label: 'Date', value: 'August 2027' }]);
  // A type that is not one of these notices, or is app-only, adds nothing.
  assert.deepEqual(coupleSupplierEventSections('rsvp_received', FIXTURE), []);
  assert.deepEqual(coupleSupplierEventSections('schedule_suggestion', FIXTURE), []);
  // A notice told in the app only has no email to put rows in.
  for (const t of ['vendor_inquiry_received', 'payment_logged', 'review_request'] as const) {
    assert.deepEqual(coupleSupplierEventSections(t, FIXTURE), [], `${t} is app-only and must add no email rows`);
  }
});

/* ═══ 5 · AN UNSENT EMAIL IS WRITTEN DOWN, AND THE MAIL IS BUILT FROM THESE ══ */

test('5 · the emitter builds the mail from the notice\'s own link and event, and records every exit without a send', () => {
  const emitAt = EMIT.indexOf('export async function emitNotification(');
  const mailAt = EMIT.indexOf('export async function sendNoticeEmail(');
  assert.ok(emitAt > -1, 'emitNotification not found');
  assert.ok(mailAt > -1, 'sendNoticeEmail (the one way a notice becomes an email) not found');
  const fn = EMIT.slice(emitAt, EMIT.indexOf('\nexport ', emitAt + 1));
  // 📧 The email itself is built in ONE function (`sendNoticeEmail`), shared with /api/notify for a bell row the database
  // wrote (Articles "Email me too"). Everything below is asserted on that one body.
  const mail = EMIT.slice(mailAt, EMIT.indexOf('\nasync function ', mailAt + 1));
  assert.ok(fn.length > 2000, 'emitNotification not found');
  assert.ok(mail.length > 2000, 'sendNoticeEmail not found');

  // The button is the in-app notice's own link — one field, both channels.
  assert.match(mail, /const link = relatedUrl \? `\$\{appUrl\}\$\{relatedUrl\}` : appUrl;/, 'the email link is no longer built from relatedUrl');
  assert.match(mail, /ctaHref: link,/, 'the button no longer opens the notice\'s own link');
  // The event rows come from the declaration, unless the caller built its own.
  assert.match(mail, /args\.email \?\? \(await coupleSupplierEventParts\(admin, type, eventId\)\)/, 'the event rows are not added to the mail');
  assert.match(EMIT, /sections: coupleSupplierEventSections\(type, data\)/, 'the rows are not built by the declared rule');

  // The gate is the TYPE (and, since 2026-11-15, the AUDIENCE: a notice for the admins stays in the app — never a
  // couple's or a supplier's). With the configuration check in front of it, an unconfigured mailer skipped the block
  // and wrote nothing anywhere.
  const GATE = 'if (EMAIL_ENABLED_TYPES.has(type) && !isAdminNotice(args) && args.inAppOnly !== true) {';
  assert.ok(fn.includes(`\n  ${GATE}`), 'the email block is not gated on the allowlist (and the admin audience) alone');
  const gated = fn.slice(fn.indexOf(GATE), fn.indexOf('isAnyPushConfigured()'));
  assert.equal(gated.split('await sendNoticeEmail(').length - 1, 1, 'the gate must hand the notice to the one email sender, once');
  assert.equal(fn.split('sendNoticeEmail(').length - 1, 1, 'emitNotification reaches the email sender outside its gate');
  assert.doesNotMatch(fn + mail, /isEmailConfigured\(\)/, 'the emitter checks configuration before sendEmail — an unconfigured send is skipped unrecorded again');

  // Three exits without a send, three rows: recipient unreadable, no address, threw.
  const records = mail.split('await recordDelivery(').length - 1;
  console.log(`# recordDelivery calls in the email block: ${records}`);
  assert.equal(records, 3, 'an exit from the email block stopped recording why no email went');
  const caught = mail.slice(mail.lastIndexOf('} catch (e) {'));
  assert.match(caught, /await recordDelivery\(/, 'the catch around the send is silent again');
  // And the one path that DOES send still goes through the logged sender.
  assert.equal(mail.split('await sendEmail(').length - 1, 1, 'the email block must send through sendEmail exactly once');

  // sendEmail is what writes `not_configured` — the reason removing the gate is enough.
  const email = code('lib/email.ts');
  assert.match(email, /result\.reason === 'not_configured' \? 'not_configured' : 'send_failed'/, 'sendEmail no longer records an unconfigured send');
});

/* ═══ 6 · A REQUEST THAT LAPSES IS TOLD FROM EVERY DOOR, IN ONE SENTENCE ════ */

/** The body of one exported function, comments stripped. */
function functionBody(rel: string, name: string): string {
  const src = code(rel);
  const at = src.indexOf(`export async function ${name}(`);
  assert.ok(at > -1, `${name} is gone from ${rel} — was it renamed?`);
  const next = src.indexOf('\nexport ', at + 1);
  return src.slice(at, next === -1 ? undefined : next);
}

test('6 · a booking request that lapses tells the couple from all three doors — the sweep, the late yes, the late no', () => {
  // ONE place holds the words. A second emit site is a second sentence, and a
  // second chance to forget a door.
  const emitters = sitesOf('lock_request_expired').map((s) => s.file);
  assert.deepEqual(emitters, ['lib/lock-request-notices.server.ts'], 'the expired notice is written in more than one place');

  const CLIENTS = 'app/vendor-dashboard/clients/[eventId]/actions.ts';
  for (const door of ['vendorAgreeToLock', 'vendorDeclineLock']) {
    const body = functionBody(CLIENTS, door);
    // Told on `expired` — the answer only the call that FLIPS the row gets —
    // and on nothing else: `not_pending` is what every later press answers,
    // and telling on that would repeat the notice on every tap.
    const tells = [...body.matchAll(/if \(([^)]*)\) \{\s*try \{\s*await tellCoupleLockRequestExpired\(/g)].map((m) => m[1]!);
    console.log(`# ${door}: tells the couple when → ${JSON.stringify(tells)}`);
    assert.deepEqual(
      tells,
      ["!error && env.status === 'expired' && eventId"],
      `${door} must tell the couple exactly when the function answers 'expired'`,
    );
  }
  // The sweep still tells, through the same function, once per row it returns.
  const sweep = functionBody('lib/lock-request-expiry.ts', 'runLockRequestExpirySweep');
  assert.equal(sweep.split('await tellCoupleLockRequestExpired(').length - 1, 1, 'the sweep no longer tells the couple');
  assert.ok(
    sweep.indexOf('await tellCoupleLockRequestExpired(') > sweep.indexOf("admin.rpc('expire_stale_lock_requests'"),
    'the sweep must tell only the rows expire_stale_lock_requests returned',
  );
});

/* ═══ 7 · A REQUEST TAKEN AWAY IS TOLD FROM BOTH DOORS ══════════════════════ */

test('7 · a pending booking request that is taken away tells the supplier — Withdraw, and ✕ Remove', () => {
  const emitters = sitesOf('lock_request_withdrawn').map((s) => s.file);
  assert.deepEqual(emitters, ['lib/lock-request-notices.server.ts'], 'the withdrawn notice is written in more than one place');

  const ACTIONS = 'app/dashboard/[eventId]/vendors/actions.ts';
  const withdraw = functionBody(ACTIONS, 'withdrawVendorLockRequest');
  assert.equal(withdraw.split('await tellSupplierLockRequestWithdrawn(').length - 1, 1, 'Withdraw no longer tells the supplier');

  const remove = functionBody(ACTIONS, 'deleteVendor');
  const read = remove.indexOf(".select('category, status, marketplace_vendor_id, lock_request_state')");
  const del = remove.indexOf('.delete()');
  const tell = remove.indexOf('await tellSupplierLockRequestWithdrawn(');
  console.log(`# deleteVendor: read@${read} delete@${del} tell@${tell}`);
  // The request lives ON the row being deleted, so it has to be read first…
  assert.ok(read > -1 && read < del, 'deleteVendor must read the request off the row BEFORE deleting it');
  // …and the supplier is told only once the removal has really happened.
  assert.ok(tell > del, 'deleteVendor must tell the supplier after the row is gone, not before');
  // Told when a request was waiting — by the shared derivation, never the raw column.
  assert.match(
    remove,
    /const tookAnAskAway =\s*lockRequestStateOf\([\s\S]{0,200}?\) === 'requested';/,
    'deleteVendor must decide "a request was waiting" with lockRequestStateOf',
  );
  assert.match(remove, /if \(tookAnAskAway && removed\?\.marketplace_vendor_id\) \{\s*try \{\s*await tellSupplierLockRequestWithdrawn\(/, 'the notice is no longer tied to a waiting request');
});

/* ═══ 8 · A CHANGE IN WHAT IS OWED HAS ITS OWN TYPE, AND THE ROW'S FIGURE ═══ */

test('8 · the four change-order notices left the in-app-only register, and the other six stayed', () => {
  const COUPLE = 'app/dashboard/[eventId]/vendors/actions.ts';
  const SUPPLIER = 'app/vendor-dashboard/clients/[eventId]/actions.ts';
  const doors: Array<[string, string, string]> = [
    [COUPLE, 'raiseChangeOrder', 'change_order_proposed'],
    [COUPLE, 'respondChangeOrder', 'change_order_answered'],
    // The shop's one way in: "Propose a change" and a change in the guest count both raise it.
    ['lib/shop-change-order.server.ts', 'raiseShopChangeOrder', 'change_order_proposed'],
    [SUPPLIER, 'vendorRespondChangeOrder', 'change_order_answered'],
  ];
  for (const [file, fn, type] of doors) {
    const body = functionBody(file, fn);
    const at = fn === 'raiseShopChangeOrder' ? `type: c.guestCount === undefined ? '${type}' : 'pax_surcharge_changed'` : `type: '${type}'`;
    assert.equal(body.split(at).length - 1, 1, `${fn} must emit ${type} exactly once`);
    assert.ok(!body.includes("type: 'schedule_suggestion'"), `${fn} still sends a money change on the in-app-only schedule register`);
    // The figure comes off the row — read back after a raise, selected on an answer.
    assert.match(
      body,
      type === 'change_order_proposed' ? /await readChangeOrderJustRaised\(/ : /\.select\('[a-z_, ]*delta_amount_php'\)/,
      `${fn} no longer reads the figure off vendor_change_orders`,
    );
    // …and never off the form: the typed amount must not reach the notice.
    const notice = body.slice(body.indexOf('changeOrder'));
    assert.doesNotMatch(notice, /\b(delta|magnitude)\b/, `${fn} passes the typed amount into the notice`);
  }
  // The other six are untouched (plus the supplier-times notice, 2026-11-16): still the generic type.
  const rest = sitesOf('schedule_suggestion');
  console.log(`# schedule_suggestion sites left: ${rest.length} (${[...new Set(rest.map((s) => s.file))].join(', ')})`);
  // 7 since 2026-11-16: `notifySupplierTimes` (lib/schedule-request-notify.server.ts) — a supplier set/changed their own
  // times or pressed Confirm my times, told to the hosts IN THE APP ONLY by owner ruling (DECISION_LOG 16 Nov
  // "SCHEDULE MODEL", rule 3), which is exactly what this register is.
  assert.equal(rest.length, 7, 'a schedule/meeting/handover notice moved or a new one appeared — schedule_suggestion had seven sites (six + the supplier-times notice)');
  // The four, and a line the couple took out of a booked package (`removeItemFromPackage`): a change in what is owed.
  assert.equal(sitesOf('change_order_proposed').length + sitesOf('change_order_answered').length, 5);
});

/* ═══ 9 · A RELEASED SUPPLIER READS THE OWNER'S APPROVED SENTENCE ═══════════ */

test('9 · the "released" notice says the approved 2026-09-22 sentence, read from its one home', async () => {
  const { closingCopy } = await import('./thread-closing-copy');
  // The sentence the owner approved for a supplier whose couple booked another.
  const approved = closingCopy({ inquiry_status: 'displaced' }, 'vendor', { counterpartyLabel: '' }).sentence;
  assert.equal(approved, 'Released — the couple booked another supplier. Nothing you need to do.');

  const fn = functionBody('app/dashboard/[eventId]/vendors/actions.ts', 'finalizeVendor');
  const at = fn.indexOf("type: 'inquiry_displaced'");
  assert.ok(at > -1, 'the released notice is gone from finalizeVendor');
  const call = fn.slice(fn.lastIndexOf('emitShopNotice({', at), fn.indexOf('});', at));
  // Its body is the module's sentence — a variable, never a second copy of the words.
  assert.match(call, /body: released,/, 'the released notice types its own words');
  assert.match(
    fn,
    /const released = closingCopy\(\{ inquiry_status: 'displaced' \}, 'vendor', \{\s*counterpartyLabel: '',\s*\}\)\.sentence;/,
    'the released notice no longer reads the approved sentence from thread-closing-copy',
  );
  // The words live in ONE file.
  assert.ok(!code('app/dashboard/[eventId]/vendors/actions.ts').includes('booked another supplier'), 'the approved sentence was retyped in the actions file');
  // A promise the app does not keep: nothing tells a supplier a thread reopened.
  assert.doesNotMatch(fn, /let you know if it reopens/, 'the notice promises a reopening notice that does not exist');
  // And it stays in the app.
  assert.equal(NOTICES.inquiry_displaced?.reach, 'app_only');
});

test('3b · every notice link a lib/routes.ts builder builds is a screen in lib/ugat/screens.generated.json', () => {
  const built = SITES.flatMap((site) => site.built.map((url) => ({ file: site.file, url })));
  // Non-vacuity: the chat's payment and guest-count notices are built through the builders (A6-08).
  assert.ok(built.length >= 4, `only ${built.length} builder-built notice links were read`);
  for (const { file, url } of built) {
    assert.ok(routeExists(url), `${file}: a notice links to ${url}, which no screen in the generated map is`);
  }
});
