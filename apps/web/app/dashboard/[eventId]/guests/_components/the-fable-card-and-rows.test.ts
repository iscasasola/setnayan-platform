/**
 * the-fable-card-and-rows.test.ts — the approved Fable designs for the guest
 * card and the Guest list rows, held as rules (owner 2026-09-30, DECISION_LOG
 * "APPROVED — THE FABLE DESIGNS FOR THE GUEST CARD, THE GUEST LIST ROWS AND THE
 * GUEST LANDING PAGE" and "WALKING TOGETHER IS NOT BEING A COUPLE";
 * `Setnayan-specs/prototypes/guest_card_invite_simple_2026-09-30_fable.html`,
 * `guest_card_details_2026-09-30_fable.html`, `guest_list_rows_2026-09-30_fable.html`).
 *
 * Each rule below is a thing the owner ruled that a later edit could quietly
 * undo while every other test stays green.
 *
 * 🛡 Sabotaged once each, all RED (2026-09-30):
 *  · a native <select> put back on the card                    → RED
 *  · the email field shown again on the card                   → RED
 *  · "Maybe" offered to a guest who never said it              → RED
 *  · "walks with" drawn on a row                               → RED
 *  · a +1 left where the sort dropped it (helper returns input)→ RED
 *  · the Groups marker dropped from the card                   → RED
 *  · updateGuest writing groups without the marker             → RED
 *  · the RSVP pill cycling again on a tap                      → RED
 *  · a request drawn as a row between guests                   → RED
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { plusOnesUnderBringers } from '@/lib/plus-ones-under-bringers';
import {
  defaultRosterColumns,
  pickRosterColumn,
  resolveRosterColumns,
  ROSTER_COLUMNS,
  rosterSlotCount,
} from '@/lib/roster-columns';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (...p: string[]) => stripComments(readFileSync(join(HERE, ...p), 'utf8'));
const CARD = read('guest-card-body.tsx');
/** 🪑 The card's Seat (Table · Priority), its own piece since seat plan 2a — drawn with the card's own `K.Pick`. */
const SEAT = read('guest-card-seat.tsx');
const GUESTS_LIB = stripComments(readFileSync(join(HERE, '..', '..', '..', '..', '..', 'lib', 'guests.ts'), 'utf8'));
const PARTS = read('guest-ticket-parts.tsx');
const CELL = read('guest-invite-cell.tsx');
const ROWS = read('guests-screen.tsx');
const PAGE = read('..', 'page.tsx');
const COLS = ['invite', 'rsvp', 'access', 'checkin', 'seat', 'side', 'role', 'groups', 'plus', 'account', 'contact'] as const;

const ACTIONS = stripComments(readFileSync(resolve(HERE, '..', '[guestId]', 'actions.ts'), 'utf8'));

// ── THE CARD ────────────────────────────────────────────────────────────────

/* RE-AIMED 2026-11-20 (the approved drawing `guests_redesign_2026-11-20_fable.html` § 3, "Yes, build it"): the top is the quick
   row (Send invite first — the ONE Invite) and "Their ticket" as one row; NFC · New QR · Unlink are labelled buttons INSIDE the
   opened ticket (`tools={more}`), no longer a ⋯ beside Invite. Everything they do is unchanged, and held below. */
test('card top: ONE Invite (the quick row’s Send invite), the ticket row (tap → full view + Save ticket + its buttons), the status in words — no QR look', () => {
  assert.match(CARD, /<TicketThumb\s+guestId=\{guest\.guest_id\}/, 'the ticket row is gone');
  // THE card (`guest-card.tsx` — the Guest list's panel, the standalone route, the march, the parents) hands in the real
  // ticket view and ⋯ (2026-10-24, one card everywhere).
  assert.match(read('guest-card.tsx'), /TicketThumb=\{GuestTicketThumb\}\s*MoreMenu=\{GuestMoreMenu\}/, 'the card is drawn without its ticket view or ⋯');
  assert.equal((CARD.match(/<SendInvite\b/g) ?? []).length, 1, 'the card draws more than one Invite');
  assert.match(CARD, /tools=\{more\}/, 'NFC · New QR · Unlink are not handed into the opened ticket');
  assert.match(CARD, /<SendInvite[\s\S]*?layout="card"\s+quick=\{quick\}\s+ticket=\{ticketRow\(\)\}/, 'the quick actions and the ticket row are not drawn with the ONE Invite');
  assert.doesNotMatch(CARD, /Customize guest QRs|launch\?tool=details&item=qr|Copy message|Download QR/, 'the old QR tools are back on the card');
  // Inside the opened ticket: Write to NFC · New QR · Unlink account, each with its word; New QR asks first.
  assert.match(PARTS, /<NfcWriteButton url=\{nfcUrl\}/);
  assert.match(PARTS, /Make a new QR for \{guestName\}\?/);
  assert.match(PARTS, /name="new_qr" value="1"/);
  assert.match(ACTIONS, /if \(formData\.get\('new_qr'\) === '1'\) return newGuestQr\(/, 'New QR does not ride the release door');
  // New QR rotates the key ONLY — it must not detach the account (that is Unlink / Take back).
  const nq = ACTIONS.slice(ACTIONS.indexOf('async function newGuestQr('), ACTIONS.indexOf('async function unlinkSeatAccount('));
  assert.match(nq, /rpc\('rotate_guest_qr_token'/);
  assert.doesNotMatch(nq, /person_id|event_members/, 'New QR unlinks the guest');
  assert.match(nq, /setGuestInvitationSent\(eventId, guestId, false\)/, 'the status does not go back to Not sent');
  // The status line says "Not sent · Not linked" / "✓ Sent … · Linked".
  assert.match(CELL, /'Not sent'/);
  assert.match(CELL, /linked \? 'Linked' : 'Not linked'/);
});

test('card body: every choice is ONE shipped PickMenu — never a native select, never a pill row', () => {
  assert.doesNotMatch(CARD, /<select\b|type="radio"/, 'a native select or a radio pill row is back on the card');
  // 🪪 The Title is its own leaf since 2026-10-17 — the pick carries woman or man ("Atty. (Woman)"), posting `name_title`.
  assert.match(CARD, /<K\.Title\s+label="Title"/, 'the Title is not a dropdown on the card');
  /* 👗 2026-10-20 (owner: "the attire depends on the dress code of their role"): attire is no longer a pick — the card SAYS
     what their role's dress code gives them (`K.Fact`), held in lib/the-seat-plan-wears-the-role-dress-code.test.ts. */
  assert.doesNotMatch(CARD, /<K\.Pick\s+name="attire"/, 'the attire pick is back on the card');
  assert.match(CARD, /<K\.Fact\s+field="attire"/, 'the card no longer says what their role dresses them in');
  assert.match(CARD, /<GuestCardSeat\b[^>]*\bPick=\{K\.Pick\}/, 'the card Seat no longer draws with the card kit');
  assert.match(SEAT, /<Pick name="table_id"/, 'table_id is not a dropdown on the card');
  for (const name of ['side', 'rsvp_status', 'plus_one_count', 'meal_preference']) {
    assert.match(CARD, new RegExp(`<K\\.Pick\\s+name="${name}"`), `${name} is not a dropdown on the card`);
    // ⤷ 2026-10-09 (4B): the body names the field; the kit draws it — a FormPick in the Maker's card, a Form row on the Guests pages.
  }
  /* ⤷ 2026-10-20 (owner: "there are 2 groups." · "Roles doesn't need also serves as"): `group_category` + `group_ids` are ONE
     checkmark dropdown (`K.Group`), `role` + `extra_roles` ONE (`K.Roles`) — held in one-group-one-role.test.ts. */
  assert.match(CARD, /<K\.Group\b/, 'the one Group dropdown is not on the card');
  assert.match(CARD, /<K\.Roles\b/, 'the one Role dropdown is not on the card');
  const fields = read('card-fields.tsx');
  assert.match(fields, /<PickMenu\b/, 'FormPick is not the shipped PickMenu');
});

/* RE-AIMED 2026-10-23 — THE OWNER'S GROUPS (prototype `guest_card_groups_and_papic_2026-10-23.html`): the name is no longer
   open above the rows; it is Basic Info, the first group, CLOSED with the mobile in its summary. Every group is one row
   (label · summary · open), in his order, and the read-only Tags line is gone (its words were the eyebrow and the summaries). */
test('card body: the approved groups, in the drawing’s order — every one folds, one open at a time; Tags gone', () => {
  /* RE-AIMED 2026-11-20 (the approved drawing § 3): three groups — About (Name and contact · Role and group · Plus-ones) · For
     the event (Reply · Seat · Photos · Notes · Access) · More (Not counted for · Passed away · Reset or delete). Seat moved up
     before Photos; "Papic" reads "Photos" on every surface (its camera row inside still says Papic where the app may). */
  const ORDER = ['Name and contact', 'Role and group', 'Plus-ones', 'Reply', 'Seat', 'Photos', 'Notes', 'Access', 'More', 'Passed away', 'Delete'];
  // Passed away is no fold — its switch IS its row (`data-card-passed-away`, 2026-10-24); Delete is More's last row.
  const at = ORDER.map((g) =>
    CARD.indexOf(g === 'Passed away' ? 'data-card-passed-away=""' : g === 'Delete' ? '<DeleteControl ' : g === 'More' ? '<K.Fold\n          summary="More"' : `<K.Fold summary="${g}"`),
  );
  ORDER.forEach((g, i) => assert.ok(at[i]! > 0, `the ${g} group is gone`));
  for (let i = 1; i < ORDER.length; i++) assert.ok(at[i]! > at[i - 1]!, `${ORDER[i]} is drawn before ${ORDER[i - 1]}`);
  // RE-AIMED 2026-10-23 (review, owner "Always show them"): while the event's Papic is off, its one line replaces only
  // "Their camera" — INSIDE the Papic group, beside the face switches that always show — never the whole group.
  const door = CARD.indexOf('<K.Door label="Their camera"');
  assert.ok(door > at[5]! && door < at[6]!, 'the "Papic is off" line is not inside the Photos group');
  // Basic Info is CLOSED by default and holds the name and the mobile; RSVP Status opens by itself for the guest's note.
  assert.match(CARD, /<K\.Fold summary="Name and contact" handle="Basic Info" value=\{guest\.mobile\?\.trim\(\) \? basicSummary : null\} emptyValue="Add a mobile" missing=\{!guest\.mobile\?\.trim\(\)\}>/, 'Name and contact opens by itself, or a missing mobile is not said in colour');
  const basic = CARD.slice(at[0]!, at[1]!);
  assert.match(basic, /data-guest-card-name=""/, 'the name is not in Basic Info');
  assert.match(basic, /<K\.Field id="mobile"/, 'the mobile is not in Basic Info');
  assert.match(CARD, /const basicSummary = \[[^\n]*guest\.mobile/, 'the mobile is not Basic Info’s summary');
  assert.match(CARD, /<K\.Fold summary="Reply" handle="RSVP Status" value=\{rsvpSummary\} open=\{Boolean\(guest\.guest_note\?\.trim\(\)\)\}>/);
  assert.match(CARD.slice(at[3]!, at[4]!), /data-guest-own-note=""/, 'the guest’s own note is not in Reply');
  // The two small headings sit right above their groups; More's rows are inside More.
  assert.ok(CARD.indexOf('data-card-group="about"') < at[0]! && CARD.indexOf('data-card-group="event"') > at[2]! && CARD.indexOf('data-card-group="event"') < at[3]!, 'a group heading is not above its group');
  // ONE card, ONE kit (2026-10-24): every row is the shared Fold, one-open-at-a-time (`useOneOpen`) — the hand-drawn
  // exclusive <details> rows (the Maker's "chevron rows") are gone.
  assert.match(read('guest-card-rows.tsx'), /<Fold title=\{summary\}/, 'the card’s rows are not the shared Fold');
  assert.doesNotMatch(CARD, /<details name="guest-card-row"/, 'a hand-drawn row is back on the card');
  assert.doesNotMatch(CARD, /data-guest-card-tags=""|tagWords/, 'the Tags line is back');
});

test('card: RSVP is Coming · No reply · Can’t come — Maybe only for a guest who said it', () => {
  assert.match(CARD, /RSVP_OPTIONS\.filter\(\(v\) => v !== 'maybe' \|\| guest\.rsvp_status === 'maybe'\)/);
  // The words live in lib/guests: the filters and the row picker read RSVP_ROW_WORDS. 22 Nov 2026 (approved drawing v4
  // § 3, "✓ Coming" / Reply "Coming"): the card reads the List's own RSVP_LIST_WORDS, so a row and its card agree.
  assert.match(CARD, /CARD_RSVP_WORDS: Record<RsvpStatus, string> = RSVP_LIST_WORDS/);
  assert.match(GUESTS_LIB, /RSVP_LIST_WORDS: Record<RsvpStatus, string> = \{[^}]*attending: 'Coming'/);
  assert.match(GUESTS_LIB, /RSVP_ROW_WORDS: Record<RsvpStatus, string> = \{[^}]*pending: 'No reply'/);
  assert.match(GUESTS_LIB, /RSVP_ROW_WORDS: Record<RsvpStatus, string> = \{[^}]*declined: 'Not coming'/);
});

test('card: no email anywhere a couple can see — the address is only CARRIED for guests', () => {
  assert.match(CARD, /<input type="hidden" name="email" value=\{guest\.email \?\? ''\} \/>/, 'the email is not carried (every autosave would erase it)');
  assert.doesNotMatch(CARD, /id="email"|label="Email"|Email & mobile/, 'the email is shown on the card again');
  // The one email left is the couple row's own sign-in link (a partner's seat).
  const signIn = CARD.indexOf('data-partner-sign-in=""');
  const coupleBranch = CARD.lastIndexOf('{isCouple ? (', signIn);
  assert.ok(signIn > 0 && coupleBranch > 0 && signIn - coupleBranch < 1200, 'the sign-in email is offered outside the couple rows');
});

test('card: "walks with" is not on the card — the Maker’s Wedding March owns it', () => {
  assert.doesNotMatch(CARD, /walks with|pair_with_guest_id/i);
});

test('card: Groups, Also serves as and Table are written ONLY when the card posted them', () => {
  for (const marker of ['extra_roles_posted', 'groups_posted', 'table_posted']) {
    assert.match(CARD + SEAT, new RegExp(`name="${marker}" value="1"`), `the card no longer marks ${marker}`);
    assert.match(ACTIONS, new RegExp(`formData\\.get\\('${marker}'\\)\\) === '1'`), `updateGuest no longer reads ${marker}`);
  }
  /* RE-AIMED 2026-10-18 (two hosts never overwrite): …and, with a base, only when THIS card changed them. */
  assert.match(ACTIONS, /if \(groupsPosted && \(!merge\.based \|\| merge\.changed\.has\('group_ids'\)\)\) \{\s*await syncCardGroups\(/, 'groups are written without the marker');
  assert.match(ACTIONS, /\.\.\.\(extraRolesPosted \? \{ extra_roles \} : \{\}\)/, 'extra roles are written without the marker');
  assert.match(ACTIONS, /if \(tablePosted && \(!merge\.based \|\| merge\.changed\.has\('table_id'\)\) && !passed_away && effectiveRsvp !== 'declined'\)/, 'a table is set for someone who is not coming');
  // A seat is written only when the table CHANGED (autosave must not reset the chair).
  const seat = ACTIONS.slice(ACTIONS.indexOf('async function syncCardTable('));
  assert.match(seat, /if \(now === tableId\) return \{ ok: true \};/);
});

// ── THE ROWS ────────────────────────────────────────────────────────────────

test('rows: "walks with" and Pair are gone from the list', () => {
  assert.doesNotMatch(ROWS, /walks with|<PartnerLine|pairSelectedGuests|unpairGuestAction|Pair these 2/);
});

test('rows: no two-person row — every person is their own row, name and face', () => {
  // ⚖ Owner 2026-10-01, on the approved rows prototype's merged sponsor row:
  // *"wedding march are not necessarily couples. they are just paired for the
  // march … They have their own plus"*. So the list never merges two people:
  // no pair lookup, no "A & B" name, no two-letter pair avatar, no couple
  // short form — each row's name comes from ONE guest.
  for (const [where, src] of [['guests-screen.tsx', ROWS], ['guests/page.tsx', PAGE]] as const) {
    assert.doesNotMatch(src, /pair_with_guest_id|pairWith|coupleShortName|PairAvatar|` & `|' & '|" & "/, `${where} merges two people into one row`);
  }
});

test('columns: no column twice, Invite leads while anyone is unsent, Check-in only from the day (executed)', () => {
  assert.deepEqual([...ROSTER_COLUMNS], [...COLS], 'the column vocabulary changed');
  const plan = defaultRosterColumns({ anyUnsent: true, checkinOpen: false, hasSides: true });
  assert.equal(plan[0], 'invite');
  assert.equal(plan[1], 'rsvp');
  assert.ok(!plan.includes('checkin'), 'Check-in is offered before the event day');
  const sent = defaultRosterColumns({ anyUnsent: false, checkinOpen: false, hasSides: true });
  assert.deepEqual(sent.slice(0, 2), ['rsvp', 'invite'], 'once everyone is sent, the answers lead');
  const day = defaultRosterColumns({ anyUnsent: true, checkinOpen: true, hasSides: true });
  assert.equal(day[0], 'checkin', 'Check-in does not come forward on the day');
  assert.ok(!defaultRosterColumns({ anyUnsent: true, checkinOpen: false, hasSides: false }).includes('side'), 'a birthday is offered Side');
  // Picking a column already shown SWAPS — never two of one.
  const shown = resolveRosterColumns(null, plan, 4);
  assert.deepEqual(shown, ['invite', 'rsvp', 'access', 'seat']);
  const swapped = pickRosterColumn(shown, 0, 'seat');
  assert.deepEqual(swapped, ['seat', 'rsvp', 'access', 'invite']);
  assert.equal(new Set(swapped).size, swapped.length);
  // A remembered list is cleaned: unknown, unavailable and doubled entries go.
  assert.deepEqual(resolveRosterColumns(['checkin', 'rsvp', 'rsvp', 'nope', 7], plan, 3), ['rsvp', 'invite', 'access']);
  // More width, more slots: about 4 · 6 · 8+.
  assert.equal(rosterSlotCount(960, COLS.length), 4);
  assert.equal(rosterSlotCount(1300, COLS.length), 6);
  assert.ok(rosterSlotCount(1700, COLS.length) >= 8);
  assert.equal(rosterSlotCount(200, COLS.length), 1, 'a squeezed list still shows one column');
});

test('rows: requests are never rows between guests — one door leads to the Requests page', () => {
  assert.doesNotMatch(ROWS, /SelfJoinDesktopRow|MobileSelfJoinCard/);
  // ⤷ Maker PR 4f: the strip was the List's first row (GuestsScreen), `👤 Review`; since 2026-10-27 the door is card ① of
  // the summary carousel ("● N requests to join ›") — the whole card opens the same Requests page.
  const SCREEN = read('guests-screen.tsx');
  assert.doesNotMatch(SCREEN, /data-requests-strip=""/, 'the requests strip came back above the list — it is card ① now');
  // 👥 20 Nov (Guests redesign §1): the door is the summary's extra line — "N asking to join ›".
  assert.match(SCREEN, /href=\{`\/dashboard\/\$\{eventId\}\/guests\/claims`\}[^>]*data-requests-door=""/);
  assert.match(SCREEN, /<\/b>\{' '\}\s*asking to join/);
  assert.match(PAGE, /\.filter\(\(g\) => !selfJoinIds\.includes\(g\.guest_id\)\)/, 'requests are drawn as rows on the new list');
});

test('rows: a +1 sits right under the guest who brings them (executed)', () => {
  const rows = [
    { guest_id: 'bea', plus_one_of_guest_id: 'manuel' },
    { guest_id: 'ana', plus_one_of_guest_id: null },
    { guest_id: 'manuel', plus_one_of_guest_id: null },
    { guest_id: 'x', plus_one_of_guest_id: 'gone' }, // bringer filtered out — stays put
  ];
  assert.deepEqual(plusOnesUnderBringers(rows).map((r) => r.guest_id), ['ana', 'manuel', 'bea', 'x']);
  // Nobody is dropped or doubled.
  assert.equal(new Set(plusOnesUnderBringers(rows).map((r) => r.guest_id)).size, rows.length);
});

test('list head: the filter row is gone — ONE Sort dropdown regroups the sections (Maker PR 4f, G16/G17)', () => {
  // ⤷ 2026-10-07 (owner: *"we can remove this? because if we search attending
  // it will already show all attending"* · *"So we can group them by Last Name,
  // Side, Role, Group, RSVP"*): Filter ▾ (RSVP · Side · Role · Group), Show ▾ and
  // the old Sort ▾ are retired; one Sort in the thumb row changes the sections.
  assert.ok(!existsSync(join(HERE, 'roster-controls.tsx')), 'the retired filter dropdowns are back');
  assert.ok(!existsSync(join(HERE, 'find-add-row.tsx')), 'the retired head row is back');
  assert.ok(!existsSync(join(HERE, 'mobile-guest-carousel.tsx')), 'the phone-only head is back');
  assert.doesNotMatch(PAGE, /<RosterFilters\b|<RosterSort\b|<FindAddRow\b/, 'a retired head control is on the page again');
  const SCREEN = read('guests-screen.tsx');
  // The Sort is ONE dropdown — the shared row's ≡ seat (a `ThumbMenu`, drawn as a PickMenu by components/thumb-row.tsx).
  // ⇅ R4 slice 1: the ONE dropdown is the shared ⇅ (`guestsFilterMenu`), whose Group by lists the five shipped views.
  // 3 Nov (owner approved the "Show & sort" sheet): the List's ≡ opens a sheet whose Group by is ONE dropdown
  // (`ChosenRow`, a PickMenu) — options still from `guestsFilterOptions('list', …)`, so the five views stay listed.
  assert.match(SCREEN, /const filterSheet = \(\s*<GuestsFilterSheet\b/, 'the List’s ≡ is not the Show & sort sheet');
  const SHEET_SRC = read('guests-filter-panel.tsx');
  assert.match(SHEET_SRC, /guestsFilterOptions\('list', filter/, 'the sheet does not read the shared options');
  assert.match(SHEET_SRC, /name="Group by"[\s\S]{0,200}options=\{of\('Group by'\)\}/, 'Group by is not one dropdown');
  const LIB = readFileSync(join(HERE, '../../../../../lib/guests-filter.ts'), 'utf8');
  assert.match(LIB, /for \(const v of ROSTER_VIEWS\) \{[\s\S]{0,160}group: 'Group by'/, 'the Sort no longer lists the five views');
});
