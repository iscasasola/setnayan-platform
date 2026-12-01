import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * THE RAIL CARRIES WHAT YOU RUN — and it is sized like the page it copies.
 *
 * Owner 2026-08-13: "we get to keep that sidebar as agreed and user home and
 * shop and admin will be on that sidebar", and separately "look at the text size
 * difference of youtube and setnayan".
 *
 * The shop row already shipped. THE ADMIN ROW DID NOT EXIST AT ALL — and could
 * not have: `FrontDoorAccount` carried `shopName` and no admin signal, so the
 * data never reached the component. That is why the owner, an admin, saw no HQ
 * anywhere in the rail.
 *
 * Both rows are CAPABILITY-GATED: absent for someone who does not hold that
 * access, never a greyed row. Four honest targets beat five with a dead one.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const SHELL = join(HERE, 'front-door-shell.tsx');
/**
 * ⚠ RE-ANCHORED 2026-08-13 (One Shell slice 0), NOT relaxed.
 *
 * The account resolver moved out of `front-door.tsx` into `rail-data.ts` so
 * the public page and the signed-in surfaces resolve "which consoles does this
 * person hold" from ONE place. This guard follows the code; the assertion
 * below is unchanged, and it FAILED first (the shop-row check went red on the
 * move and is what caught it), which is how we know it still reads something.
 */
const DATA = join(HERE, 'rail-data.ts');
const CSS = join(HERE, 'front-door.css');
const ROLES = join(HERE, '..', '..', '..', 'lib', 'roles.ts');

function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((l) => !l.trimStart().startsWith('//') && !l.trimStart().startsWith('*'))
    .join('\n');
}

test('the files are non-trivial — the guard cannot silently read nothing', () => {
  for (const p of [SHELL, DATA, CSS, ROLES]) {
    assert.ok(readFileSync(p, 'utf8').length > 1000, `${p} is missing or a stub.`);
  }
});

test('the rail offers a row into HQ, and into the shop', () => {
  const src = code(readFileSync(SHELL, 'utf8'));
  assert.match(
    src,
    /href="\/admin"/,
    'The rail has no row into Setnayan HQ. The owner asked for home, shop AND ' +
      'admin to live in this sidebar; the admin half never existed.',
  );
  // 🏠 Since 11 Nov 2026 ("HOME IS THE PROFILE") the shop is a SECTION of Home: the rail's door into it is Home's
  // Shop door (`homeSegHref('shop')`), and the console is "Open the Shop dashboard" inside that section.
  // 🏠 Unihome v5 (23 Nov 2026): Home's Shop part (`/dashboard#shop`), drawn for EVERYONE — an owner's quick view, a
  // helper's shop, or "Create your own shop".
  // 🔁 2 Dec 2026 (owner, "MY HOME SIMPLER: YES TO ALL 10", answer 7 — "the shop is one row on My Home and leaves the
  // ☰"): the rail's Shop door is RETIRED on purpose. The shop is the first row of Home's list (→ /vendor-dashboard),
  // and the account sheet's "Switch to · Shop" row stays; the shop's own dashboard has its own rail (21 Sep focus rule).
  assert.doesNotMatch(src, /data-home-door="shop"/, 'The Shop door is back in the ☰ — the owner moved it into Home’s list.');
});

test('both rows are capability-gated — never a greyed door', () => {
  const src = code(readFileSync(SHELL, 'utf8'));
  assert.match(
    src,
    /account\.isAdmin\s*\?/,
    'The HQ row is not gated on account.isAdmin. An ungated row shows every ' +
      'couple a console they cannot open.',
  );
  assert.match(src, /account\.shopName\s*\?/, 'The shop row lost its gate.');
});

test('the admin signal is decided by THE canonical predicate, and fails closed', () => {
  // RE-ANCHORED 2026-08-13: front-door.tsx no longer reads the columns itself —
  // it asks lib/roles.ts, which is where the predicate now lives (one copy, not
  // two). Pointing this at the old file would pass forever while proving nothing.
  const src = code(readFileSync(ROLES, 'utf8'));
  assert.match(
    src,
    /isAdminProfile\s*\(/,
    'front-door.tsx decides admin some other way. Use lib/admin/admin-predicate ' +
      '— it is three clauses wide (is_internal · is_team_member · account_type), ' +
      'and a narrower copy once locked Team Pool staff out of their own queue.',
  );
  // ORDER-INDEPENDENT ON PURPOSE. The first cut of this assertion demanded the
  // three columns in one fixed order and went red against a select that named
  // the same three in a different order — a guard failing on spelling rather
  // than on the property it exists to hold. The property is "all three are
  // read", nothing more.
  for (const column of ['is_internal', 'is_team_member', 'account_type']) {
    assert.ok(
      new RegExp(`select\\([^)]*${column}`).test(src),
      `The admin read does not select \`${column}\`. All three clauses are ` +
        'load-bearing; selecting fewer silently narrows who counts as staff.',
    );
  }
});

test('Your Story is retired from the rail, and is NOT gated where it moved', () => {
  // 🔁 REVERSED 2026-08-21 (owner): *"remove … your story. we already have your
  // story on untold."* The rail row is gone; the board carries both doors.
  const src = code(readFileSync(SHELL, 'utf8'));
  assert.doesNotMatch(
    src,
    /href="\/dashboard\/creator"/,
    'The Your Story rail row is back. It was retired into the board — if it is ' +
      'genuinely wanted again, change this test deliberately.',
  );

  // 🔑 THE HALF THAT STILL MATTERS, AND IT SURVIVES THE MOVE. Writing is open to
  // every signed-in person ("creator = user", owner-locked 2026-07-16), so the
  // doors that replaced this row must not be capability-gated either. Gating
  // them would hide a desk the person is entitled to sit at — the exact defect
  // this test was written for, relocated rather than deleted.
  /*
    ⚠ RE-ANCHORED 2026-08-23 — THIS HALF WAS PASSING ON DEAD CODE.

    It read the LAUNCHER PAGE for `/dashboard/creator`, and the only such string
    in that file lived inside `BecomeStorytellerRow`: a component with ZERO call
    sites anywhere in the app. So the assertion held while nothing rendered the
    link — a string in an unmounted component is not a door, and this guard was
    the last of three making that mistake. Its sibling
    (`lib/the-controls-have-a-home.test.ts`) was corrected the same way on
    2026-08-19 and records the identical lesson; the dead components were
    deleted on 2026-08-23, which is what finally turned this red.

    The real, MOUNTED door is the account switcher in the shared top bar, on
    every signed-in surface at every width. The property being held is unchanged
    and is still the one that matters: writing is open to every signed-in person
    ("creator = user", owner-locked 2026-07-16), so the door that replaced the
    retired rail row must not be capability-gated.
  */
  /*
    🔁 RE-ANCHORED ON PURPOSE (THE ONE BUILD, 2026-11-08) — NOT WEAKENED. The account sheet's bottom tiles are
    Help · Show me around · Sign out now (DECISION_LOG 2026-11-07 "Account sheet tiles"; §9 #5: "their destinations
    stay reachable inside Help"). So the mounted chain is: the switcher's Help tile → /help → the Your Story link.
    Both hops are held, and the property is unchanged: the door is open to every signed-in person, never gated on a
    capability.
  */
  const switcher = code(
    readFileSync(
      join(HERE, '../account-switcher/account-switcher.tsx'),
      'utf8',
    ),
  );
  assert.match(
    switcher,
    // 13 Nov 2026: a shop's sheet opens the shop's own ask-first Help (`/help?for=shop`, "Help coverage = active account").
    /const helpHref = here === 'admin' \? '\/admin\/help\/guides' : supplierSheet \? '\/help\?for=shop' : referEvent \? `\/help\?refer=\$\{referEvent\}` : '\/help';/,
    'the account sheet no longer opens Help — and Help is where Your Story moved.',
  );
  assert.match(switcher, /href=\{helpHref\}/, 'the Help tile is not drawn from helpHref');
  const help = code(readFileSync(join(HERE, '../../(shell)/help/page.tsx'), 'utf8'));
  assert.match(
    help,
    /\{user && !user\.is_anonymous \? \(\s*<p[^>]*data-help-your-story[\s\S]{0,200}?href="\/dashboard\/creator"/,
    'nothing anywhere opens Your Story, and the rail row that used to be one ' +
      'was retired on the promise that something does.',
  );
  for (const [name, file] of [['switcher', switcher], ['help', help]] as const) {
    assert.doesNotMatch(
      file,
      /(isStoryteller|hasStory|chapterCount|hasVendor|isAdmin)\s*(\?|&&)[\s\S]{0,200}?dashboard\/creator/,
      `${name}: Your Story became capability-gated. Writing is open to every signed-in ` +
        'person; gating it hides a desk they are entitled to.',
    );
  }
});

test('Shop and HQ sit inside My Home — no second group, no "What you run"', () => {
  // 🔁 REVERSED 2026-09-21 (owner): *"my home and what you run must be
  // combined. So it is My Home · Events · Memories · People · Shop · Admin"*.
  // (Memories moved after Shop 2026-11-11, "THE ACCOUNT BAR ORDER" — still no divider, still People → Shop → HQ.)
  // This test used to require the "What you run" heading (gated on a row
  // following it). The heading and its divider are gone; the gated rows now
  // follow People inside My Home.
  const src = code(readFileSync(SHELL, 'utf8'));
  assert.doesNotMatch(
    src,
    /What you run/,
    'The "What you run" heading is back. The owner merged it into My Home.',
  );
  // 🏠 11 Nov 2026 ("HOME IS THE PROFILE"): My Home moved UP — Home · Discover, in the bar's order, and Home's
  // sections (Events · People · Shop · Memories) are small doors under the Home row. HQ stays in the fine print
  // under the divider. Still ONE group: no heading and no divider between People and Shop.
  // 🏠 UNIHOME v5 (owner-approved 23 Nov 2026): the doors follow Home's page order — Events · Shop · People · Memories ·
  // Discover (the owner's pick, open question 1 of the drawing) — and HQ stays in the fine print.
  // 🏠 MY HOME SIMPLER (owner 2 Dec 2026, drawing frame 9): the doors under Home are the bar's own — People · Memories ·
  // Discover. Events (Home is the list) and Shop (a row in it) left. HQ stays in the fine print.
  const home = src.indexOf('data-home-row=""');
  const people = src.indexOf('data-home-door="people"', home);
  const memories = src.indexOf('data-home-door="memories"', people);
  const discover = src.indexOf('data-home-door="discover"', memories);
  const hq = src.indexOf('href="/admin"', discover);
  assert.ok(
    home >= 0 && people > home && memories > people && discover > memories && hq > discover,
    `Rail order is not Home → People → Memories → Discover … HQ ` +
      `(found at ${home}, ${people}, ${memories}, ${discover}, ${hq}).`,
  );
  const between = src.slice(home, discover);
  assert.doesNotMatch(
    between,
    /fd-rdiv|fd-rlabel/,
    'A divider or heading sits inside My Home’s doors — that is a second group again, which the owner merged away.',
  );
});

test('the shop row follows what /vendor-dashboard actually admits', () => {
  const src = code(readFileSync(DATA, 'utf8'));
  assert.match(
    src,
    /hasVendorAccess/,
    'front-door.tsx decides the shop row some other way. /vendor-dashboard ' +
      'admits an OWNER **or** a vendor_team_members member; gating the rail on ' +
      'ownership alone gives a hired team member a console they can open and no ' +
      'row offering it.',
  );
});

test('the card type matches the reference — 14px/500 title, 12px byline', () => {
  const css = readFileSync(CSS, 'utf8');
  const ttl = /\.fd-ttl\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
  assert.match(ttl, /font-size:\s*14px/, '.fd-ttl is not 14px. It was 15px, which ' +
    'against the reference\'s 14px read as a different product.');
  assert.match(ttl, /font-weight:\s*500/, '.fd-ttl is not weight 500. It was 600 — ' +
    'a whole weight step heavier than the page it copies.');
  const by = /\.fd-by\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
  assert.match(by, /font-size:\s*12px/, '.fd-by is not 12px.');
});
