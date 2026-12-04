/**
 * home-has-no-go-elsewhere-links.test.ts — H5 of the Home redraw (owner
 * 2026-09-28 "no go-edit-elsewhere links", 2026-10-07 HOME_AND_GUESTS H5; Maker
 * PR 4e). The Home's controls sit in place or are a button that opens the
 * thing: no "→" / "↗" link copy, no "View your full checklist →", no "Open the
 * list ↗", no "Edit in X". Checked on the RENDER, in every state, and on the
 * source of the files that draw the Home.
 *
 * RE-AIMED 2026-10-24 (owner-approved `home_control_center_2026-10-24_fable.html`): What's next is gone; the control
 * row's tiles and cards are doors BY RULING ("the upper parts are the ones that open to another page"), and the
 * Event Hub card carries the owner's own second button, "Edit in Maker" (24 Oct: *"Event Hub Maker / Event Hub itself,
 * two buttons"*) — the one "Edit in" this guard allows, by name.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard, drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1): Today is the name strip, the number line and the list. The
 * number line's three words are doors to their own page (`hc-ecard-num`, words + figure, like the countdown was); the
 * Event Hub widget — and its "Edit in Maker" — LEFT Today, so the Maker door is checked where the widget is mounted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { pickHomeNext, type HomeNextInput } from '@/lib/home-first-screen';
import { fixtureControl, fixtureControlUnread } from '@/lib/home-control-fixture';
import { drawBoard, drawHome, loadHome } from './home-render.harness';

test.before(loadHome);
const HERE = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => stripComments(readFileSync(join(HERE, ...rel.split('/')), 'utf8'));

const READ: HomeNextInput = { guide: null, hasDate: true, guests: { total: 14, unsent: 3 }, noun: 'wedding', papicReady: false, aiOffer: false };

/** The Home as the page draws it — `unread` = every read failed. */
function draw(unread: boolean, input: HomeNextInput = READ): string {
  const next = pickHomeNext(unread ? { ...input, guests: null } : input);
  return drawHome({ next, control: unread ? fixtureControlUnread('e1', { next }) : fixtureControl('e1', { next }) });
}
/** What a person reads: the markup's text plus every aria-label / title. */
const words = (html: string) =>
  [html.replace(/<[^>]+>/g, ' '), ...(html.match(/(?:aria-label|title)="[^"]*"/g) ?? [])].join(' ');

// "›" is allowed: a door's chevron marks the door, it does not send you to edit elsewhere. "Edit in Maker" is the owner's
// own button on the Event Hub widget (24 Oct) — allowed by name, and only that one.
const ARROWS = /[→↗»]|&rarr;|&#x2197;|\bEdit in\b(?! Maker\b)/;

test('no arrow link copy on the rendered Home — read, failed, and every Today', () => {
  const kinds: HomeNextInput[] = [
    READ,
    { ...READ, guide: { done: 9, total: 20, stageTitle: 'Invitation', stageDone: 4, stageTotal: 8 } },
    { ...READ, hasDate: false },
    { ...READ, guests: { total: 0, unsent: 0 } },
    { ...READ, guests: { total: 14, unsent: 0 }, papicReady: true },
    { ...READ, guests: { total: 14, unsent: 0 }, aiOffer: true },
    { ...READ, guests: { total: 14, unsent: 0 } },
  ];
  for (const k of kinds) {
    for (const unread of [false, true]) {
      const html = draw(unread, k);
      assert.doesNotMatch(words(html), ARROWS, `${pickHomeNext(k).kind}${unread ? ' (unread)' : ''}: a go-elsewhere arrow`);
    }
  }
  // Today draws no Maker door at all (the Event Hub widget left it) …
  assert.doesNotMatch(draw(false), /aria-label="(?:Edit in )?Maker"/, 'a Maker door is back on Today');
  // … and where the widget is mounted, the Maker door is on the Event Hub widget and nowhere else.
  const html = drawBoard({ control: fixtureControl('e1', { next: pickHomeNext(READ) }) });
  // ONCE, on the board's Event Hub card ("Edit in Maker") — since 23 Nov 2026 (owner, v5 drawing in the website look)
  // the board's cards are the ONE copy at every width; the phone tile's pen and the md card's copy are retired. It sits
  // on the Event Hub widget, which the loop below holds.
  const MAKER = /aria-label="(?:Edit in )?Maker"/g;
  assert.equal([...html.matchAll(MAKER)].length, 1, 'the Maker door is drawn somewhere other than the Event Hub widget');
  for (const at of [...html.matchAll(MAKER)].map((m) => m.index!)) {
    const before = html.slice(0, at);
    const owner = Math.max(before.lastIndexOf('data-home-tile="'), before.lastIndexOf('data-home-card-key="'));
    assert.match(html.slice(owner, owner + 30), /="hub"/, 'the Maker door sits on a widget other than the Event Hub');
  }
});

test('the Home\'s source draws no arrow link copy', () => {
  for (const file of ['home-first-screen.tsx', 'home-parts.tsx', 'home-control-row.tsx', 'home-tile.tsx', 'home-control-faces.ts']) {
    const text = src(`_components/${file}`);
    // String and JSX text only — not `=>` arrows in code.
    const copy = (text.match(/(['"`])(?:(?!\1)[^\\]|\\.)*\1|>[^<{}]+</g) ?? []).join(' ');
    assert.doesNotMatch(copy, ARROWS, `${file}: go-elsewhere copy`);
  }
});

test('every control on the Home is a button with icon + word, or a widget door', () => {
  const html = draw(false);
  const tags = html.match(/<(?:a|button) [^>]*>/g) ?? [];
  // The widgets are whole-tile / whole-card doors; their tiny actions and dots are named; everything else is an
  // ActionButton (class "ab …") with its word in aria-label. The ⓘ is InfoTip's own button.
  const plain = tags.filter(
    (t) => !/class="ab |class="hc-door"|class="hc-card-door"|class="hc-fig|class="hc-li"|class="hc-pay hc-more|class="hc-tiny|class="hc-dot|class="hc-today|class="home-tile|class="home-card|class="hc-ecard-cd"|class="hc-ecard-num"|class="hc-pin-fact"|class="hc-todo-words"|class="hc-todoline"|class="hc-memline"|class="et-open |class="et-link |class="et-more |class="et-unread |aria-label="About /.test(t),
  );
  // 📌 3 Dec 2026 ("TODAY, PLANNED SIMPLY"): the pinned row's facts (`hc-pin-fact`) are the panel's own doors, named by
  // their aria-label, woken only once the band has pinned.
  // ☀ RE-AIMED 20 Nov 2026 (Event Today, Focus shape — owner: "run like the Focus of Admin and Today of Suppliers"):
  // the To do rows became the one list's rows. A row's own press (`et-open`) opens it as a card where it sits — not a
  // door elsewhere; `et-more` is the plan's own row, `et-unread` a read that failed, `et-link` the open card's links.
  // 🎴 Home redraw 2026-11-02: the card's countdown (named), and the house list rows — the To do rows, its closing
  // line and the Memories line — words + › (`HomeCardRow`'s shape), each a door to its own page.
  // 🔢 1 Dec 2026: the mast's number line — "51 days · 96 coming · ₱44,550 to pay", each its own page's door.
  assert.deepEqual(plain, [], 'a control that is neither an ActionButton nor a Home widget door');
  for (const t of tags.filter((x) => /class="(ab |hc-door|hc-card-door|hc-tiny|hc-dot|hc-today|hc-ecard-cd)/.test(x))) assert.match(t, /aria-label="[^"]+"/, `an unnamed control: ${t}`);
});
