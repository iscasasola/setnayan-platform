/**
 * GUARD — THE KEEPSAKE ROW AND THE ＋ ADD CELL (owner 2026-10-31, asked *"on memories. the Photo Magazine, Flash Life,
 * and Thank You. must be added as a row of buttons? and maybe a cell also that allows them to upload a photo in trade
 * of a papic credit?"* → "Build both"). Hosts only.
 *
 * Held here, each property sabotaged once and seen red before this shipped:
 *   1 · the row's doors are Magazine · Recap · Flash · Thank You, in that order (`lib/memories-keepsakes.ts`), and a
 *       door with nothing YET is dimmed with its reason — never silently missing; a card that must say nothing draws none;
 *   2 · each door opens the SHIPPED card (MagazineCard · RecapCard · LifeFlashCard · ServiceParts service="papic"), in
 *       the house sheet, handed the page's ONE read;
 *   3 · the bottom "Made from your memories" stack is gone — the cards are mounted once, in the row;
 *   4 · Thank You has ONE home: the row — not the ⚙;
 *   5 · the ＋ Add cell and the thumb row's ＋ share ONE handler and ONE sheet (no second uploader);
 *   6 · hosts only — the page builds both inside its host branch, and the gallery draws both only for a host.
 *
 * Source is read with comments stripped (this fix's own notes name what was removed).
 *
 * 🔁 UPDATED ON PURPOSE 2026-11-20 (owner, "memories approved" — DECISION_LOG "EVENT › MEMORIES — PAPIC ON TOP + FIVE
 * OPENED PAGES, APPROVED" (1) and (4)): each card is handed `seat="sheet"` (the sheet's head says its title once), and
 * the row sits under the Papic block, ABOVE the top row (it was directly under it). Same cards, same one read.
 *
 * 🔁 UPDATED ON PURPOSE (owner, planning session 7 Dec 2026 — the Event Ultra countdown video): a fifth door, Countdown,
 * after Thank You. It is never dimmed and draws for every host: its page answers the Ultra lock and the dates itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { KEEPSAKE_ORDER, keepsakeDoors, type KeepsakeReads } from '@/lib/memories-keepsakes';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const PAGE = read('app/dashboard/[eventId]/memories/page.tsx');
const SETTINGS = read('app/dashboard/[eventId]/memories/_components/memories-settings.tsx');
const ROW = read('app/_components/memories/memories-keepsake-row.tsx');
const GALLERY = read('app/_components/memories/event-memories-gallery.tsx');

const count = (src: string, re: RegExp) => (src.match(new RegExp(re.source, 'g')) ?? []).length;

const ALL_READY: KeepsakeReads = {
  magazine: { photos: 12 },
  recap: { privatePhotos: 12, approvedKwentos: 2 },
  flash: { moments: 9 },
  flashMin: 3,
  thankYou: true,
};

test('1 · the five doors, in the owner’s order: Magazine · Recap · Flash · Thank You · Countdown', () => {
  assert.deepEqual([...KEEPSAKE_ORDER], ['magazine', 'recap', 'flash', 'thank-you', 'countdown']);
  const doors = keepsakeDoors(ALL_READY);
  assert.deepEqual(doors.map((d) => d.key), ['magazine', 'recap', 'flash', 'thank-you', 'countdown']);
  assert.deepEqual(doors.map((d) => d.word), ['Magazine', 'Recap', 'Flash', 'Thank You', 'Countdown']);
  assert.ok(doors.every((d) => d.ready && d.reason === null), 'a door with something to open is dimmed');
});

test('1 · nothing YET is a dimmed door with its reason — never silently missing', () => {
  const doors = keepsakeDoors({
    magazine: { photos: 0 },
    recap: { privatePhotos: 0, approvedKwentos: 0 },
    flash: { moments: 1 },
    flashMin: 3,
    thankYou: true,
  });
  assert.deepEqual(doors.map((d) => d.key), ['magazine', 'recap', 'flash', 'thank-you', 'countdown'], 'a door with nothing yet went missing');
  for (const d of doors.slice(0, 3)) {
    assert.equal(d.ready, false, `${d.key} opens onto a card that renders nothing`);
    assert.ok(d.reason && d.reason.length > 20, `${d.key} is dimmed with no reason for its ⓘ`);
  }
  assert.match(doors[2]!.reason!, /3 moments.*1 so far/, 'the Flash reason does not say the threshold and the count');
  // A refused count is "couldn't check", never "nothing yet" — and it still opens no door.
  const unmeasured = keepsakeDoors({ ...ALL_READY, flash: { moments: null } }).find((d) => d.key === 'flash')!;
  assert.equal(unmeasured.ready, false, 'an unmeasured moment count opens the Flash door');
  assert.match(unmeasured.reason!, /couldn’t check/i);
});

test('1 · a card whose own rule says NOTHING draws no door (Flash flag off / not the couple · Thank You not offered)', () => {
  assert.deepEqual(keepsakeDoors({ ...ALL_READY, flash: null }).map((d) => d.key), ['magazine', 'recap', 'thank-you', 'countdown']);
  assert.deepEqual(keepsakeDoors({ ...ALL_READY, thankYou: false }).map((d) => d.key), ['magazine', 'recap', 'flash', 'countdown']);
});

test('2 · each door opens the SHIPPED card, handed the page’s one read — in the house sheet', () => {
  for (const [key, re] of [
    ['magazine', /magazine:\s*<MagazineCard eventId=\{eventId\} state=\{magazine\} seat="sheet" \/>/],
    ['recap', /recap:\s*<RecapCard eventId=\{eventId\} state=\{recap\} seat="sheet" \/>/],
    ['flash', /flash:\s*<LifeFlashCard eventId=\{eventId\} state=\{flash\} seat="sheet" \/>/],
    ['thank-you', /'thank-you':\s*<ServiceParts eventId=\{eventId\} service="papic" door=\{thankYou\} seat="sheet" \/>/],
    ['countdown', /countdown:\s*<CountdownDoorCard eventId=\{eventId\} \/>/],
  ] as const) {
    assert.match(PAGE, re, `the ${key} door no longer opens its shipped card with the page's read`);
  }
  // The reads are each card's OWN, read once and handed to both the row and the card.
  assert.match(
    PAGE,
    /Promise\.all\(\[\s*readMagazineCard\(eventId\),\s*loadRecapCoupleSummary\(eventId\),\s*readLifeFlashCard\(eventId\),\s*readServicePart\(eventId, 'papic'\),?\s*\]\)/,
    'the row no longer asks the cards’ own reads',
  );
  assert.match(PAGE, /<MemoriesKeepsakeRow key="keepsakes" doors=\{doors\} cards=\{cards\} \/>/, 'the row is no longer handed the doors and their cards');
  // The row opens the card it was handed, in the house Sheet (whose scrim is the one OverlayBackdrop) — no hand-made dimmer.
  assert.match(ROW, /import \{ Sheet \} from '@\/app\/_components\/sheet'/);
  assert.match(ROW, /<Sheet open onClose=\{\(\) => setOpen\(null\)\}[^>]*>[\s\S]*?\{cards\[opened\.key\] \?\? null\}[\s\S]*?<\/Sheet>/, 'the sheet no longer shows the card');
  assert.match(ROW, /d\.key === open && d\.ready/, 'a dimmed door can open a sheet');
  assert.doesNotMatch(ROW, /fixed inset-0|bg-black\/\d/, 'the row draws its own scrim — use the house Sheet');
  // The cards still gate themselves when drawn alone (the props are optional, the reads their own).
  for (const [file, re] of [
    ['app/dashboard/[eventId]/studio/papic/_components/magazine-card.tsx', /state \?\? \(await readMagazineCard\(eventId\)\)/],
    ['app/dashboard/[eventId]/studio/papic/_components/recap-card.tsx', /state \?\? \(await loadRecapCoupleSummary\(eventId\)\)/],
    ['app/dashboard/[eventId]/studio/papic/_components/life-flash-card.tsx', /state === undefined \? await readLifeFlashCard\(eventId\) : state/],
    ['app/dashboard/[eventId]/studio/_components/service-parts.tsx', /given === undefined \? await readServicePart\(eventId, service\) : given/],
  ] as const) {
    assert.match(read(file), re, `${file} no longer reads for itself when it is drawn without the page's read`);
  }
});

test('3 · the bottom stack is gone — each card is mounted ONCE, in the row', () => {
  assert.doesNotMatch(PAGE, /data-memories-keepsakes/, 'the bottom "Made from your memories" stack is back');
  assert.doesNotMatch(PAGE, /aria-label="Made from your memories"/, 'the bottom stack is back');
  for (const tag of ['MagazineCard', 'RecapCard', 'LifeFlashCard', 'ServiceParts']) {
    assert.equal(count(PAGE, new RegExp(`<${tag}\\b`)), 1, `<${tag}> is mounted other than once on Memories`);
  }
  // …and the row is the gallery's, under the Papic block and ABOVE its top row (2026-11-20).
  assert.match(PAGE, /keepsakes=\{keepsakes\}/, 'the page no longer hands the row to the gallery');
  assert.match(GALLERY, /\{host && papic \? <div data-tour="memories-papic">\{papic\}<\/div> : null\}\s*(?:\{\s*\}\s*)*\{host \? keepsakes : null\}/, 'the row is not directly under the Papic block');
  assert.ok(GALLERY.indexOf('{host ? keepsakes : null}') < GALLERY.indexOf('data-memories-top=""'), 'the row is under the top row again');
});

test('4 · Thank You has ONE home — the row, not the ⚙', () => {
  assert.doesNotMatch(SETTINGS, /<ServiceParts\b/, 'the Thank-You door is back in the ⚙');
  assert.doesNotMatch(SETTINGS, /data-memories-setting="thank-you"/);
  assert.equal(count(PAGE, /<ServiceParts\b[^>]*service="papic"/), 1);
});

test('5 · ONE way to add (walkthrough 5 § 2c, owner 1 Dec 2026): the Papic block\'s Add photos — no Add cell, no second ＋', () => {
  // 🔁 RE-AIMED ON PURPOSE 2026-12-01: the grid's "Add photo · 3 credits each" tile and the thumb row's floating ＋ were two
  // more ways to add beside the Papic block's "Add photos". The cell is gone; the row's ＋ is drawn only where the page has
  // NO Papic block (`rowAdds`), so a host is never left with no way in.
  assert.doesNotMatch(GALLERY, /function AddCell\b|<AddCell\b|data-memories-add-cell|addTile/, 'the grid\'s Add cell is back');
  assert.doesNotMatch(PAGE, /addCell|addCellWords/, 'the page builds an Add cell again');
  assert.match(GALLERY, /action=\{addPhotos && rowAdds \? \{ icon: Plus, label: 'Add photos', onClick: onAdd,/, 'the thumb row\'s ＋ is drawn beside the Papic block again');
  assert.match(PAGE, /rowAdds = !papicCardShown;/, 'the row\'s ＋ is not tied to the page drawing no Papic block');
  // Still ONE handler and ONE sheet.
  assert.equal(count(GALLERY, /setAdding\(true\)/), 1, 'something other than the one handler opens the Add photos sheet');
  assert.match(GALLERY, /const openAdding = useCallback\(\(\) => setAdding\(true\), \[\]\)/);
  assert.match(GALLERY, /<MemoriesThumbRow[\s\S]*?onAdd=\{openAdding\}/, 'the thumb row does not call the one handler');
  assert.equal(count(GALLERY, /title="Add photos"/), 1, 'a second Add photos sheet');
  assert.equal(count(GALLERY, /\{addPhotos\}/), 1, 'the uploader is drawn in a second place');
});

test('5 · "Add more" is "Get more credits", and it still opens the one place to buy (Event services, photo sizes)', () => {
  assert.doesNotMatch(PAGE, /label="Add more"/, 'a buy button says "Add more" again — it sounds like more photos');
  assert.equal(count(PAGE, /label="Get more credits"/), 4, 'each buy door (block · sheet, app · web) says Get more credits');
  assert.equal(count(PAGE, /label="Get more credits" href=\{routes\.dashboard\.eventServices\(eventId, 'photos'\)\}/), 2, 'the web\'s Get more credits no longer opens Event services › photos');
});

test('6 · hosts only — built in the page’s host branch, drawn by the gallery only for a host', () => {
  const branch = /\n  if \(host\) \{[\s\S]*?\n  \}\n/.exec(PAGE)?.[0] ?? '';
  assert.ok(branch, 'the host branch is gone');
  // 🔁 UPDATED ON PURPOSE 2026-12-02 (Memories speed pass): the row is streamed — built in `KeepsakeRowRead`, which is
  // drawn ONCE, and only from inside the host branch. The same check, NOT WEAKENED.
  assert.match(branch, /keepsakes = \(\s*<Suspense\b[\s\S]{0,120}?<KeepsakeRowRead\b/, 'the row is built outside the host branch');
  assert.equal(count(PAGE, /<KeepsakeRowRead\b/), 1);
  assert.match(PAGE, /async function KeepsakeRowRead\([\s\S]*?return <MemoriesKeepsakeRow\b/, 'the row is no longer built by its streamed reader');
  assert.equal(count(PAGE, /<MemoriesKeepsakeRow\b/), 1);
  assert.match(GALLERY, /\{host \? keepsakes : null\}/, 'the gallery draws the row for a guest');
});
