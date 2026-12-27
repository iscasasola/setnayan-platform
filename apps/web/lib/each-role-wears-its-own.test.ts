/**
 * EACH ROLE WEARS ITS OWN — owner, 2026-09-20: "each role has their specific
 * color code, and outfit style to wear … if they have a role, only show their
 * specific role and what their role is."
 *
 * The rule is executed here. The source checks exist because the two ways this
 * goes wrong are not in the rule: a widget that shows the whole palette to
 * somebody who already has their own line, and a style this product guessed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ATTIRE_STYLES,
  ATTIRE_STYLE_LABEL,
  STYLE_UNSET_LINE,
  formatCallTime,
  isAttireStyle,
  resolveGuestDressCode,
  sanitizeCallTime,
  sanitizeRoleAttire,
} from './role-dress-code';
import { roleLabel } from './entourage';
import type { GuestRole } from './guests';
import type { RolePalette } from './mood-board';

const known = (v: string) => roleLabel(v as GuestRole) !== null;
const PALETTE: RolePalette = {
  principal_sponsors: ['#842334'],
  wedding_party: ['#3A5746'],
  room_dressing: {},
  touched_roles: [],
} as unknown as RolePalette;

test('the owner’s three words are in the vocabulary, and each has a label', () => {
  for (const style of ['long_gown', 'suit', 'filipiniana'] as const) {
    assert.ok((ATTIRE_STYLES as readonly string[]).includes(style), style);
    assert.ok(ATTIRE_STYLE_LABEL[style].length > 0);
  }
  assert.equal(ATTIRE_STYLE_LABEL.filipiniana, 'Filipiniana');
  assert.equal(ATTIRE_STYLE_LABEL.long_gown, 'Long gown');
  assert.equal(isAttireStyle('ballgown'), false, 'not free text');
});

test('a ninang is told her role, her outfit and her colour', () => {
  const mine = resolveGuestDressCode({
    role: 'principal_sponsor_ninang',
    roles: { principal_sponsor_ninang: { style: 'filipiniana', note: 'ivory, not white' } },
    palette: PALETTE,
  });
  assert.ok(mine);
  assert.equal(mine.roleLabel, 'Ninang');
  assert.equal(mine.styleLabel, 'Filipiniana');
  assert.equal(mine.note, 'ivory, not white');
  assert.equal(mine.hex, '#842334', 'the colour comes from their own mood board');
  // And ALL of them (owner 2026-09-28, "show their palette only") — `hex` is
  // the first of `hexes`, never a second walk of the chain.
  assert.deepEqual(mine.hexes, ['#842334']);
  const three = resolveGuestDressCode({
    role: 'principal_sponsor_ninang',
    roles: {},
    palette: { principal_sponsors: ['#842334', '#C9A24B', '#F4E9DC'] },
  });
  assert.deepEqual(three?.hexes, ['#842334', '#C9A24B', '#F4E9DC'], 'a three-colour role is three colours');
  assert.equal(three?.hex, '#842334');
});

test('two roles that share a palette key can still wear different things', () => {
  const roles = {
    principal_sponsor_ninong: { style: 'barong_tagalog' },
    principal_sponsor_ninang: { style: 'filipiniana' },
  } as const;
  const ninong = resolveGuestDressCode({ role: 'principal_sponsor_ninong', roles, palette: PALETTE });
  const ninang = resolveGuestDressCode({ role: 'principal_sponsor_ninang', roles, palette: PALETTE });
  assert.equal(ninong?.styleLabel, 'Barong Tagalog');
  assert.equal(ninang?.styleLabel, 'Filipiniana');
  assert.equal(ninong?.hex, ninang?.hex, 'same palette key, same colour — that part is shared');
});

test('NOTHING IS GUESSED: an unset role gets a state, not an assumption', () => {
  const mine = resolveGuestDressCode({ role: 'principal_sponsor_ninong', roles: {}, palette: PALETTE });
  assert.ok(mine, 'the role and colour are still worth showing');
  assert.equal(mine.style, null);
  assert.equal(mine.styleLabel, null);
  // It says the state, and blames nobody (owner 2026-09-30).
  assert.match(STYLE_UNSET_LINE, /not set yet/i);
  assert.doesNotMatch(STYLE_UNSET_LINE, /couple has(n’t| not)/i);
});

test('a plain guest gets no personal panel at all', () => {
  assert.equal(resolveGuestDressCode({ role: 'guest', roles: {}, palette: PALETTE }), null);
  assert.equal(resolveGuestDressCode({ role: null, roles: {}, palette: PALETTE }), null);
});

test('stored config is data, not a promise about shape', () => {
  assert.deepEqual(sanitizeRoleAttire(null, known), {});
  assert.deepEqual(sanitizeRoleAttire('nope', known), {});
  assert.deepEqual(sanitizeRoleAttire({ bridesmaid: { style: 'space_suit' } }, known), {});
  assert.deepEqual(sanitizeRoleAttire({ not_a_role: { style: 'suit' } }, known), {});
  assert.deepEqual(sanitizeRoleAttire({ bridesmaid: { style: 'long_gown' } }, known), {
    bridesmaid: { style: 'long_gown' },
  });
  const long = sanitizeRoleAttire({ bridesmaid: { style: 'long_gown', note: 'x'.repeat(400) } }, known);
  assert.equal(long.bridesmaid?.note?.length, 120, 'a note is bounded');
});

test('the invitation shows a role-holder THEIR line instead of the whole palette', () => {
  const src = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'dress-code-widget.tsx'), 'utf8');
  // (The Welcome page's `part="you"` also stands the general palette down — 2026-09-30.)
  /* Re-anchored 2026-10-17: "Our colours" left the dress code (owner: "we must ommit the our colors here"); the general
     view is every role's row, and it is what stands down for a role-holder. */
  /* (2026-10-19, "DRESS WITH US SHOWS ONLY THE GUEST'S OWN ROLE": the rows drawn are `shownRows` — every role for the
     host, the Guests card for a guest's page; `dress-with-us-is-the-readers-own.test.ts` holds which.) */
  assert.match(src, /\{part !== 'you' && !mine && shownRows\.length > 0 \?/, 'everyone’s rows stand down for a role-holder');
  assert.match(src, /You are \{mine\?\.roleLabel/, 'and their role is named (the one line — a walker with no outfit reads it too)');
  assert.match(src, /STYLE_UNSET_LINE/, 'an unset style says so rather than showing nothing');
});

test('the editor offers only the roles this wedding actually has', () => {
  // The old /website/dress-code page is gone (2026-10-04, "THE DRESS CODE IS SET
  // IN THE MOOD BOARD"); the Maker's Dress code scene reads the guest list and
  // folds it through the ONE `foldEventRoles`.
  const page = readFileSync(
    join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'website', 'editor', 'page.tsx'),
    'utf8',
  );
  // ⚡ 2026-10-23 (speed pass): the read is STARTED with the editor's other event-only reads and awaited where it was —
  // both halves are held: the read is of the guest list, and its answer is what the fold is handed.
  assert.match(page, /const roleRowsRead = startAhead\(readWhole\(\(\) =>\s*supabase\s*\.from\('guests'\)\s*\.select\('role', \{ count: 'exact' \}\)/, 'it reads the real guest list');
  assert.match(page, /const \{ data: roleRows, error: roleRowsError \} = await roleRowsRead;[\s\S]{0,400}?const dressCodeRoles = foldEventRoles\(/, 'and folds what it read');
  /* `foldEventRoles` lives in `dress-code-config.ts` since 2026-10-21 (the plain readers, out of the form's module). */
  const fields = readFileSync(
    join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'studio', 'mood-board', '_components', 'dress-code-config.ts'),
    'utf8',
  );
  assert.match(fields, /roleLabel\(role as GuestRole\) === null/, 'unpublished roles are not offered');
  const field = readFileSync(
    join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'studio', 'mood-board', '_components', 'role-attire-field.tsx'),
    'utf8',
  );
  /* 2026-10-17 ("ONE FACT"): the Wear is picked in Studio › Mood Board & Dress Code only — this field SAYS it (and
     posts it back unchanged); it no longer offers a second Wear ▾ of its own. */
  assert.doesNotMatch(field, /<select\b/, 'a second Wear ▾ is back in the older form');
  assert.match(field, /type="hidden" name="role_style"/, 'the stored Wear rides back unchanged');
});

test('a config with ONLY roles still renders — seen on a real event, 2026-09-20', () => {
  // The couple set outfits for ninong and ninang and nothing else. Before this
  // fix, `hasAnything` was decided without looking at roles, so every sponsor
  // was told "your hosts haven't shared the dress code yet" while their own
  // answer sat in the config.
  const src = readFileSync(join(__dirname, '..', 'app', '[slug]', '_components', 'dress-code-widget.tsx'), 'utf8');
  /*
     ⚠ ANCHORED ON THE BINDING, NOT ON THE CALLEE. This read `indexOf('const
     mine = resolveGuestDressCode')` until 2026-09-24, when the widget started
     resolving the group tier as well and the answer began arriving as
     `resolved.panel`. The ORDERING property below was still true and still
     load-bearing; only the spelling had moved, and the guard failed on the
     rename rather than on a defect. A guard keyed to a function name convicts
     the next refactor and acquits the next bug.

     So: find where `mine` is BOUND, and separately insist it is bound from a
     resolver — otherwise `const mine = null` would satisfy the ordering
     perfectly and mean nothing.
  */
  const minedAt = src.search(/^\s*const mine\s*=/m);
  const decidedAt = src.indexOf('const hasAnything =');
  assert.ok(minedAt > 0 && decidedAt > 0, 'precondition: both exist');
  /*
     🔑 ONE HOP, BECAUSE ZERO HOPS PROVED NOTHING. The first version of this
     check searched the whole file above the binding for a resolver call — and
     passed when `mine` was sabotaged to `null`, because the resolver was still
     called on the line above for something else. A guard that answers "a
     resolver is called somewhere" is not answering "this value came from one".
     Caught by running the sabotage rather than by reading the assertion.
  */
  const rhs = src.slice(src.indexOf('=', minedAt) + 1, src.indexOf(';', minedAt)).trim();
  const RESOLVER = /resolveGuest(DressCode|AttireWithGroups)\s*\(/;
  /* `resolved.panel && mineDress ? {…} : resolved.panel` (the reader's own pick, 2026-10-14) still starts at the identifier the resolver bound. */
  const viaIdentifier = /^([A-Za-z_$][\w$]*)(?:\.\w+)?(?=\s|$)/.exec(rhs);
  const sourced =
    RESOLVER.test(rhs) ||
    (viaIdentifier !== null &&
      RESOLVER.test(
        (() => {
          const at = src.search(new RegExp(`^\\s*const ${viaIdentifier[1]}\\s*=`, 'm'));
          return at < 0 ? '' : src.slice(at, src.indexOf(';', at));
        })(),
      ));
  assert.ok(
    sourced,
    `\`mine\` must come from a resolver, not from a constant — it reads \`${rhs}\``,
  );
  assert.ok(minedAt < decidedAt, 'the personal answer is computed BEFORE the empty-state decision');
  const decision = src.slice(decidedAt, src.indexOf(';', decidedAt));
  assert.match(decision, /mine !== null/, 'and a role answer counts as a dress code');

  // And the rule itself answers for that config.
  const real = { principal_sponsor_ninong: { style: 'suit' as const, note: 'in the wedding colours' } };
  const mine = resolveGuestDressCode({ role: 'principal_sponsor_ninong', roles: real, palette: PALETTE });
  assert.equal(mine?.styleLabel, 'Suit');
  assert.equal(mine?.note, 'in the wedding colours');
});

/* ══════════════════════════════════════════════════════════════════════════
   CALL TIME — owner, 2026-09-23: "what she needs most is her call time"
   ══════════════════════════════════════════════════════════════════════════ */

test('⏰ a ninang is told WHEN, and it is the time the couple typed', () => {
  const roles = sanitizeRoleAttire(
    { principal_sponsor_ninang: { style: 'filipiniana', callTime: '13:00' } },
    known,
  );
  assert.equal(roles.principal_sponsor_ninang?.callTime, '13:00', 'stored as HH:MM, not reformatted on the way in');
  const mine = resolveGuestDressCode({
    role: 'principal_sponsor_ninang' as GuestRole,
    roles,
    palette: PALETTE,
  });
  assert.equal(mine?.callTime, '1:00 PM', 'and read back the way a person says it');
});

test('⛔ NOTHING IS REPAIRED: a half-typed time is dropped, never guessed into an hour', () => {
  // A call time is a number somebody sets an alarm by. "7" repaired into 07:00
  // is a WRONG alarm, and a ninang who arrives six hours early because this
  // product guessed is worse off than one who was told nothing at all.
  for (const bad of ['7', '1pm', '1:00 PM', '25:00', '12:60', '7:5', '', '  ', '13:00:00']) {
    assert.equal(sanitizeCallTime(bad), null, `"${bad}" must be refused, not repaired`);
  }
  for (const bad of [130, null, undefined, {}, ['13:00'], true]) {
    assert.equal(sanitizeCallTime(bad), null, 'stored config is data, not a promise about type');
  }
  const roles = sanitizeRoleAttire(
    { principal_sponsor_ninang: { style: 'filipiniana', callTime: '1pm' } },
    known,
  );
  assert.equal(roles.principal_sponsor_ninang?.style, 'filipiniana', 'the rest of the row still saves');
  assert.equal(roles.principal_sponsor_ninang?.callTime, undefined, 'but the unreadable time is simply not there');
  const mine = resolveGuestDressCode({
    role: 'principal_sponsor_ninang' as GuestRole,
    roles,
    palette: PALETTE,
  });
  assert.equal(mine?.callTime, null, 'and she is told no time rather than a wrong one');
});

test('⏰ the clock reads the way a person says it, including both noon edges', () => {
  assert.equal(formatCallTime('00:15'), '12:15 AM', 'midnight is 12, never 0');
  assert.equal(formatCallTime('09:05'), '9:05 AM');
  assert.equal(formatCallTime('12:00'), '12:00 PM', 'noon is PM, and it is 12, never 0');
  assert.equal(formatCallTime('13:00'), '1:00 PM');
  assert.equal(formatCallTime('23:59'), '11:59 PM');
  assert.equal(formatCallTime(null), null);
});

test('⏰ the time reaches the PANEL, and it reads BEFORE the outfit', () => {
  // The whole point of the owner's sentence is priority: she can decide what to
  // wear later and cannot decide when to leave the house later. A resolver
  // returning a call time changes nothing if it renders under the hex.
  const src = readFileSync(
    join(__dirname, '..', 'app', '[slug]', '_components', 'dress-code-widget.tsx'),
    'utf8',
  );
  // Anchored on the "you" panel's own two lines (2026-10-19: the Me › Arrive by part no longer spells `mine.callTime` —
  // it also falls back to when guests arrive — so the first `mine.callTime` in the file is the panel's).
  const timeAt = src.indexOf('{mine.callTime ? (');
  const outfitAt = src.indexOf("{mine.styleLabel ?? 'Outfit to be confirmed'}");
  assert.ok(timeAt > 0, 'the call time is rendered at all');
  assert.ok(outfitAt > 0, 'precondition: the outfit is rendered');
  assert.ok(timeAt < outfitAt, 'the call time must come first in the panel');
});

test('⛔ the old dress-code form posts NO call time for any role, so the zip cannot slip (owner 2026-10-18)', async () => {
  /*
    `actions.ts` zips the parallel arrays by index — role_key, role_style,
    role_note (and role_call_time, from a poster that still sends one). A
    call-time control posted for SOME rows and not others would shift every
    later role's time onto the wrong person.

    Since 2026-10-18 the call time is set beside each row's outfit in Studio ›
    Mood Board & Dress Code ("each role will have their call time"), and this
    form posts NONE — the action keeps the stored times (`carryCallTimes`,
    held in `each-role-has-its-call-time.test.ts`). It RENDERS and counts: a
    time input brought back for one row lifts the count off zero.
  */
  const React = (await import('react')).default;
  (globalThis as unknown as { React: unknown }).React = React;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { RoleAttireField } = await import(
    '../app/dashboard/[eventId]/studio/mood-board/_components/role-attire-field'
  );

  const html = renderToStaticMarkup(
    React.createElement(RoleAttireField, {
      roles: [
        { role: 'principal_sponsor_ninang' as GuestRole, label: 'Ninang', count: 4 },
        { role: 'principal_sponsor_ninong' as GuestRole, label: 'Ninong', count: 4 },
      ],
      saved: sanitizeRoleAttire(
        { principal_sponsor_ninang: { style: 'filipiniana', callTime: '13:00' } },
        known,
      ),
    }),
  );

  const count = (name: string) => html.split(`name="${name}"`).length - 1;
  assert.equal(count('role_key'), 2, 'precondition: two roles rendered');
  assert.equal(count('role_call_time'), 0, 'NO role posts a call time from this form');
  assert.doesNotMatch(html, /type="time"/, 'and no time field is drawn here');
  assert.equal(count('role_style'), 2, 'the arrays it is zipped against are the same length');
  assert.equal(count('role_note'), 2);

  const actions = readFileSync(
    join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'studio', 'mood-board', 'dress-code-actions.ts'),
    'utf8',
  );
  assert.match(actions, /getAll\('role_call_time'\)/, 'a poster that still sends times is read');
  assert.match(actions, /sanitizeCallTime\(roleCallTimes\[i\]\)/, 'by the SAME index as the style');
});
