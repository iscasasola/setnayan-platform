/**
 * RENDER GUARDS — the second batch of the owner's live iPhone test (2026-10-02/03),
 * checked on what the components actually DRAW, not on their source text.
 *
 *   ⑥ The card's Reply dropdown did not stick (every FormPick posted its old value).
 *   ⑦ A swiped Delete came back silently; delete is now allowed in any reply
 *      state, behind ONE in-page warning, from the card, the swipe and the bar.
 *   ⑧ Home's "coming / no reply" read differently from the Guests list?
 *   ⑨ The guest's mobile was buried in a closed row.
 *   ⑩ "The card inside a frame inside the popup" — three nested frames.
 *   ⑪ The card's header scrolls away; the × is an oval.
 *   ⑫ The Guests page top: uneven gaps, a floating Finalize button.
 *
 * 🛡 Sabotaged once (see the PR): putting `rounded-2xl border` back on the
 * ticket section turns ⑩ red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { computeGuestStats, fetchGuestsByEventMeasured, type GuestRow } from '@/lib/guests';

(globalThis as unknown as { React: unknown }).React = React;

// `server-only` / `client-only` resolve to an empty module, as in home-numbers-move.test.ts.
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_live_iphone__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (...p: string[]) => stripComments(readFileSync(join(HERE, ...p), 'utf8'));

const ROUTER = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };

function guest(over: Partial<GuestRow> = {}): GuestRow {
  return {
    guest_id: 'g-ana',
    event_id: 'e1',
    first_name: 'Ana',
    last_name: 'Cruz',
    role: 'guest',
    side: 'both',
    rsvp_status: 'attending',
    group_category: 'other',
    meal_preference: 'no_preference',
    invited_to_blocks: [],
    custom_tags: [],
    extra_roles: [],
    qr_token: 'tok',
    mobile: '0917 555 0101',
    entry_source: 'host_seeded',
    ...over,
  } as unknown as GuestRow;
}

async function paintCard(over: Partial<GuestRow> = {}, opts: { withMenu?: boolean } = {}): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { GuestCardBody } = await import('./_components/guest-card-body');
  const { GuestDeleteControl, GuestMoreMenu } = await import('./_components/guest-ticket-parts');
  const { ToastProvider } = await import('@/app/_components/toast/toast-provider');
  const g = guest(over);
  const data = {
    guest: g,
    isCouple: g.role === 'bride' || g.role === 'groom',
    hasSides: false,
    availableRoles: ['guest'],
    groupOptions: ['other'],
    isIncWedding: false,
    showTeaCeremony: false,
    plusOneLines: [],
    plusOneGuestId: null,
    initialInvited: [],
    seatedAt: null,
    customGroups: [],
    recordedAt: null,
    access: null,
    canManageAccess: true,
    offersThisIsMe: false,
    nameLinked: false,
    linkedAccount: null,
    profileName: null,
    roleNames: {},
    tables: [],
    seatTableId: null,
    groupChoices: { options: [], memberIds: [] },
  };
  const card = React.createElement(GuestCardBody as unknown as React.FC<Record<string, unknown>>, {
    eventId: 'e1',
    data,
    invitationBase: 'https://www.setnayan.com/ana-and-ben',
    photoDisplayUrl: null,
    variant: 'panel',
    headerShown: true,
    returnTo: '/dashboard/e1/guests',
    errorMessage: null,
    inviteFlash: null,
    ...(opts.withMenu ? { MoreMenu: GuestMoreMenu, DeleteControl: GuestDeleteControl } : {}),
  });
  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: ROUTER as never },
      React.createElement(ToastProvider as React.FC<{ children: React.ReactNode }>, null, card),
    ),
  );
}

/** Opening tags whose class draws a FULL frame: a rounded box with a border on every side. */
function framedContainers(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<(div|section|aside|article|fieldset)\b[^>]*\bclass="([^"]*)"/g)) {
    const cls = ` ${m[2]} `;
    const rounded = /\srounded-(?:md|lg|xl|2xl|3xl)\s/.test(cls);
    const fullBorder = /\sborder\s/.test(cls);
    if (rounded && fullBorder) out.push(m[0]);
  }
  return out;
}

// ── ⑥ the card's dropdowns post what was picked ─────────────────────────────
test('⑥ every card dropdown posts its PICKED value — the hidden input is driven by state, not defaultValue', () => {
  // On a hidden input the default IS the value, and React re-applies
  // `defaultValue` on every re-render (react-dom `updateInput` →
  // `setDefaultValue`), so the re-render a pick causes put the server's old
  // answer back before the autosave read the form: Reply "No reply" saved as
  // "Attending" with `updated_at` moving. Driven by `current`, the re-render
  // writes the pick.
  const fields = read('_components', 'card-fields.tsx');
  const pick = fields.slice(fields.indexOf('export function FormPick('));
  const hidden = pick.match(/<input\b[^>]*type="hidden"[^>]*data-form-pick=""[^>]*\/>/);
  assert.ok(hidden, 'FormPick lost its hidden input');
  assert.match(hidden[0], /\bvalue=\{current\}/, 'the hidden input is not driven by the picked value');
  assert.doesNotMatch(hidden[0], /defaultValue=/, 'defaultValue on a hidden input resets the pick on every re-render');
  assert.match(pick, /setCurrent\(next\)/, 'a pick no longer moves the state the input reads');
});

test('⑥ the card renders its Reply as the guest’s current answer, inside the autosaving form', async () => {
  const html = await paintCard({ rsvp_status: 'pending' });
  const form = html.slice(html.indexOf('<form'), html.lastIndexOf('</form>'));
  assert.match(form, /<input[^>]*name="rsvp_status"[^>]*value="pending"|<input[^>]*value="pending"[^>]*name="rsvp_status"/, 'the Reply posts something other than the answer on file');
});

// ── ⑦ delete, any reply, one warning ────────────────────────────────────────
test('⑦ the warning names what goes with them, in page — Delete and Cancel', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { DeleteGuestWarning, deleteWarningText } = await import('./_components/guest-delete');
  const html = renderToStaticMarkup(
    React.createElement(DeleteGuestWarning, { titleId: 't', names: ['Ana Cruz'], onConfirm() {}, onClose() {} }),
  );
  assert.match(html, /Delete Ana Cruz\?/);
  assert.match(html, /Their reply and answers, seat, \+1, song request and the link to their account go with them\./);
  assert.match(html, /data-guest-delete-confirm=""[\s\S]*?<span class="lbl">Delete<\/span>/);
  assert.match(html, />Cancel</);
  assert.equal(deleteWarningText(['A', 'B', 'C']).title, 'Delete 3 guests?', 'the selection does not get ONE warning for all of them');
  const refused = renderToStaticMarkup(
    React.createElement(DeleteGuestWarning, { titleId: 't', names: ['Ana Cruz'], error: 'Nope.', onConfirm() {}, onClose() {} }),
  );
  assert.match(refused, /role="alert"[^>]*>Nope\.</, 'a refused delete is not said where the host pressed Delete');
});

/* RE-AIMED 2026-10-23: Delete left the ⋯ for the card's own last group (owner's groups) — the same flow, one place. */
test('⑦ an ACCEPTED guest’s card offers Delete in its Delete group; the couple’s does not', async () => {
  // RE-AIMED 2026-10-26: the group is "Reset · Delete" — Delete (and Reset) for a guest, neither for the couple.
  const accepted = await paintCard({ rsvp_status: 'attending' }, { withMenu: true });
  // The button leads with its icon, so an <svg> may sit before the words (and the words in the button's label).
  /* RE-AIMED 2026-11-20 (the approved drawing `guests_redesign_2026-11-20_fable.html` § 3): Reset and Delete are ONE dropdown —
     "Reset or delete ⓘ · Choose ▾" — the last row of More. Its two lines (Reset first) are not in a static render, so they are
     read from the control; that a guest has it and the couple has not is still read off the drawn card. */
  assert.match(accepted, /data-guest-reset-or-delete="">\s*<button[^>]*aria-label="Reset or delete [^"]*: Choose"[^>]*aria-haspopup="listbox"/, 'an attending guest’s card has no Reset or delete');
  assert.ok(accepted.indexOf('data-guest-reset-or-delete=""') > accepted.indexOf('>Access<'), 'Reset or delete is not the card’s last row');
  assert.ok(accepted.indexOf('data-guest-reset-or-delete=""') > accepted.indexOf('data-fold="card-more"'), 'Reset or delete is not inside More');
  const couple = await paintCard({ role: 'bride', rsvp_status: 'attending' }, { withMenu: true });
  assert.doesNotMatch(couple, /data-guest-delete=""|data-guest-reset-or-delete=""|data-guest-delete-control=""/, 'the couple’s card offers a Delete or a Reset that can only fail');
  const control = read('_components', 'guest-ticket-parts.tsx');
  const options = control.slice(control.indexOf('const RESET_OR_DELETE'), control.indexOf('export function GuestDeleteControl('));
  assert.ok(options.indexOf("label: 'Reset'") > 0 && options.indexOf("label: 'Delete guest'") > options.indexOf("label: 'Reset'"), 'Reset is not first, or Delete guest is gone');
  assert.match(control, /onPick=\{\(k\) => \(k === 'reset' \? setConfirmReset\(true\) : setConfirmDelete\(true\)\)\}/, 'a pick does not ask first');
});

test('⑦ the list and the card both go through the one warning and the one delete with Undo', () => {
  const screen = read('_components', 'guests-screen.tsx');
  assert.match(screen, /<DeleteGuestSheet\b/, 'the list deletes without the warning');
  const del = read('_components', 'guest-delete.tsx');
  const hook = del.slice(del.indexOf('export function useGuestRemoval('), del.indexOf('export function DeleteGuestSheet('));
  assert.match(hook, /pushUndo\(/, 'a delete with no Undo');
  assert.match(hook, /restoreDeletedGuests\(/, 'Undo does not restore the guest');
  assert.match(hook, /if \(!result\.ok\)[\s\S]{0,200}guestToast\.error\(said\)[\s\S]{0,40}return said/, 'a refusal is swallowed again');
  const action = read('groups-actions.ts');
  const fn = action.slice(action.indexOf('export async function bulkSoftDeleteGuestsForUndo('), action.indexOf('export async function restoreDeletedGuests('));
  assert.match(fn, /\.in\('plus_one_of_guest_id'/, 'their +1 stays behind although the warning says it goes with them');
});

// ── ⑧ Home and the Guests list count the same rows ─────────────────────────
type Row = Record<string, unknown>;
function fakeSupabase(rows: Row[]) {
  return {
    from() {
      const filters: ((r: Row) => boolean)[] = [];
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? false) === v), q),
        neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), q),
        is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), q),
        order: () => q,
        range: () => q,
        then: (ok: (x: { data: Row[]; error: null; count: number }) => unknown) => {
          const data = rows.filter((r) => filters.every((f) => f(r)));
          return ok({ data, error: null, count: data.length });
        },
      };
      return q;
    },
  };
}

test('⑧ Home’s "coming / no reply" and the Guests list count the SAME rows — and move together', async () => {
  const live = (over: Row): Row => ({ ...guest(), deleted_at: null, passed_away: false, ...over });
  const rows: Row[] = [
    live({ guest_id: 'bride', role: 'bride', rsvp_status: 'attending' }),
    live({ guest_id: 'groom', role: 'groom', rsvp_status: 'attending' }),
    live({ guest_id: 'a', rsvp_status: 'attending' }),
    live({ guest_id: 'p', rsvp_status: 'pending' }),
    live({ guest_id: 'req', rsvp_status: 'attending', entry_source: 'self_added_unlisted' }),
    live({ guest_id: 'rip', rsvp_status: 'pending', passed_away: true }),
    live({ guest_id: 'gone', rsvp_status: 'attending', deleted_at: '2026-10-02T00:00:00Z' }),
    // 🧍 A role holder someone stands in for (owner 2026-10-27): the Guests list LISTS her (one row with her proxy, 'a'),
    // Home never reads her — and neither counts her twice: "not having 2 guests but 1".
    live({ guest_id: 'ninang', role: 'principal_sponsor_ninang', rsvp_status: 'pending', represented_by_guest_id: 'a' }),
  ];
  const counts = async (opts: Parameters<typeof fetchGuestsByEventMeasured>[2]) => {
    const r = await fetchGuestsByEventMeasured(fakeSupabase(rows) as never, 'e1', opts);
    const s = computeGuestStats(r.rows);
    // The read carries its own counts (root-map waves 2+3) — they must be these.
    assert.deepEqual(r.stats, s, 'the read\'s own stats are not computeGuestStats of its rows');
    return { coming: s.attending, noReply: s.pending };
  };
  // Home reads the accepted living list; the Guests list reads everything it draws.
  const home = await counts(undefined);
  const list = await counts({ includeRequests: true, includePassedAway: true, includeRepresented: true });
  assert.deepEqual(home, list, 'Home and the Guests list disagree about the same event');
  // The basis: the couple counts, a request does not until kept, a deleted row never.
  assert.deepEqual(home, { coming: 3, noReply: 1 });
  // Move the input → the output moves, on both.
  (rows[3] as Row).rsvp_status = 'attending';
  (rows[4] as Row).entry_source = 'host_seeded';
  assert.deepEqual(await counts(undefined), { coming: 5, noReply: 0 });
  assert.deepEqual(await counts({ includeRequests: true, includePassedAway: true, includeRepresented: true }), { coming: 5, noReply: 0 });
  // …and both pages really run this chain.
  // Home = the page + the event's one Today reader (`lib/event-today-read.server.ts`), whose reads it awaits.
  const homePage =
    stripComments(readFileSync(join(HERE, '..', 'page.tsx'), 'utf8')) +
    stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'lib', 'event-today-read.server.ts'), 'utf8'));
  // Since root-map waves 2+3 both pages take the counts the read worked out ONCE
  // (`MeasuredGuests.stats` = computeGuestStats(rows), lib/guests.ts) — never a second count.
  assert.match(homePage, /fetchGuestsByEventMeasured\(supabase, eventId\)/);
  assert.match(homePage, /stats: guestStats \}/);
  const guestsPage = read('page.tsx');
  // (+ `includeRepresented` since 2026-10-27: the List draws a represented role holder as ONE row with her proxy.)
  assert.match(guestsPage, /fetchGuestsByEventMeasured\(supabase, eventId, \{ includeRequests: true, includePassedAway: true, includeRepresented: true \}\)/);
  assert.match(guestsPage, /const stats = guestsRead\.stats;/);
  assert.match(stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'lib', 'guests.ts'), 'utf8')), /return \{ rows, measured: true, stats: computeGuestStats\(rows\) \};/);
});

// ── ⑨ the mobile up front ───────────────────────────────────────────────────
test('⑨ the guest’s mobile is in the card’s first (open) section, not a closed row', async () => {
  const html = await paintCard();
  const first = html.slice(html.indexOf('data-guest-card-name=""'), html.indexOf('</section>', html.indexOf('data-guest-card-name=""')));
  assert.match(first, /name="mobile"[^>]*value="0917 555 0101"|value="0917 555 0101"[^>]*name="mobile"/, 'the mobile is not in the first section');
  /* The card's typed row (one kit since 2026-10-24) is a closed row until it is tapped — its box (and the keypad) exists
     only then, so the keypad is read where it is decided: the mobile is a `tel` field, and the row opens a `tel` keypad. */
  const card = read('_components', 'guest-card-body.tsx');
  assert.match(card, /<K\.Field id="mobile" label="Mobile" type="tel"/, 'the mobile is not a phone-number field');
  const rows = read('_components', 'guest-card-rows.tsx');
  assert.match(rows, /inputMode=\{type === 'tel' \? 'tel' :/, 'the mobile box does not bring up the phone keypad');
  assert.equal((html.match(/name="mobile"/g) ?? []).length, 1, 'the mobile is drawn twice');
});

// ── ⑩ no frame inside the frame; no explainer captions ──────────────────────
test('⑩ the card draws NO framed box — the panel is the only frame', async () => {
  const html = await paintCard({}, { withMenu: true });
  const frames = framedContainers(html.replace(/<div[^>]*role="menu"[\s\S]*?<\/div>/, ''));
  assert.deepEqual(frames, [], `the card draws a frame inside its panel:\n${frames.join('\n')}`);
  assert.doesNotMatch(html, /saves as you type/, 'the "saves as you type" caption is back');
  assert.doesNotMatch(html, /Tags are set from the fields above/, 'the Tags explainer caption is back');
});

test('⑩ inside the sheet the panel is plain content — no rail width, border or padding of its own', () => {
  const css = readFileSync(join(WEB, 'app', 'globals.css'), 'utf8');
  const rule = css.match(/\.sn-inspector-sheet \.sn-inspector-panel \{([^}]*)\}/)?.[1] ?? '';
  for (const decl of [/width:\s*auto/, /max-width:\s*100%/, /padding:\s*0/, /border:\s*0/, /box-shadow:\s*none/]) {
    assert.match(rule, decl, `the panel inside the sheet keeps a frame: missing ${decl}`);
  }
  // From the couple dashboard's tablet line (701) the card is the system's 440 panel (owner 2026-10-19).
  assert.match(css, /@media \(min-width: 701px\) \{\s*\.sn-inspector-sheet \{ left: auto; width: min\(27\.5rem/, 'from a tablet up the sheet is the whole window again');
});

// ── ⑪ the header stays; the × is round ──────────────────────────────────────
test('⑪ the card’s header is sticky (below the safe area), and its × is a circle', async () => {
  const css = readFileSync(join(WEB, 'app', 'globals.css'), 'utf8');
  const sticky = css.match(/\.sn-inspector-sheet \.sn-inspector-head \{\s*position: sticky;([^}]*)\}/);
  assert.ok(sticky, 'the card header scrolls away with the body');
  assert.match(sticky[1] ?? '', /top:\s*env\(safe-area-inset-top,\s*0px\)/, 'the sticky header sits under the phone’s status bar');
  assert.match(css, /\.sn-inspector-sheet \.sn-inspector-head\[data-scrolled='true'\] \{ border-bottom-color/, 'the divider is not tied to scrolling');
  const close = css.match(/\.sn-inspector-close \{([^}]*)\}/)?.[1] ?? '';
  const w = close.match(/\bwidth:\s*(\d+)px/)?.[1];
  const h = close.match(/\bheight:\s*(\d+)px/)?.[1];
  assert.ok(w && h && w === h, `the × is ${w} × ${h} — an oval`);
  assert.ok(Number(w) >= 44, 'the × is under the 44 px touch minimum');
  assert.match(close, /min-height:\s*0/, 'the base 44 px min-height can stretch the × into an oval again');

  const { renderToStaticMarkup } = await import('react-dom/server');
  const { InspectorColumn } = await import('@/app/_components/inspector/inspector-column');
  const html = renderToStaticMarkup(
    React.createElement(
      InspectorColumn as unknown as React.FC<Record<string, unknown>>,
      { eyebrow: 'Guest', title: 'Ana Cruz', badge: '✓ Attending', swapKey: 'g' },
      'body',
    ),
  );
  const head = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  for (const bit of ['Guest', 'Ana Cruz', '✓ Attending', 'Close details']) {
    assert.ok(head.includes(bit), `the sticky header is missing "${bit}"`);
  }
  assert.match(head, /data-scrolled="false"/, 'the header starts with its divider showing');
});

// ── ⑫ one spacing scale under the title ─────────────────────────────────────
test('⑫ every block under the title is one flex column with ONE gap — no per-block margins', async () => {
  const page = read('page.tsx');
  const open = page.indexOf('data-guests-blocks=""');
  assert.ok(open > 0, 'the blocks under the title are not one group');
  const tag = page.slice(page.lastIndexOf('<div', open), page.indexOf('>', open));
  assert.match(tag, /flex min-w-0 flex-col gap-4/, 'the blocks are not spaced by one gap');
  const blocks = page.slice(open, page.indexOf('<AddGuestSheet'));
  // ⤷ Maker PR 4f: the requests row and the head moved into GuestsScreen.
  // ⤷ 2026-10-07: the finalize row moved into Setup (PR 4d) — not a block here.
  for (const piece of ['{guestsScreen}']) {
    assert.ok(blocks.includes(piece), `${piece} is not one of the evenly spaced blocks`);
  }
  assert.match(page, /className="sn-col max-w-none flex flex-col gap-6" data-roster-full-width=""/, 'the title row has no step after it');
  assert.doesNotMatch(page.slice(page.indexOf('data-roster-full-width'), open), /space-y-/, 'per-element margins are back above the blocks');

  // ⤷ 2026-10-07: the finalize row left the page for Setup (PR 4d), and its
  // old component was deleted — nothing of it may come back above the list.
  assert.doesNotMatch(page, /FinalizeGuestListControl|data-guest-list-finalize/, 'the finalize row is back on the List');
});

// ── ⑬ the row's ⋯ opens where it can be seen ────────────────────────────────
/* RE-AIMED 2026-11-20 (the approved drawing `guests_redesign_2026-11-20_fable.html` § 3): there is no ⋯ list any more — NFC ·
   New QR · Unlink are labelled buttons inside the opened ticket. The defect this held (RAGE_TAP "More for …": a list opened,
   invisibly, inside a row that clips) cannot come back the same way; what is held now is where the buttons ARE drawn: in the
   ticket's view, which is the house pop-up on the page itself (`GuestPopup` portals to <body>), never in a clipped row. */
test('⑬ the ticket’s buttons are drawn in the opened ticket — a pop-up on the page, never clipped inside a row', () => {
  const menu = read('_components', 'guest-ticket-parts.tsx');
  const thumb = menu.slice(menu.indexOf('export function GuestTicketThumb('), menu.indexOf('export function GuestMoreMenu('));
  const view = thumb.slice(thumb.indexOf('<GuestPopup'), thumb.indexOf('</GuestPopup>'));
  assert.match(view, /data-guest-ticket-tools="">\s*\{tools\}/, 'the buttons are not inside the opened ticket');
  assert.match(read('_components', 'guest-popup.tsx'), /return createPortal\(/, 'the pop-up is drawn inside its opener again');
  const body = menu.slice(menu.indexOf('export function GuestMoreMenu('), menu.indexOf('export function GuestDeleteControl('));
  assert.doesNotMatch(body, /role="menu"|className="fixed z-\[96\]/, 'a hand-placed list is back');
});
