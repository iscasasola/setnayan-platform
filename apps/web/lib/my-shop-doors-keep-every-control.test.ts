/**
 * THE SIX DOORS MOVED CONTROLS; THEY MUST NOT HAVE LOST ANY.
 *
 * G1 ports the hero, the rail and door 1 of the approved drawing
 * (`prototypes/shop_page_2026-09-10.html`, owner 2026-09-14 "doors 1-3 ok")
 * onto `app/vendor-dashboard/shop/page.tsx`. The owner's brief for the whole
 * chain is *"improving what we have"*, and the drawing's own headline is
 * **"Nothing removed, three things moved."**
 *
 * 🔑 SO THE RISK IS NOT THAT THE NEW THING LOOKS WRONG — IT IS THAT AN OLD
 * THING QUIETLY STOPS BEING MOUNTED. A restructure of an 1,876-line page can
 * drop a component and leave a page that renders perfectly and is missing a
 * control a shop owner needs, with nothing red anywhere. This guard exists for
 * that, and it is derived from the drawing's own "every shipped control → its
 * door" table rather than from the page it is checking.
 *
 * ─── WHY THIS IS A SOURCE PIN, AND HOW IT AVOIDS BEING A USELESS ONE ───────
 * `page.tsx` is a server component tree with `server-only` imports, so
 * `tsx --test` cannot render it. Comments are stripped before every negative
 * assertion, so a component named only in a docblock can never satisfy a claim
 * that it is mounted — the docblock above literally names both anchors, which
 * would satisfy a naive grep.
 *
 * ⚠ AND IT COUNTS. `assert count === 1` on every mount, not `includes`: a
 * duplicated `id` is as broken as a missing one (two `#get-verified` sections
 * make the hero pill's deep-link land on whichever the browser sees first), and
 * a bare `includes` cannot tell one from two.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOP = resolve(HERE, '../app/vendor-dashboard/shop');
const read = (p: string) => stripComments(readFileSync(resolve(SHOP, p), 'utf8'));
const PAGE = () => read('page.tsx');

const count = (src: string, needle: string) => src.split(needle).length - 1;

/**
 * Count JSX mounts of a component by NAME, at a real element boundary.
 *
 * 🪤 A PLAIN SUBSTRING COUNT CANNOT TELL `<ManageTiles` FROM `<ManageTilesXX`.
 * The first cut of this file used one, and a sabotage that renamed a component
 * — exactly how a mount gets lost in a restructure — left the guard green. The
 * trailing class is what makes the match a whole tag name.
 */
const mountCount = (src: string, component: string) =>
  (src.match(new RegExp(`<${component}(?![A-Za-z0-9_])`, 'g')) ?? []).length;

/**
 * Every component the shipped page mounted BEFORE G1, with the door the
 * drawing's table assigns it. Transcribed from that table, not from the page —
 * a list copied off the page it checks can only ever agree with it.
 *
 * ⛔ NOTHING IS EVER REMOVED FROM THIS LIST. A control that genuinely retires
 * is retired by an owner ruling, and then this line is deleted in the same
 * commit as the mount, with the ruling cited. Deleting a line to make a red
 * test pass is the exact failure the drawing's "nothing removed" is about.
 */
const SHIPPED_MOUNTS: ReadonlyArray<readonly [string, string]> = [
  // ['<HeroCard', 'hero'] — MOVED, not retired, by the owner's approval of THE ONE BUILD (8 Nov 2026, prototype v113:
  // *"Approved suuplier dashboard"*): the hero became the Shop tab's cover band. Every control it held is on the cover
  // (`shop/_components/shop-cover.tsx`): the logo (now opening its viewer + the shipped framer), Verified / "Get
  // verified · N of 2", the address (Share › Copy your link), View shop ↗; "Finish profile" is Your details' row with its
  // "N fields left". Pinned below, exactly once.
  ['<ShopCover', 'the cover band (was the hero)'],
  // ['<ManageTiles', 'door 1 — shop information'] and ['<VerifySection', 'door 1 — your papers'] — MOVED, not
  // retired, by the owner's approval of the simpler supplier dashboard (DECISION_LOG 2026-10-14 "✅ APPROVE: THE
  // SIMPLER …", prototype moments 6–8): the tiles' panels and the papers are now Your details · Your page · Your
  // collections. Every control they held is pinned at its NEW home in `MOVED_MOUNTS` below — exactly once each — so
  // a control lost in the move still turns this red.
  // ['<ServicesDisclosure', 'door 3 — what you sell'] — the FOLD retired by owner ruling 2026-11-09 (Build 3 Lane E,
  // file 04 items 5–7: one list, its head compresses into a sticky row). The door itself stays, unfolded:
  ['<VendorServicesManager', 'door 3 — what you sell'],
  // ['<EarningsSurface', 'door 5 — earnings'] — RETIRED by owner ruling 2026-10-08 (supplier dashboard round 1,
  // "2. Money": Earnings & payday become Customers › Money; plan § 2 "earnings/surface.tsx … Merge into Customers ›
  // Money"). Deleted with its mount in S-PR4; the year, the fee bills and the legacy payouts are Money's now
  // (`app/vendor-dashboard/customers/_components/money-segment.tsx`).
  // ['<FeatureAccordion', 'door 6 — the folds'] — RETIRED by owner ruling 2026-11-09 (Build 3 Lane E, file 04:
  // *"Remove manpower gigs lets not deal with this first"* ⇒ Manpower gigs gets NO door, not in Shop). Manpower was the
  // last fold; the page and its data are untouched (`/vendor-dashboard/manpower`). `#shop-folds` keeps its anchor.
];

/**
 * DOOR 1'S CONTROLS AT THEIR NEW HOMES (step 5, 2026-10-14). Transcribed from what the door's panels mounted on
 * 2026-10-13 — the Profile tile's cards, the papers, the Branch tile, the Website tile's media and curation, the
 * payment fold, the auto-reply card — with the file that mounts each now and how many times.
 * ⛔ The same rule as the list above: a line leaves only with an owner ruling cited beside it.
 */
const MOVED_MOUNTS: ReadonlyArray<readonly [string, string, number]> = [
  // Your details — one ProfileChecklistEditor per fold (name · what · where · contact), each handed its own rows.
  ['ProfileChecklistEditor', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 4],
  // The papers MOVED again, Your details → the Shop ⚙ › Verification and documents (owner 2026-10-31, verbatim "Yes
  // follow your recommendation" — DECISION_LOG "SHOP ⚙ — WHAT A SUPPLIER SETS ONCE"). Still exactly one mount.
  ['VerifySection', '../app/vendor-dashboard/shop/_components/shop-settings-body.tsx', 1],
  ['VenueMatchCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['VenueTypeCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['PublicLineCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['SuggestedCoverageCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['VisibilityCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['RequestCorrectionCard', '../app/vendor-dashboard/profile/_components/details-screen.tsx', 1],
  ['BranchPanel', '../app/vendor-dashboard/profile/page.tsx', 1],
  ['PaymentOptionsSurface', '../app/vendor-dashboard/profile/page.tsx', 1],
  // Your page — the website editor's controls are its parts; the domain manager is mounted.
  ['PageParts', '../app/vendor-dashboard/website/page.tsx', 1],
  ['DomainManager', '../app/vendor-dashboard/website/page.tsx', 1],
  // The auto-reply card's ONE home is Clients settings since THE ONE BUILD (8 Nov 2026, spec §9 #6 —
  // `customers/the-auto-reply-lives-in-clients-settings.test.ts`); Your page and Shop no longer mount it.
  ['AutoReplySection', '../app/vendor-dashboard/customers/_components/customers-settings-body.tsx', 1],
  // Your collections — the gallery editors (portfolio photos · featured videos · Instagram).
  ['GalleryMedia', '../app/vendor-dashboard/collections/page.tsx', 1],
];

test('🔑 EVERY CONTROL DOOR 1 HELD IS MOUNTED AT ITS NEW HOME, THE RIGHT NUMBER OF TIMES', () => {
  for (const [name, file, times] of MOVED_MOUNTS) {
    const at = stripComments(readFileSync(resolve(HERE, file), 'utf8'));
    assert.equal(mountCount(at, name), times, `<${name} is mounted ${mountCount(at, name)}× in ${file}, expected ${times}`);
  }
});

test('the Your-page parts keep every curation control the website editor had', () => {
  const parts = stripComments(
    readFileSync(resolve(HERE, '../app/vendor-dashboard/website/_components/page-parts.tsx'), 'utf8'),
  );
  // About · featured services · sections (portfolio · trusted by · stories) · cover · accent · pinned review · stories.
  for (const part of ['about', 'services', 'portfolio', 'trusted_by', 'editorials', 'hero', 'accent', 'pin', 'stories']) {
    assert.ok(
      new RegExp(`change\\(\\{[^}]*\\b${part}\\b`).test(parts) || new RegExp(`\\b${part}:\\s*!shown\\.sections\\.${part}`).test(parts),
      `Your page no longer changes "${part}" — a website-editor control was lost in the move`,
    );
  }
});

test('every control the page shipped before G1 is still mounted, exactly once', () => {
  const src = PAGE();
  for (const [mount, where] of SHIPPED_MOUNTS) {
    const name = mount.slice(1);
    assert.equal(
      mountCount(src, name),
      1,
      `<${name} (${where}) is mounted ${mountCount(src, name)}× — the drawing says nothing is removed`,
    );
  }
});

test('🔑 BOTH DEEP-LINK ANCHORS STILL RESOLVE, AND EXACTLY ONCE EACH', () => {
  /*
    `#manage-shop` and `#get-verified` were the targets of the hero pills,
    Today's first steps and the Subscription page's "Get verified first". The
    code now links straight to Your details (`/vendor-dashboard/profile#docs`),
    but links ALREADY SENT — a notification stored with
    `/vendor-dashboard/shop#get-verified`, a bookmark — still arrive here, so
    door 1 carries both ids on its rows (step 5), once each, and no component
    mounted on this page mints a competing copy.
  */
  const src = PAGE();
  assert.equal(count(src, 'id="manage-shop"'), 1, '#manage-shop no longer resolves on My Shop (or is duplicated)');
  assert.equal(count(src, 'id="get-verified"'), 1, '#get-verified no longer resolves on My Shop (or is duplicated)');
  for (const f of readdirSync(resolve(SHOP, '_components')).filter((x) => x.endsWith('.tsx'))) {
    const body = read(`_components/${f}`);
    // VerifySection keeps its own id for its own screen (Your details); it is not mounted on My Shop.
    if (f === 'verify-section.tsx') continue;
    assert.equal(count(body, 'id="manage-shop"') + count(body, 'id="get-verified"'), 0, `${f} mints a second copy of a door-1 anchor`);
  }
  assert.equal(mountCount(src, 'VerifySection'), 0, 'VerifySection is mounted on My Shop again — two #get-verified');
});

test('door 1 holds BOTH the shop information and the papers', () => {
  /*
    The whole point of door 1: "fix my shop information and verification, branches, team" is ONE errand.
    THE ONE BUILD (owner-approved v113, 8 Nov 2026) kept every room and moved the doors under the cover.
    🔁 UPDATED ON PURPOSE 2026-11-08 (Build 2 §10 #31, owner: *"these menu are lost. isn't your details inside the upper
    right menu? isn't your page inside the shop settings?"*): the two loose rows under the cover moved to the homes the
    owner named — Your page is the Shop ⚙'s FIRST row, Your details is the top-right account sheet's row. NOT WEAKENED:
    each is pinned at its new home, exactly once, and the old loose rows are pinned ABSENT.
  */
  const src = PAGE();
  assert.equal(count(src, 'data-shop-doors=""'), 0, 'loose door rows are back under the cover (§10 #31)');
  const gear = read('_components/shop-settings-rows.tsx');
  assert.equal(count(gear, 'href={YOUR_PAGE_HREF}'), 1, 'Your page is not the Shop ⚙ row');
  assert.ok(gear.indexOf('data-shop-gear-page') > -1 && gear.indexOf('data-shop-gear-page') < gear.indexOf('anchor="team"'), 'Your page is not the Shop ⚙’s first row');
  assert.match(read('_components/shop-gear-sections.ts'), /export const YOUR_PAGE_HREF = '\/vendor-dashboard\/website';/);
  const avatar = stripComments(readFileSync(resolve(HERE, '../app/vendor-dashboard/_components/supplier-avatar-rows.ts'), 'utf8'));
  // 🔁 Five tabs (owner 1 Dec 2026, brief § 11.1): the account sheet holds Settings alone — Your details' home is the Shop
  // face, edited in place (builder D). The room itself stays (`/vendor-dashboard/profile`), and its row is not back here.
  assert.doesNotMatch(avatar.slice(avatar.indexOf('export function supplierAvatarRows')), /key: 'details'/, 'Your details is an account-sheet row again');
  assert.ok(existsSync(resolve(HERE, '../app/vendor-dashboard/profile/page.tsx')), 'the Your details room is gone');
  assert.match(read('_components/shop-cover.tsx'), /const REVIEWS_HREF = `\$\{YOUR_PAGE_HREF\}#reviews`;/, 'the cover’s ★ does not open Your page › Reviews');
  assert.match(gear, /anchor="team"/, 'Helpers (Team) left the Shop ⚙');
  assert.match(gear, /anchor="docs"/, 'the papers left the Shop ⚙');
  assert.match(read('_components/shop-cover.tsx'), /href="#docs"/, 'the Verified chip does not open the papers');
  assert.match(src, /id="get-verified"/, 'the papers anchor no longer resolves');
});

/*
 * ✂ THE "ON THIS PAGE" RAIL AND THE SIX NUMBER TILES ARE RETIRED — owner "Yes to
 * all", 2026-10-21, item 4 of `shots-2026-10-21/supplier-dash-audit/AUDIT.md`
 * (the approved S-PR6 shape: "ShopRail/ManageTiles removed"). The five tests that
 * held the rail (mounted · six doors in order · no door points nowhere · only
 * door 1 built · no JavaScript) were deleted in the SAME commit as the mount,
 * with this ruling cited, as this file's own rule above requires. The rooms the
 * rail pointed at are NOT retired: their anchors are held below, because links
 * already sent still land on them.
 */
test('✂ the rail and the number tiles stay retired (owner 2026-10-21, item 4)', () => {
  const src = PAGE();
  assert.equal(mountCount(src, 'ShopRail'), 0, 'the "On this page" rail is back on My Shop');
  assert.equal(mountCount(src, 'StatTile'), 0, 'a number tile is back on My Shop — the numbers are Shop › How it is going');
  assert.doesNotMatch(src, /aria-label="On this page"/, 'an "On this page" map is back on My Shop');
});

test('the rooms the retired rail pointed at still carry their anchors', () => {
  const surface = [PAGE(), ...readdirSync(resolve(SHOP, '_components'))
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => read(`_components/${f}`))].join('\n');
  for (const id of ['d1', 'manage-shop', 'packages', 'getting-paid', 'shop-folds']) {
    assert.ok(count(surface, `id="${id}"`) > 0, `#${id} no longer resolves on My Shop — a sent link lands nowhere`);
  }
  // #auto-reply moved with its card to Clients settings (THE ONE BUILD, 8 Nov 2026); no link in the tree names it on Shop.
  const clientsSettings = readFileSync(resolve(SHOP, '..', 'customers', '_components', 'customers-settings-body.tsx'), 'utf8');
  assert.ok(count(clientsSettings, 'id="auto-reply"') > 0, '#auto-reply resolves nowhere — the card lost its anchor in Clients settings');
});
