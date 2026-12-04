/**
 * home-never-reads-a-failed-read-as-on-track.test.ts — H3 of the Home redraw
 * (owner 2026-10-07, `HOME_AND_GUESTS_CHECK_2026-10-07_fable.md`; Maker PR 4e).
 *
 * The defect it pins, measured on origin/main before the redraw: a guest read
 * that THREW reached `pickHomeNext` as `null`, fell through papic → ai → plan,
 * and the couple was told "You are on track — Nothing is waiting on you". A
 * money read that failed printed "—" quietly; a thrown read must never look
 * like success or like emptiness.
 *
 *   1 · a thrown guest read → the Today line says "Guests couldn't load · reload" and points at the Guests widget,
 *       never "Nothing waits on you" / "on track" (the Next card became the Today line, owner-approved 2026-10-24);
 *   2 · the Guests widget becomes ONE "Couldn't load" face with ⟳ Reload, never 0 — on the phone and from md up;
 *   3 · a failed money read is SAID on the Budget widget (not hidden like "not shared", never ₱0);
 *   4 · a thrown service read prints "—", never a zero count.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1): no Today line and no widgets on Today. The SAME defect is held
 * where the facts now sit: (1) a thrown guest read is said on the mast's "coming" (its door: Guests) and in the list —
 * never "on track" / "Nothing needs you" / "done for today"; (2 · 3) the Guests and Budget widgets still say it where they
 * are mounted (`drawBoard`), and "to pay" says "Couldn't read the budget" on Today; (4) the services row, where mounted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { aiStatus, homeServices, papicStatus, pickHomeNext, type HomeNextInput } from '@/lib/home-first-screen';
import { fixtureControl, fixtureControlUnread } from '@/lib/home-control-fixture';
import { count, drawBoard, drawHome, loadHome, slice } from './home-render.harness';

test.before(loadHome);
const HERE = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => stripComments(readFileSync(join(HERE, ...rel.split('/')), 'utf8'));

const READ: HomeNextInput = { guide: null, hasDate: true, guests: { total: 14, unsent: 3 }, noun: 'wedding', papicReady: false, aiOffer: false };
const UNREAD: HomeNextInput = { ...READ, guests: null };

/** The Home as the page draws it — `unread` = every read failed. */
function draw(unread: boolean, input: HomeNextInput = unread ? UNREAD : READ, over: Parameters<typeof drawHome>[0] = {}): string {
  const next = pickHomeNext(input);
  return drawHome({
    next,
    control: unread ? fixtureControlUnread('e1', { next }) : fixtureControl('e1', { next }),
    services: homeServices({
      next: 'plan',
      storeShell: false,
      papic: papicStatus({ permitted: true, tile: unread ? 'failed' : { photosGathered: 0, preCapture: true } }),
      ai: aiStatus(unread ? null : false),
    }),
    ...over,
  });
}
/** The board's parts (they left Today), drawn on the same facts. */
function board(unread: boolean, over: Parameters<typeof drawBoard>[0] = {}): string {
  const next = pickHomeNext(unread ? UNREAD : READ);
  return drawBoard({
    control: unread ? fixtureControlUnread('e1', { next }) : fixtureControl('e1', { next }),
    services: homeServices({ next: 'plan', storeShell: false, papic: papicStatus({ permitted: true, tile: unread ? 'failed' : { photosGathered: 0, preCapture: true } }), ai: aiStatus(unread ? null : false) }),
    ...over,
  });
}
/** What a person reads: the markup's text plus every aria-label / title. */
const words = (html: string) =>
  [html.replace(/<[^>]+>/g, ' '), ...(html.match(/(?:aria-label|title)="[^"]*"/g) ?? [])].join(' ');

test('1 · a thrown guest read is said on Today — on "coming", pointing at Guests — never "on track"', () => {
  assert.equal(pickHomeNext(UNREAD).kind, 'unread');
  // Whatever else is waiting (Papic, the AI offer), an unread list comes first.
  assert.equal(pickHomeNext({ ...UNREAD, papicReady: true, aiOffer: true }).kind, 'unread');
  const html = draw(true);
  const coming = slice(html, 'data-home-card-number="coming"', ['</a>']);
  // (3 Dec 2026: the panel says it as its fact — "Couldn’t read" over "guests".)
  assert.match(words(coming), /Couldn’t read\s+guests/, 'the "coming" number does not say the guest read failed');
  assert.match(html, /<a class="hc-ecard-num" data-home-card-number="coming"[^>]*href="\/dashboard\/e1\/guests"/, 'the failed "coming" does not open Guests');
  assert.doesNotMatch(words(html), /You are on track|Nothing is waiting|Nothing waits on you|Nothing needs you|done for today/i, 'a failed read read as success');
});

test('2 · the Guests widget says it could not load — one face, with Reload, never 0', () => {
  const html = board(true);
  // 🌐 23 Nov 2026 (owner, v5 drawing in the website look): the phone's Guests tile is retired — the board's card is the
  // ONE Guests widget at every width.
  assert.equal(count(html, 'data-home-tile="guests"'), 0, 'the retired Guests tile is back');
  for (const [marker, ends] of [
    ['data-home-card-key="guests"', ['data-home-card-key="budget"', 'data-home-card-key="sup"']],
  ] as const) {
    const w = slice(html, marker, [...ends]);
    assert.match(w, /[Cc]ouldn’t load/, `${marker}: does not say it could not load`);
    assert.match(w, /aria-label="Reload"/, `${marker}: offers no Reload`);
    assert.doesNotMatch(w, />0</, `${marker}: an unread count printed as 0`);
    assert.doesNotMatch(w, /> coming</, `${marker}: a "coming" count drawn from a read that did not happen`);
  }
});

test('3 · a failed money read is said, not hidden and not ₱0', () => {
  // On Today: "to pay" says so.
  assert.match(words(slice(draw(true), 'data-home-card-number="pay"', ['</a>'])), /Couldn’t read\s+the budget/, '"to pay" hides a failed money read');
  assert.equal(count(draw(false, READ, { control: fixtureControl('e1', { budget: null }) }), 'data-home-card-number="pay"'), 0, 'a budget not shared still shows "to pay"');
  const html = board(true);
  const budget = slice(html, 'data-home-card-key="budget"', ['data-home-card-key="guests"']);
  assert.ok(budget.length > 0, 'the Budget widget vanished like "not shared"');
  assert.match(budget, /Money couldn’t load/);
  assert.doesNotMatch(budget.replace(/not zero|not ₱0/g, ''), /₱0/);
  // …while "not shared" (budget === null) is still absent, as it was.
  const hidden = board(false, { control: fixtureControl('e1', { budget: null }) });
  assert.equal(count(hidden, 'data-home-tile="budget"') + count(hidden, 'data-home-card-key="budget"'), 0);
});

test('4 · a thrown service read prints "—", never a zero count', () => {
  const html = board(true);
  const row = html.slice(html.indexOf('data-home-services'));
  assert.equal(count(row, '>—<'), 2, 'Papic and Setnayan AI must each read "—"');
  assert.doesNotMatch(words(row), /\b0 (orders?|photos?)\b/);
});

test('the page hands a failed guest read to the picker as null — never as an empty list', () => {
  // Home = the page + the event's one Today reader (`lib/event-today-read.server.ts`).
  const page = src('page.tsx') + src('../../../lib/event-today-read.server.ts');
  assert.match(page, /guests: homeGuestsRead\(guests, guestsMeasured\),/);
  assert.match(page, /control=\{homeControl\}/, 'the measurements reach the render');
  assert.match(page, /money: moneyNow,/, 'the money read reaches the composer as read');
  assert.match(src('_components/home-control-faces.ts'), /i\.money === null\s*\?\s*'unread'/, 'a failed money read must arrive as "unread", not as no widget');
});
