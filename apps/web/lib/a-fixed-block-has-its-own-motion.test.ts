/**
 * a-fixed-block-has-its-own-motion.test.ts — ANIMATE FOR THE FIXED BLOCKS A GUEST REALLY SEES.
 *
 * Owner's rule (2026-10-09, verbatim): "there should always be animate and background?" → "yes that is what we are
 * doing. giving the freedom to fix their event hub." Controller's rulings (2026-10-10): the look is kept in
 * `events.style_preferences.block_looks`; absent = today's page; fixed lists only, through one strict reader; a
 * guest's page byte-identical unless something is stored; no new wrapper; the "did this change?" check must count
 * the new key; only the four blocks with ONE real root — the six the canvas draws as SAMPLES stay grey and say why.
 *
 * Held here:
 *   1 · THE READER IS STRICT — four blocks, and only what the Event Hub's own motion reader keeps.
 *   2 · THE RULES ARE THE EVENT HUB'S OWN — inside its two gates, a timed Build in waiting for the page's observer,
 *       a scroll one on the block's own trip; nothing at all when nothing moves.
 *   3 · THE DRAFT CARRIES IT, COUNTS IT AND NAMES IT — and an empty look is no look.
 *   4 · A GUEST'S PAGE — a mark only for a block that has a look, the one style only when there is a rule.
 *   5 · THE TOOLBAR — Animate live on the four; the six samples grey, each naming the thing; E-Gifts only when real.
 *   6 · FIRST LOAD — the files the Maker loads first carry only the key; the reader, the rules and the rows are lazy.
 *
 * Sabotages seen red (each restored): the reader keeping a made-up motion · a sample given a look · the draft
 * dropping the key · a block look not counted as a change · a mark served to every guest · the gate left open · a
 * sample's Animate live.
 *
 * 🪑 2026-10-10 — A SAMPLE MADE REAL: YOUR SEAT (controller: its real block is one root in one place in the page, so
 * the look is kept against THAT and the canvas's sample is addressed by the same rule). Held in §1 (the list), §2
 * (a block Me draws has no chapter, so its timed Build in is bound there too), §3 (counted), §4 (the mark rides with
 * the real block into both of its slots, and stands before the canvas's sample) and §5 (five samples stay grey).
 * Sabotages seen red: the mark left out of the real block · the mark dropped before the sample · the no-chapter arm
 * removed · Your seat put back among the samples.
 *
 * 🎫 2026-10-10 — …AND THE DIGITAL PASS. Each guest's own is `GuestTicket`, first on Me: one root, already named. The
 * mark is made where the ticket is mounted (`app/[slug]/page.tsx`) and handed to the ticket, which puts it before its
 * root only when it draws a TICKET; the canvas's sample stands behind the same mark. ⚓ The door's own lift
 * (`[data-motion='pass']:target`) still plays: the block's motion is written for every moment but that one. Held in
 * §1 · §2 · §3 · §4 · §5. Sabotages seen red: the ticket mounted without its mark · the mark put before the reply
 * button too · the block's motion out-ranking the door's lift · the pass put back among the samples.
 *
 * 🖼 2026-10-10 — …AND PHOTOS OF YOU, ANIMATE ONLY (owner, verbatim: "animate only"). Each guest's own is
 * `PhotosOfYouGallery`: one root, one mount (`site-body.tsx`), on The Day and after it. Its root is the gallery's dark
 * card, so it takes NO Background: the reader refuses a stored `g`, the save carries none, no ground rule is written,
 * and the toolbar's Background stays grey on it with the part's own line. An opened photo is drawn inside that root
 * over the whole screen, so what keeps moving stands still while one is open. Held in §1 · §2 · §3 · §4 · §5.
 * Sabotages seen red: a stored ground kept for it · the gallery mounted without its mark · the while-open rules left
 * out · the while-open rule dropping the timed Build in (it would replay on closing a photo) · Background made live
 * on it · Photos of you put back among the samples.
 *
 * 📣 2026-10-12 — …AND ANNOUNCEMENTS (owner's go, "sample blocks"). Drawn by the guest tree's LAYOUT (its own mark
 * and its own style, `announcement-look.tsx`), never in a chapter, and stuck to the screen on the day — so there
 * nothing that follows the scroll plays. Held in §1 · §2 · §3 · §4 · §5. Sabotages seen red: the layout mounting the
 * look after the block · the mark not the last thing before the block · the stuck rule taken out.
 *
 * 👗 2026-10-12 — …AND WHAT TO WEAR. The dress code's own "you" panel, on Welcome or in Me (never both): the widget
 * draws the mark only when it draws. Held in §1 · §2 · §3 · §4 · §5. Sabotages seen red: the mark parted from the
 * wear part's root · Me mounted without the mark · What to wear left out of the no-chapter list.
 *
 * 📺 2026-10-12 — …AND THE LIVE HUB, ANIMATE ONLY (both its pieces are dark cards — the Photos of you reason). One mark
 * before the arrangement, or before each piece of Player and wall — no wrapper — and the wall opens a photo inside
 * itself. With it the canvas has no samples left. Held in §1 · §2 · §3 · §4 · §5. Sabotages seen red: the mark
 * dropped from the guest's wall · a Background made possible on it · the while-open rule losing its no-chapter arm.
 *
 * Lives in `lib/` because node's test glob does not descend into `[eventId]`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { NO_VIEW_GATE_OPEN } from './element-style';
import {
  BLOCK_EMPTY_WHY,
  BLOCK_GATE_OPEN,
  BLOCK_GROUNDS,
  BLOCK_MOTION_ONLY,
  BLOCK_LOOKS_MESSAGE,
  BLOCK_LOOKS_PREF_KEY,
  BLOCK_LOOKS_STYLE_ATTR,
  BLOCK_LOOK_BLOCKS,
  BLOCK_MARK_ATTR,
  BLOCK_SAMPLE_WHY,
  blockLooksCss as blockLooksCssAll,
  blockLooksWith,
  blockOfCanvas,
  blockSelector,
  blockTakesGround,
  readBlockLooks,
} from './block-looks';
import { MAKER_PARTS, makerPartToolWhy, makerPartToolWorks, type MakerPartKey } from './maker-parts';
import { hubDraftCountedChanges, mergeHubDraft, planHubDraftApply, sanitizeHubDraft, type HubLiveState } from './hub-draft';

const WEB = join(__dirname, '..');
const raw = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
/* 🧭 The page's rules for an engine WITH scroll timelines — what every check below reads. Since F12 (2026-10-16) a
   second, separate block follows for an engine without them (its arrival alone); test 2b reads that one. */
const NO_VIEW_SPLIT = `\n${NO_VIEW_GATE_OPEN}\n`;
const blockLooksCss = (looks: Parameters<typeof blockLooksCssAll>[0]) => blockLooksCssAll(looks).split(NO_VIEW_SPLIT)[0]!;
const noViewOf = (looks: Parameters<typeof blockLooksCssAll>[0]) => blockLooksCssAll(looks).split(NO_VIEW_SPLIT)[1] ?? '';
const src = (rel: string) => stripComments(raw(rel));
const L = 'app/dashboard/[eventId]/launch/_components';

test('1 · the reader is strict: the real blocks, and only what the Event Hub’s motion reader keeps', () => {
  assert.equal(BLOCK_LOOKS_PREF_KEY, 'block_looks');
  /* 🔁 RE-AIMED 2026-10-10 (a sample made real): Your seat joined the four — each guest's own is ONE root in one
     place in the page (`seatBlock`, §4), so a look kept for it reaches a guest. The claim is the same: only a block
     with one real root is listed. */
  /* 🔁 RE-AIMED 2026-10-10 (owner: "animate only"): Photos of you joined — each guest's own is ONE root in one mount
     (§4). The claim is the same: only a block with one real root is listed. */
  /* 🔁 RE-AIMED 2026-10-12 (the last three samples made real): Announcements, What to wear (`f:look`) and the Live
     hub joined — each guest's own is ONE root wherever it is drawn (§4). The claim is the same. */
  assert.deepEqual([...BLOCK_LOOK_BLOCKS], ['entourage', 'details', 'gifts', 'spotlight', 'find_your_seat', 'pass', 'photos_of_you', 'announcements', 'look', 'live_hub']);
  assert.equal(blockOfCanvas('f:announcements'), 'announcements');
  assert.equal(blockOfCanvas('f:look'), 'look');
  assert.equal(blockOfCanvas('f:live_hub'), 'live_hub');
  assert.equal(blockOfCanvas('f:find_your_seat'), 'find_your_seat');
  assert.equal(blockOfCanvas('f:pass'), 'pass');
  assert.equal(blockOfCanvas('f:photos_of_you'), 'photos_of_you');
  /* 🖼 …and it is the ONE block that only moves: a motion is kept as any block's is; a background never, in any
     spelling, alone or beside a motion — and the save does not carry one on. */
  /* 🔁 RE-AIMED 2026-10-12: the Live hub only moves too — its wall IS the gallery's dark card (`sn-gal`) and its
     player the ink card, light words on both (Photos of you's reason, owner 2026-10-10: "animate only"). */
  assert.deepEqual([...BLOCK_MOTION_ONLY], ['photos_of_you', 'live_hub']);
  assert.equal(blockTakesGround('photos_of_you'), false);
  assert.equal(blockTakesGround('live_hub'), false);
  for (const b of BLOCK_LOOK_BLOCKS) assert.equal(blockTakesGround(b), b !== 'photos_of_you' && b !== 'live_hub', b);
  for (const g of BLOCK_GROUNDS) {
    assert.deepEqual(readBlockLooks({ block_looks: { live_hub: { g } } }), {}, `the Live hub kept a background (${g})`);
    assert.equal(blockLooksCss({ live_hub: { g } } as never), '', `a ground rule is written for the Live hub (${g})`);
  }
  assert.deepEqual(blockLooksWith({ block_looks: { live_hub: { g: 'frost' } } }, 'live_hub', { in: { fade: true } }), { live_hub: { motion: { in: { fade: true } } } });
  const LIVE_WALL = src('app/[slug]/_components/live-wall-block.tsx');
  assert.equal((LIVE_WALL.match(/<section\s+aria-label="Memory lane"\s+className="sn-gal /g) ?? []).length, 2, 'the live wall is no longer the dark gallery card: re-ask whether it takes a Background');
  assert.match(src('app/[slug]/_components/watch-live-block.tsx'), /bg-ink px-4 py-3/, 'the player is no longer the ink card: re-ask whether the Live hub takes a Background');
  assert.deepEqual(readBlockLooks({ block_looks: { photos_of_you: { motion: { in: { fade: true, move: 'below' } } } } }), { photos_of_you: { motion: { in: { fade: true, move: 'below' } } } });
  for (const g of [...BLOCK_GROUNDS, 'paper', 'dark', true, { g: 'frost' }]) {
    assert.deepEqual(readBlockLooks({ block_looks: { photos_of_you: { g } } }), {}, `Photos of you kept a background (${JSON.stringify(g)})`);
    assert.deepEqual(readBlockLooks({ block_looks: { photos_of_you: { g, motion: { in: { fade: true } } } } }), { photos_of_you: { motion: { in: { fade: true } } } });
  }
  assert.deepEqual(blockLooksWith({ block_looks: { photos_of_you: { g: 'frost' } } }, 'photos_of_you', { in: { fade: true } }), { photos_of_you: { motion: { in: { fade: true } } } });
  assert.deepEqual(blockLooksWith({ block_looks: { photos_of_you: { g: 'frost', motion: { in: { fade: true } } } } }, 'photos_of_you', null), {});
  for (const g of BLOCK_GROUNDS) assert.equal(blockLooksCss({ photos_of_you: { g } } as never), '', `a ground rule is written for Photos of you (${g})`);
  /* Each is a block the Maker frames — and the samples are not among them. */
  const canvases = new Set(Object.values(MAKER_PARTS).map((p) => p.canvas));
  for (const b of BLOCK_LOOK_BLOCKS) assert.ok(canvases.has(`f:${b}`), `${b} is no block of the Maker’s`);
  for (const sample of Object.keys(BLOCK_SAMPLE_WHY)) {
    assert.ok(canvases.has(sample), `${sample} is no part`);
    assert.equal(blockOfCanvas(sample), null, `${sample} is a sample: a look kept for it would never reach a guest`);
  }
  assert.equal(blockOfCanvas('f:entourage'), 'entourage');
  for (const not of ['w:schedule', 'f:hero', 'f:rsvp', 'p:wall', 'entourage', null, undefined]) assert.equal(blockOfCanvas(not), null);

  const read = readBlockLooks({
    qr: { shape: 'dots' },
    block_looks: {
      entourage: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle', delay: 'short' } },
      details: { motion: { in: { fade: 'yes', move: 'sideways' }, during: 'spin', out: { fade: true } } } /* nothing listed; an Out without the scroll is dropped */,
      gifts: { motion: { timeline: 'scroll', in: { blur: true }, out: { fade: true, size: 'grow' }, during: 'drift', animation: 'x 1s; } body{display:none' } },
      spotlight: { motion: 'fast' },
      hero: { motion: { in: { fade: true } } } /* not a block: not kept (🔁 2026-10-12: was `announcements`, a sample then) */,
      __proto__: { motion: { in: { fade: true } } },
    },
  });
  assert.deepEqual(read, {
    entourage: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle', delay: 'short' } },
    gifts: { motion: { in: { blur: true }, during: 'drift', timeline: 'scroll', out: { fade: true, size: 'grow' } } },
  });
  for (const none of [null, undefined, 'x', [], {}, { block_looks: null }, { block_looks: [] }, { block_looks: { entourage: null } }, { block_looks: { entourage: { motion: {} } } }]) assert.deepEqual(readBlockLooks(none), {});
});

test('2b 🧭 an engine without scroll timelines gets the block’s ARRIVAL alone — never its Build out (F12)', () => {
  const both = { in: { fade: true, move: 'below' }, during: 'drift', timeline: 'scroll', out: { fade: true, size: 'grow' } } as const;
  const nv = noViewOf(readBlockLooks({ block_looks: { gifts: { motion: both }, entourage: { motion: { in: { fade: true }, speed: 'gentle', delay: 'short' } } } }));
  assert.ok(nv.endsWith('\n}}'), nv);
  assert.match(nv, /el-in-/, 'no arrival where there are no scroll timelines');
  assert.match(nv, /el-during-drift/, 'the Drift is a clock loop — it plays there too');
  assert.match(nv, /1\.8s cubic-bezier\(0\.22, 0\.61, 0\.36, 1\) 0\.3s backwards el-in-fade/, 'the timed arrival keeps its own seconds and Delay');
  assert.doesNotMatch(nv, /el-out-|animation-timeline|animation-range/, 'a Build out or a timeline where the engine has none');
  assert.equal(noViewOf(readBlockLooks({ block_looks: { gifts: { motion: { timeline: 'scroll', out: { fade: true } } } } })), '', 'only a Build out → nothing there');
});

test('2 · the rules are the Event Hub’s own: both gates, a timed Build in waits for the observer, nothing when still', () => {
  assert.equal(blockLooksCss({}), '');
  assert.equal(blockLooksCss(readBlockLooks({ block_looks: { entourage: {} } })), '');
  /* The gate is the Event Hub's, word for word — an engine that fails either shows every block at rest. */
  assert.ok(raw('lib/element-style.ts').includes(`const GATE_OPEN = '${BLOCK_GATE_OPEN}';`), 'the block’s gate is not the Event Hub’s own');
  assert.equal(BLOCK_GATE_OPEN, '@supports (animation-timeline: view()){@media (prefers-reduced-motion: no-preference){');

  const timed = blockLooksCss(readBlockLooks({ block_looks: { entourage: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle' } } } }));
  assert.ok(timed.startsWith(`${BLOCK_GATE_OPEN}\n`) && timed.endsWith('\n}}'), 'a rule is written outside the gates');
  const at = blockSelector('entourage');
  assert.equal(at, ':is([data-block-mark="entourage"] + :not([data-maker-section]), [data-block-mark="entourage"] + [data-maker-section] + *)');
  const lines = timed.split('\n').slice(1, -1);
  assert.equal(lines.length, 2);
  /* Until the guest gets there the block RESTS, visible (a `0s none none` slot — never a hidden first frame)… */
  assert.ok(lines[0]!.startsWith(`${at}:not(#el-own){animation:0s none none,`), lines[0]);
  /* …and plays once the page's one observer marks the chapter it sits in. */
  assert.ok(lines[1]!.startsWith(`.pahina-in ${at}:not(#el-own),.pahina-in${at}:not(#el-own){animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), lines[1]);

  /* 👤 A BLOCK ME DRAWS HAS NO CHAPTER (Your seat, where a guest's bar has Me): Me is a sibling of the chapters
     article, and the page's one observer marks chapters and scenes only — so the timed rule is bound there as well,
     or the Build in would be seen in the Maker and never by a guest. Inside a chapter it still waits for the mark. */
  const seat = blockLooksCss(readBlockLooks({ block_looks: { find_your_seat: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle' } } } })).split('\n').slice(1, -1);
  const seatAt = `${blockSelector('find_your_seat')}:not(#el-own)`;
  assert.equal(seat.length, 2);
  assert.ok(seat[0]!.startsWith(`${seatAt}{animation:0s none none,`), seat[0]);
  assert.ok(seat[1]!.startsWith(`.pahina-in ${seatAt},.pahina-in${seatAt},${seatAt}:not([data-pahina-chapters] *){animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), seat[1]);
  /* The two facts that arm leans on: Me is filed with no chapters, and the observer marks nothing else. */
  const PAGE = src('app/[slug]/_components/site-body.tsx');
  const me = PAGE.slice(PAGE.indexOf("group('me', ("), PAGE.indexOf("group('me', (") + 200);
  assert.match(me, /^group\('me', \(\s*<div data-me-stage=""/, 'Me is no longer filed where this test looks');
  assert.match(PAGE, /<div data-me-stage=""[\s\S]*?\{tableOnMe \? seatBlock : null\}[\s\S]*?<\/div>\s*\)\) : null\}/, 'Me became a chapter (or the seat left it): re-walk the no-chapter arm');
  const OBSERVER = raw('app/[slug]/_components/pahina-motion.tsx');
  assert.ok(OBSERVER.includes("var sel='.sn-editorial [data-pahina-chapters] > *';") && OBSERVER.includes("var hsel='.hub-canvas, style[data-hub-els]';"), 'the observer marks something new — a block in Me may no longer need its own arm');

  /* 🎫 THE PASS is Me's too (no chapter: the same arm) — and ⚓ THE DOOR'S OWN LIFT STAYS: when the day's "Show your
     ticket" lands on `#site-pass`, `[data-motion='pass']:target` lifts the ticket so it reads as the thing to show at
     the door. A block's rule would out-rank that one (an id's worth of specificity), so every arm of the pass's motion
     is written for every moment BUT that one. */
  const pass = blockLooksCss(readBlockLooks({ block_looks: { pass: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle' } } } })).split('\n').slice(1, -1);
  const passAt = `${blockSelector('pass')}:not(#el-own):not(:target)`;
  assert.equal(pass.length, 2);
  assert.ok(pass[0]!.startsWith(`${passAt}{animation:0s none none,`), pass[0]);
  assert.ok(pass[1]!.startsWith(`.pahina-in ${passAt},.pahina-in${passAt},${passAt}:not([data-pahina-chapters] *){animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), pass[1]);
  for (const line of pass) assert.equal(line.split('{')[0]!.split(':not(:target)').length - 1, line.split('{')[0]!.split(':not(#el-own)').length - 1, 'an arm of the pass’s motion reaches the pass while the address points at it');
  assert.match(raw('app/globals.css'), /\[data-motion='pass'\]:target \{\s*animation: sn-pass-lift var\(--sn-dur-enter\) var\(--sn-ease-out\) backwards;\s*\}/, 'the door’s lift is gone (or renamed): the pass’s `:not(:target)` guards nothing');
  /* No other block is kept from its target (none is one). */
  assert.doesNotMatch(blockLooksCss(readBlockLooks({ block_looks: { entourage: { motion: { in: { fade: true } } }, find_your_seat: { motion: { in: { fade: true } } }, photos_of_you: { motion: { in: { fade: true } } } } })), /:target/);

  /* 🖼 PHOTOS OF YOU is a chapter's own child on The Day and after it (`a-sample-block-look-reaches-the-real-page`
     draws both), so its timed Build in waits for the observer like the March's: the same two lines, no no-chapter arm. */
  const photosAt = `${blockSelector('photos_of_you')}:not(#el-own)`;
  const photos = (motion: unknown) => blockLooksCss(readBlockLooks({ block_looks: { photos_of_you: { motion } } })).split('\n').slice(1, -1);
  const rise = photos({ in: { fade: true, move: 'below' }, speed: 'gentle' });
  assert.equal(rise.length, 2, 'a timed Build in alone ends by itself: nothing more is written');
  assert.ok(rise[0]!.startsWith(`${photosAt}{animation:0s none none,`), rise[0]);
  assert.ok(rise[1]!.startsWith(`.pahina-in ${photosAt},.pahina-in${photosAt}{animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), rise[1]);
  /* 🖼 AN OPENED PHOTO IS DRAWN INSIDE THE BLOCK'S ROOT, OVER THE WHOLE SCREEN (`fixed inset-0`). An element being
     moved becomes the box its `fixed` children are measured from — measured in Chromium, 2026-10-10, 375 × 812, a
     300 px card: with Drift, or following the scroll, the opened photo's backdrop was the CARD (335 × 300), not the
     screen. So while something modal is open in the block, what KEEPS moving is taken out — written after the two
     lines above, one step more exact — and with these rules the backdrop measured 375 × 812 in every case. */
  const OPEN = ':has([aria-modal="true"])';
  const drift = photos({ in: { fade: true, move: 'below' }, speed: 'gentle', during: 'drift' });
  assert.equal(drift.length, 4);
  assert.match(drift[0]!, /el-during-drift/);
  assert.match(drift[1]!, /el-in-rise, 7s ease-in-out 0s infinite alternate el-during-drift/);
  assert.ok(drift[2]!.startsWith(`${photosAt}${OPEN}{animation:0s none none,`), drift[2]);
  /* The timed Build in STAYS in the list (it has ended; taken out, it would play again each time a photo is closed
     — seen in the same measurement: only Drift starts again on closing). Drift does not. */
  assert.ok(drift[3]!.startsWith(`.pahina-in ${photosAt}${OPEN},.pahina-in${photosAt}${OPEN}{animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), drift[3]);
  for (const line of drift.slice(2)) assert.doesNotMatch(line, /el-during-drift|infinite/, 'the block still drifts while a photo is open');
  /* Following the scroll: every slot is bound to it, so none is left while a photo is open. */
  const followed = photos({ timeline: 'scroll', in: { fade: true }, out: { fade: true }, during: 'drift' });
  assert.equal(followed.length, 4);
  for (const line of followed.slice(0, 2)) assert.match(line, /animation-timeline:view\(\), auto, view\(\)/);
  for (const line of followed.slice(2)) {
    assert.ok(line.includes(`${photosAt}${OPEN}`), line);
    assert.doesNotMatch(line, /view\(\)|el-in-|el-out-|el-during-/, 'something bound to the scroll is left while a photo is open');
  }
  /* The two facts the rule leans on: the gallery draws its opened photo INSIDE its root, and that photo's card says
     it is modal. (Moved out of the root, or no longer modal: the rule matches nothing — re-walk it.) */
  const GALLERY = src('app/[slug]/_components/photos-of-you-gallery.tsx');
  assert.match(GALLERY, /<section aria-label="Memories of you" className="sn-gal p-5 sm:p-6">[\s\S]*?\{opened \? \(\s*<OpenedPhoto[\s\S]*?\) : null\}\s*<\/section>\s*\);\s*\}/, 'the opened photo is no longer drawn inside the gallery’s root');
  // …and that is the shared viewer, handed on as it is (it only adds the fresh address of a photo that failed).
  assert.match(GALLERY, /function OpenedPhoto\([\s\S]*?return <GalleryLightbox \{\.\.\.viewer\}[^>]*\/>;\s*\}/);
  assert.match(src('app/_components/gallery/gallery-lightbox.tsx'), /className="sn-gal-scrim fixed inset-0 [^"]*"[\s\S]{0,200}role="dialog"\s+aria-modal="true"/, 'the lightbox is no longer a fixed, modal card');
  /* No other block's rules are changed by this (none opens anything inside itself).
     🔁 RE-AIMED 2026-10-12: but the Live hub's wall does — the same lightbox, inside its root (held below). */
  for (const b of BLOCK_LOOK_BLOCKS) {
    if (b === 'photos_of_you' || b === 'live_hub') continue;
    assert.doesNotMatch(blockLooksCss(readBlockLooks({ block_looks: { [b]: { motion: { timeline: 'scroll', in: { fade: true }, during: 'drift' } } } })), /aria-modal/, b);
  }

  /* 📣 2026-10-12 — THE THREE BLOCKS DRAWN OUTSIDE A CHAPTER, or that can be: Announcements (the layout's — never in
     one), What to wear in Me, the Live hub's pieces on a stranger's page. Each is bound the no-chapter way too. */
  for (const b of ['announcements', 'look', 'live_hub'] as const) {
    const at = `${blockSelector(b)}:not(#el-own)`;
    const lines = blockLooksCss(readBlockLooks({ block_looks: { [b]: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle' } } } })).split('\n').slice(1, -1);
    assert.equal(lines.length, 2, b);
    assert.ok(lines[1]!.startsWith(`.pahina-in ${at},.pahina-in${at},${at}:not([data-pahina-chapters] *){animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), `${b}: ${lines[1]}`);
  }
  /* 🖼 THE LIVE WALL OPENS A PHOTO INSIDE ITSELF — the gallery's own lightbox, in its root — so while one is open what
     keeps moving stands still, as for Photos of you; and since the live hub can stand outside a chapter, the timed
     Build in keeps its no-chapter arm there too (dropped, it would play again as the photo closes). */
  const liveAt = `${blockSelector('live_hub')}:not(#el-own)`;
  const liveDrift = blockLooksCss(readBlockLooks({ block_looks: { live_hub: { motion: { in: { fade: true, move: 'below' }, speed: 'gentle', during: 'drift' } } } })).split('\n').slice(1, -1);
  assert.equal(liveDrift.length, 4);
  assert.ok(liveDrift[2]!.startsWith(`${liveAt}${OPEN}{animation:0s none none,`), liveDrift[2]);
  assert.ok(liveDrift[3]!.startsWith(`.pahina-in ${liveAt}${OPEN},.pahina-in${liveAt}${OPEN},${liveAt}${OPEN}:not([data-pahina-chapters] *){animation:1.8s cubic-bezier(0.22, 0.61, 0.36, 1) 0s backwards el-in-rise,`), liveDrift[3]);
  for (const line of liveDrift.slice(2)) assert.doesNotMatch(line, /el-during-drift|infinite/, 'the live hub still drifts while a photo is open');
  assert.match(src('app/[slug]/_components/live-wall-block.tsx'), /<section\s+aria-label="Memory lane"\s+className="sn-gal p-5 sm:p-6"\s*>(?:(?!<\/section>)[\s\S])*?\{opened \? \(\s*<GalleryLightbox[\s\S]*?\) : null\}[\s\S]*?<\/section>\s*\);\s*\}/, 'the wall’s opened photo is no longer drawn inside its root');
  /* 📌 ANNOUNCEMENTS RIDE STUCK TO THE SCREEN ON THE DAY (the layout's `sticky top-0`): there a motion that follows the
     scroll would hold the coordinator's words wherever their trip stopped — half gone. So while the block is the
     sticky wrapper's child, nothing follows the scroll; a timed Build in and Drift are left alone. */
  const STUCK = ':is(.sticky > *)';
  const annAt = `${blockSelector('announcements')}:not(#el-own)`;
  const annScroll = blockLooksCss(readBlockLooks({ block_looks: { announcements: { motion: { timeline: 'scroll', in: { fade: true }, out: { fade: true } } } } })).split('\n').slice(1, -1);
  assert.equal(annScroll.length, 4);
  for (const line of annScroll.slice(0, 2)) assert.match(line, /view\(\)/);
  assert.ok(annScroll[2]!.startsWith(`${annAt}${STUCK}{`), annScroll[2]);
  assert.ok(annScroll[3]!.startsWith(`.pahina-in ${annAt}${STUCK},.pahina-in${annAt}${STUCK},${annAt}${STUCK}:not([data-pahina-chapters] *){`), annScroll[3]);
  for (const line of annScroll.slice(2)) assert.doesNotMatch(line, /view\(\)|el-in-|el-out-/, 'something bound to the scroll still plays on the stuck announcement');
  /* …a timed one has nothing that follows the scroll: nothing more is written. */
  assert.equal(blockLooksCss(readBlockLooks({ block_looks: { announcements: { motion: { in: { fade: true }, during: 'drift' } } } })).split('\n').slice(1, -1).length, 2);
  /* The fact it leans on: on the day the block's root is the sticky wrapper's own child (mark and style beside it). */
  /* 🗄 EV1 (2026-10-28): the card draws the sticky wrapper itself — it fetches its words, so it is the one that knows
     whether there is anything to wrap — and the layout hands it the look as a slot. */
  /* (2026-10-30: the wrapper also pads its top by the iPhone's inset — it is the page's first row — and stays the
     `sticky` box on the day: `the-hub-clears-the-island.test.ts`.) */
  const LAYOUT = src('app/[slug]/layout.tsx');
  assert.match(LAYOUT, /look=\{<AnnouncementLook stylePreferences=\{stylePreferences\} \/>\}/, 'the announcement’s look left the layout’s hand-over');
  assert.match(src('app/[slug]/_components/day-of-announcement.tsx'), /<div data-safe-x="" className=\{`pt-\[env\(safe-area-inset-top,0px\)\] \$\{stage === 'live' \? 'sticky top-0 z-50' : ''\}`\}>\s*\{look\}\s*\{card\}\s*<\/div>/, 'the announcement left the sticky wrapper (or its look left it): re-walk the stuck rule');
  /* No other block is held still by being stuck. */
  for (const b of BLOCK_LOOK_BLOCKS) {
    if (b === 'announcements') continue;
    assert.doesNotMatch(blockLooksCss(readBlockLooks({ block_looks: { [b]: { motion: { timeline: 'scroll', in: { fade: true } } } } })), /\.sticky/, b);
  }

  /* Following the scroll: the block's own trip across the screen, in and out, and Drift between. */
  const scroll = blockLooksCss(readBlockLooks({ block_looks: { details: { motion: { timeline: 'scroll', in: { fade: true, move: 'left' }, out: { fade: true }, during: 'drift' } } } }));
  assert.match(scroll, /animation-timeline:view\(\), auto, view\(\);animation-range:entry 0% cover 30%, normal, exit 0% exit 100%/);
  assert.match(scroll, /el-during-drift/);
  /* ↔ A block that travels sideways must not widen the page. */
  assert.match(scroll, /^:has\(> \[data-block-mark="details"\]\)\{overflow-x:clip\}$/m);
  assert.doesNotMatch(timed, /overflow-x/);
  /* Nothing a person typed can be in it: the declarations are the Event Hub's closed sets. */
  const evil = blockLooksCss(readBlockLooks({ block_looks: { gifts: { motion: { in: { fade: true }, speed: '1s; } body{display:none} .x{', delay: 'url(x)' } } } }));
  assert.doesNotMatch(evil, /display:none|url\(/);
});

test('3 · the draft carries it, counts it and names it; an empty look is no look', () => {
  const look = { entourage: { motion: { in: { fade: true } } }, later: { g: 'frost' } };
  const part = sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: look, anything_else: 1 } } });
  assert.deepEqual(part?.events.style_preferences, { [BLOCK_LOOKS_PREF_KEY]: look }, 'the draft’s cleaner drops the blocks’ looks (or keeps a key that is not the Maker’s)');
  for (const bad of ['x', 3, null, [1]]) assert.equal(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: bad } } })?.events.style_preferences, undefined);
  /* A QR save laid over it keeps it (the part is merged key by key). */
  const merged = mergeHubDraft(part!, sanitizeHubDraft({ events: { style_preferences: { qr: { pattern: 'dots' } } } })!);
  assert.deepEqual((merged.events.style_preferences as Record<string, unknown>)[BLOCK_LOOKS_PREF_KEY], look);

  /* COUNTED: a block look that differs from live is one change in the Apply count… */
  const live = { events: { style_preferences: {} }, widgets: {} } as unknown as HubLiveState;
  const counted = (draft: ReturnType<typeof sanitizeHubDraft>) => hubDraftCountedChanges(planHubDraftApply(draft, live, false));
  const moved = counted(part!);
  assert.equal(moved.length, 1, 'a block’s look does not move the Apply count');
  /* 💎 RE-AIMED 2026-10-18 (owner 2026-10-16: *"all animate, effects, styles, accents are pro"*): a block's MOTION is
     Animate — held at Apply for a couple without Pro, written for one with it; its background stays free. */
  assert.equal(moved[0]!.held, true, 'a block’s new motion went live for a free couple — Animate is Pro');
  assert.equal(hubDraftCountedChanges(planHubDraftApply(part!, live, true))[0]!.held, false, 'a Pro couple’s block motion was held');
  const ground = counted(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: { later: { g: 'frost' } } } } }));
  assert.equal(ground.length, 1);
  assert.equal(ground[0]!.held, false, 'a block’s background is held — a background is free');
  /* …and so is a look for a sample made real (Your seat): one change, Pro. */
  const seated = counted(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: { find_your_seat: { motion: { in: { fade: true } } } } } } }));
  assert.equal(seated.length, 1, 'Your seat’s look does not move the Apply count');
  assert.equal(seated[0]!.held, true);
  const ticketed = counted(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: { pass: { motion: { in: { fade: true } } } } } } }));
  assert.equal(ticketed.length, 1, 'the pass’s look does not move the Apply count');
  assert.equal(ticketed[0]!.held, true);
  const pictured = counted(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: { photos_of_you: { motion: { in: { fade: true } } } } } } }));
  assert.equal(pictured.length, 1, 'Photos of you’s motion does not move the Apply count');
  assert.equal(pictured[0]!.held, true);
  /* 📣 …and the three made real 2026-10-12: one change each, Pro. */
  for (const b of ['announcements', 'look', 'live_hub']) {
    const c = counted(sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: { [b]: { motion: { in: { fade: true } } } } } } }));
    assert.equal(c.length, 1, `${b}’s motion does not move the Apply count`);
    assert.equal(c[0]!.held, true);
  }
  /* …and a look put back to nothing (an empty object over none) is not. */
  const still = sanitizeHubDraft({ events: { style_preferences: { [BLOCK_LOOKS_PREF_KEY]: {} } } });
  assert.equal(still ? counted(still).length : 0, 0, 'an empty look counts as a change');
  /* NAMED for what it is — never "Your QR code". */
  assert.match(src('lib/hub-draft.ts'), /!\(QR_STYLE_PREF_KEY in item\.value\) && item\.value\.block_looks\) return 'How your blocks look';/);
  assert.match(src('lib/hub-draft-change-lines.ts'), /if \(!qrMoved && isPlainObjectValue\(item\.value\) && 'block_looks' in item\.value\) return \{ place: 'Event Hub', what: 'How a block looks' \};/);

  /* THE SAVE keeps what it does not know, and "still" leaves no motion behind. */
  const prefs = { [BLOCK_LOOKS_PREF_KEY]: look };
  assert.deepEqual(blockLooksWith(prefs, 'details', { in: { blur: true } }), { ...look, details: { motion: { in: { blur: true } } } });
  assert.deepEqual(blockLooksWith(prefs, 'entourage', null), { later: { g: 'frost' } });
  assert.deepEqual(blockLooksWith({}, 'gifts', null), {});
  assert.deepEqual(blockLooksWith({ [BLOCK_LOOKS_PREF_KEY]: { gifts: { g: 'frost', motion: { in: { fade: true } } } } }, 'gifts', null), { gifts: { g: 'frost' } });
});

test('4 · a guest’s page: a mark only for a block that has a look, and the one <style> only when there is a rule', () => {
  const BODY = src('app/[slug]/_components/site-body.tsx');
  assert.match(BODY, /const blockLooks = readBlockLooks\(\(event as \{ style_preferences\?: unknown \}\)\.style_preferences\);/);
  /* The mark: on the Maker's canvas always; for a guest ONLY when that block has a look — so a page with none is
     byte-identical to before. `hidden`, like the Maker's own marker: out of layout and out of the rhythm. */
  assert.match(BODY, /const blockMark = \(block: BlockLookBlock\) => \(isEditorCanvas \|\| blockLooks\[block\] \? <span hidden \{\.\.\.\{ \[BLOCK_MARK_ATTR\]: block \}\} \/> : null\);/);
  assert.match(BODY, /\{blockCss \|\| isEditorCanvas \? <style \{\.\.\.\{ \[BLOCK_LOOKS_STYLE_ATTR\]: '' \}\}>\{blockCss\}<\/style> : null\}/);
  /* Each of the four is marked right BEFORE it — and before the Maker's own marker, which must stay next to the block
     (`sectionAfter` frames the element right after it). */
  /* 🪪 RE-AIMED 2026-10-24: the Details block is drawn on no page (owner, "isn't this a dupe?" — `OFF_THE_PAGE`,
     `the-details-tab-repeats-nothing.test.ts`), so it carries no mark: a mark with no block would frame the NEXT one. */
  assert.doesNotMatch(BODY, /blockMark\('details'\)|makerMark\('f:details'\)|<PublicEventDetails/);
  /* 🔁 RE-AIMED 2026-10-12 ("What guests see", pass 2): each mount now asks `entourageShownOn(pageStage)` — the same
     stage rule (`stageShowsEntourage`), or the couple's own choice for that stage when they made one. */
  assert.match(BODY, /<>\{entourageShownOn\(pageStage\) \? blockMark\('entourage'\) : null\}\{parentsBlock\(true\)\}\{entourageShownOn\(pageStage\) \? <EntourageSection groups=\{entourage\} id="site-entourage"/);
  /* 🪑 YOUR SEAT — the mark rides WITH the real block (one const), so it is right before the block's root in both of
     its slots (Welcome's group, or inside Me — never both), and absent when there is no table to draw. */
  assert.match(BODY, /const seatBlock = seatMap \? \(\s*<>\s*\{blockMark\('find_your_seat'\)\}\s*<YourSeatBlock\s/);
  assert.match(BODY, /\{seatOnMe \? null : group\(seatTab, seatBlock, \{ chapters: true, className: 'space-y-12' \}\)\}/);
  assert.match(BODY, /\{tableOnMe \? seatBlock : null\}/);
  assert.equal((BODY.match(/<YourSeatBlock\s/g) ?? []).length, 1, 'the seat is drawn from a second place: its look would not reach it');
  /* …and the canvas's SAMPLE of it stands behind the same mark (before the Maker's own marker, which stays next to
     the sample), so the look is drawn there by the rules that draw it for a guest. */
  assert.match(BODY, /const sampleBlockMark = \(key: string\) => \{\s*const block = blockOfCanvas\(key\);\s*return block \? blockMark\(block\) : null;\s*\};/);
  assert.match(BODY, /\{sampleBlockMark\(`f:\$\{part\}`\)\}\s*\{makerMark\(`f:\$\{part\}`\)\}\s*<MakerDayPartStandIn/);
  /* 🖼 PHOTOS OF YOU — the mark rides WITH the gallery, right before its one root, in the gallery's ONE mount: the
     same mount on The Day and after it (`isLive || isPost`), filed as a chapter's own child. */
  /* 🔁 RE-AIMED 2026-10-11 ("WHAT GUESTS SEE", pass 2): the section also stands down on a stage the couple hid Photos of
     you on (`partsOff`). The claim here is unchanged — the mark rides WITH the gallery, in this one mount. */
  /* 🔁 RE-AIMED 1 Dec 2026 (walkthrough 5 · item 1): the one mount is `galleryPart` — drawn where it stood on the day
     and after it, and after the stage's scenes before the day, never both. The claim is unchanged. */
  assert.match(BODY, /const galleryPart = \(\) => \(group\('gallery', <>\{\(isLive \|\| isPost\) && !partsOff\.has\('photosofyou'\) \? \(\s*<>\s*\{blockMark\('photos_of_you'\)\}\s*<PhotosOfYouGallery\s[\s\S]*?\/>\s*<\/>\s*\) : null\}[\s\S]*?<\/>, \{ chapters: true, className: 'space-y-12', id: tabs\.on \? SITE_MENU_ANCHORS\.gallery : undefined \}\)\);/);
  /* 🔁 RE-AIMED 25 Dec 2026 (guest walk): after the day the same one part stands with the story (`phasedBody`'s photos),
     and `galleryInBody` is null then — still one mount drawn, never two. */
  assert.match(BODY, /const galleryInBody = \(\) => \(recapBody \? null : galleryPart\(\)\);/);
  assert.equal((BODY.match(/recapBody \? galleryPart\(\) : null\)\}/g) ?? []).length, 1, 'the gallery’s after-the-day mount moved');
  assert.equal((BODY.match(/\{isLive \|\| isPost \? galleryInBody\(\) : null\}/g) ?? []).length, 1, 'the gallery’s day mount moved');
  assert.equal((BODY.match(/\{isLive \|\| isPost \? null : galleryInBody\(\)\}/g) ?? []).length, 1, 'the gallery’s before-the-day mount moved');
  assert.equal((BODY.match(/<PhotosOfYouGallery\s/g) ?? []).length, 1, 'the gallery is drawn from a second place: its motion would not reach it');
  assert.match(src('app/[slug]/_components/photos-of-you-gallery.tsx'), /return \(\s*<section aria-label="Memories of you" className="sn-gal p-5 sm:p-6">/, 'the gallery’s root moved: the mark may no longer stand right before it');
  /* 🎫 THE DIGITAL PASS — mounted by the page (`page.tsx`), not by SiteBody: the mark is made THERE by the same rule
     (the canvas always; a guest only when a look is kept), and handed to every mount of the ticket… */
  const PAGE = src('app/[slug]/page.tsx');
  assert.match(PAGE, /const passBlockMark =\s*isEditorCanvas \|\| readBlockLooks\(\(event as \{ style_preferences\?: unknown \}\)\.style_preferences\)\.pass \? <span hidden \{\.\.\.\{ \[BLOCK_MARK_ATTR\]: 'pass' \}\} \/> : null;/);
  const tickets = (PAGE.match(/<GuestTicket\s/g) ?? []).length;
  assert.equal(tickets, 2, 'anti-vacuity: the ticket’s mounts were found (a guest’s, and the Maker’s sample guest’s)');
  assert.equal((PAGE.match(/<GuestTicket\s[^>]*?\smark=\{passBlockMark\}\s*\/>/g) ?? []).length, tickets, 'a ticket is mounted without its mark: its look would not reach those guests');
  const parts = readdirSync(join(WEB, 'app/[slug]/_components')).filter((f) => f.endsWith('.tsx'));
  assert.ok(parts.length > 100 && parts.includes('guest-ticket.tsx'), `anti-vacuity: walked ${parts.length} files`);
  for (const file of parts) assert.doesNotMatch(src(`app/[slug]/_components/${file}`), /<GuestTicket\s/, `${file} mounts the ticket itself: it would have no mark`);
  /* …and THE TICKET puts it right before its own root, only when it draws a ticket: the reply button (not replied
     yet) and the one line (cannot come) are not a pass, and take no mark. */
  const TICKET = src('app/[slug]/_components/guest-ticket.tsx');
  assert.match(TICKET, /<>\s*\{mark\}\s*<section\s+id=\{PASS_ANCHOR\}\s+data-motion="pass"\s+data-guest-ticket=\{state\}/);
  assert.equal((TICKET.match(/\{mark\}/g) ?? []).length, 1, 'the mark stands before something that is not a ticket');
  assert.equal((TICKET.match(/data-motion="pass"/g) ?? []).length, 1);
  /* THE CANVAS'S SAMPLE of it stands behind the same mark: the block's, then the Maker's marker, then the sample. */
  assert.match(BODY, /const guestSceneMark = \(key: string\) => \(\s*<>\s*\{sampleBlockMark\(key\)\}\s*\{makerMark\(key\)\}\s*<\/>\s*\);/);
  const passSamples = (BODY.match(/<MakerGuestScenes\s[^>]*?pass: (?:true|plan\.qrCardShouldRender)[\s\S]*?\/>/g) ?? []);
  assert.equal(passSamples.length, 2, 'anti-vacuity: the two mounts that can draw the pass’s sample were found');
  for (const mount of passSamples) assert.match(mount, /mark=\{guestSceneMark\}/, 'a sample of the pass is drawn with no block mark: a look picked in the Maker would not show');
  assert.match(src('app/[slug]/_components/maker-guest-scenes.tsx'), /\{mark\('f:pass'\)\}\s*<section className="flex flex-col items-center gap-2 text-center" data-maker-guest-scene="pass">/);
  /* Happening now is drawn in TWO places (never both at once): the look reaches both. */
  // (#8907 review 1: the guest tree reads `guestSpotlight` — none on the day template, `plan.spotlight` otherwise.)
  assert.equal((BODY.match(/blockMark\('spotlight'\) : null\}\s*\{(?:plan\.spotlight|guestSpotlight)[^}]*makerMark\('f:spotlight'\) : null\}/g) ?? []).length, 2, 'Happening now is marked in one of its two places only');
  /* E-Gifts is drawn by the welcome block, which takes its marker as a prop — in every tree that can show a gift link. */
  assert.match(BODY, /const giftsBlockMark = \(key: string\) => \(key === 'f:gifts' \? blockMark\('gifts'\) : null\);/);
  const gifted = (BODY.match(/giftHref=\{doorways\.pabuya\}/g) ?? []).length;
  assert.ok(gifted >= 2, 'anti-vacuity: the welcome block’s mounts were found');
  /* 🔁 RE-AIMED 2026-10-12 (What to wear made real): the Maker's welcome mount hands `guestSceneMark` — the blocks'
     mark of any part whose real block takes a look (E-Gifts' as before, and now What to wear's sample), then the
     Maker's marker. Same claim: every tree that can show a gift link marks it. */
  assert.equal((BODY.match(/giftHref=\{doorways\.pabuya\}\s*(?:\/\*[\s\S]*?\*\/\s*)?mark=\{(?:giftsBlockMark|guestSceneMark)\}/g) ?? []).length, gifted, 'a tree shows E-Gifts with no mark: its look would not reach those guests');
  assert.match(src('app/[slug]/_components/guest-welcome.tsx'), /\{mark\('f:gifts'\)\}\s*<WelcomeGifts /);

  /* 📣 2026-10-12 — ANNOUNCEMENTS: drawn by the LAYOUT (every page of the guest tree), which hands its own mark and
     style right before the block's root — the column it already reads, the rules for this block alone. */
  const LAYOUT = src('app/[slug]/layout.tsx');
  assert.match(LAYOUT, /stylePreferences = \(event as \{ style_preferences\?: unknown \}\)\.style_preferences;/);
  assert.equal((LAYOUT.match(/<DayOfAnnouncement\s/g) ?? []).length, 1, 'the announcement is drawn from a second place: its look would not reach it');
  assert.match(LAYOUT, /<DayOfAnnouncement\s[\s\S]*?look=\{<AnnouncementLook stylePreferences=\{stylePreferences\} \/>\}/);
  // …and the card draws that look right before its root, only when it draws a card.
  assert.match(src('app/[slug]/_components/day-of-announcement.tsx'), /if \(!text\) return null;[\s\S]*?\{look\}\s*\{card\}/);
  const ANN = src('app/[slug]/_components/announcement-look.tsx');
  assert.match(ANN, /const look = readBlockLooks\(stylePreferences\)\.announcements;\s*if \(!look\) return null;/);
  assert.match(ANN, /<style \{\.\.\.\{ \[BLOCK_LOOKS_STYLE_ATTR\]: '' \}\}>\{blockLooksCss\(\{ announcements: look \}\)\}<\/style>\s*<span hidden \{\.\.\.\{ \[BLOCK_MARK_ATTR\]: 'announcements' \}\} \/>\s*<\/>/, 'the mark is no longer the last thing before the block');
  for (const file of parts) if (file !== 'announcement-look.tsx') assert.doesNotMatch(src(`app/[slug]/_components/${file}`), /<DayOfAnnouncement\s/, `${file} mounts the announcement itself: it would have no mark`);
  /* 👗 WHAT TO WEAR: the mark rides into the reader's own panel on every mount that draws one (Welcome, The Day's
     welcome, Me's filed look, Me's What to wear) — and the panel draws it right before its root, only when it draws. */
  assert.equal((BODY.match(/lookMark=\{blockMark\('look'\)\}/g) ?? []).length, 3, 'a Welcome that can draw the guest’s look is mounted with no mark');
  /* (Five Welcomes in all; the two that are handed no look — a stranger's — draw none and need no mark.) */
  assert.equal((BODY.match(/<GuestWelcome\s/g) ?? []).length - (BODY.match(/words=\{clientWords\}\s*look=\{null\}/g) ?? []).length, 3, 'anti-vacuity: the three Welcomes that draw a guest’s look were found');
  /* Within the ONE element (`[^<]` never crosses into the next tag) — not a character count, which a new prop on the
     mount (Me's 💌 `note`, 2026-10-20) pushed past while the mark was still right there. */
  assert.match(BODY, /<GuestMeParts\b[^<]{0,600}?wearMark=\{blockMark\('look'\)\}\s*\/>/);
  const DRESS = src('app/[slug]/_components/dress-code-widget.tsx');
  assert.match(DRESS, /<>\s*\{mark\}\s*<section className="space-y-3" data-me-part="wear">/);
  assert.match(DRESS, /<>\s*\{part === 'you' \? mark : null\}\s*<section className="space-y-5">\s*\{part === 'you' \? \(/);
  assert.equal((DRESS.match(/\{mark\}|\? mark : null/g) ?? []).length, 2, 'the mark stands before something that is not What to wear');
  assert.match(src('app/[slug]/_components/guest-welcome.tsx'), /hideWhenEmpty\s*mark=\{lookMark\}/);
  assert.match(src('app/[slug]/_components/guest-me-parts.tsx'), /mark=\{p === 'wear' \? wearMark : null\}[\s\S]*mark=\{p === 'wear' \? wearMark : null\}[\s\S]*hideWhenEmpty\s*mark=\{mark\}/);
  /* …and the canvas's sample of it stands behind the same mark (the welcome mount hands `guestSceneMark`). */
  assert.match(src('app/[slug]/_components/guest-welcome.tsx'), /\{mark\('f:look'\)\}\s*<MakerWelcomeLook /);
  /* 📺 THE LIVE HUB — one mark before the arrangement, or before each piece of Player and wall, in both trees, only
     where that piece is drawn: 7 places, and no wrapper. */
  assert.equal((BODY.match(/blockMark\('live_hub'\)/g) ?? []).length, 7, 'a piece of the live hub is drawn with no mark (or in a new place)');
  assert.equal((BODY.match(/\{blockMark\('live_hub'\)\}\s*<(?:LiveHubArrangement|WatchLiveBlock|LiveWallBlock|section className="mt-10">|section id=\{SITE_WATCH_LIVE_ANCHOR\} className="mt-10 scroll-mt-24">|section id="live-photo-wall")/g) ?? []).length, 7, 'a live hub mark is not right before a piece’s root');
  assert.equal((BODY.match(/<LiveHubArrangement\s/g) ?? []).length, 2);
  assert.equal((BODY.match(/<LiveWallBlock\s/g) ?? []).length, 3);
  assert.equal(BLOCK_MARK_ATTR, 'data-block-mark');
  /* THE CANVAS redraws the one style from the strict reader, fetched on that message only — the two names are said
     outright there so a guest's bundle never carries the module. */
  const BRIDGE = src('app/[slug]/_components/editor-bridge.tsx');
  assert.equal(BLOCK_LOOKS_MESSAGE, 'blockLooks');
  assert.equal(BLOCK_LOOKS_STYLE_ATTR, 'data-block-looks');
  assert.match(BRIDGE, /data\.t === 'blockLooks'\) \{\s*const looks = \(data as \{ looks\?: unknown \}\)\.looks;\s*void import\('@\/lib\/block-looks'\)\.then\(\(\{ blockLooksCss, readBlockLooks \}\) => \{\s*const css = blockLooksCss\(readBlockLooks\(\{ block_looks: looks \}\)\);[\s\S]{0,60}document\.querySelectorAll<HTMLElement>\('style\[data-block-looks\]'\)/);
  /* …and a changed look is shown at once: each marked block is told it was just reached (the observer's own mark),
     found from its mark — never by a selector taken out of the CSS text. */
  assert.match(BRIDGE, /document\.querySelectorAll\('\[data-block-mark\]'\)\.forEach\(\(mark\) => \{\s*const after = mark\.nextElementSibling;\s*const block = after\?\.hasAttribute\('data-maker-section'\) \? after\.nextElementSibling : after;/);
  assert.doesNotMatch(BRIDGE, /^import [^;]*from '@\/lib\/block-looks';/m, 'the blocks’ reader is in every guest’s bundle');
});

test('5 · the toolbar: Animate is live on the real blocks; the samples stay grey and each names the thing', () => {
  const TOOLS = src(`${L}/stage-tools.tsx`);
  assert.match(TOOLS, /const blockAt = !rsvpOpen && picked \? blockOfCanvas\(makerPartCanvasOn\(stageKey, picked\)\) : null;/);
  /* E-Gifts only while the canvas draws the REAL block (with no gift details a guest sees nothing there). */
  assert.match(TOOLS, /if \(blockAt !== 'gifts'\) return setBlockIsReal\(true\);[\s\S]{0,200}findMakerSection\(doc, 'f:gifts'\)\?\.hasAttribute\('data-welcome-gifts'\)/);
  assert.match(src('app/[slug]/_components/guest-doorway-strip.tsx'), /<section className="space-y-3" data-welcome-gifts=""/, 'the real E-Gifts block no longer says it is one');
  assert.match(TOOLS, /const block = blockAt && blockIsReal \? blockAt : null;/);
  /* 🔁 RE-AIMED 2026-10-10 (Background for the four blocks — owner: "there should always be animate and background?"
     → "yes"): a block's own tools are now TWO, Background beside Animate, so the clause names both. The claim this pin
     holds — a tool is live on a block only when the block is one of the four AND is really drawn (`block`) — is the
     same; what Background does there is held by `a-fixed-block-has-its-own-background.test.ts`. */
  /* 🔁 RE-AIMED 2026-10-10 (owner of Photos of you: "animate only"): the clause is split in two — Animate is the
     block's wherever it is really drawn (`block`), Background only where the block takes one (`groundBlock`: every
     block but one that only moves). The claim is the same: a tool is live on a block only when the block has a save
     for it and is really drawn. */
  assert.match(TOOLS, /const groundBlock = block && blockTakesGround\(block\) \? block : null;/);
  /* (Re-aimed 2026-10-11, the RSVP stage's step 7: a GROUP of a reply screen's lines has Background but no Animate —
     the block's half of the rule, which is this test's claim, is word for word what it was.) */
  /* (Merged in the review copy 2026-10-11: both re-aims hold at once — the line below is the two joined.) */
  assert.match(TOOLS, /const ownTool = \(t: MakerPartTool\) => \(rsvpLooks && \(t === 'bg' \|\| \(t === 'animate' && !rsvpList\.groupWhy\)\)\) \|\| \(block !== null && t === 'animate'\) \|\| \(groundBlock !== null && t === 'bg'\);/);
  /* 🔁 RE-AIMED 2026-10-10 (toolbar consistency — owner: "please make Edit | Style | Background | Animate Consistent in
     design"): the part rule is as it was, and one clause is added to it — a tool whose rows would be EMPTY on the
     picked thing is grey too (`emptyHere`: on the reply pages Style has a row only for a line with a look and for the
     When-yes card). The claim this pin holds — a live tool is one with something to set — is the same, and stricter. */
  assert.match(TOOLS, /const toolWorks = \(t: MakerPartTool\) => !picked \|\| ownTool\(t\) \|\| \(\(t === 'edit' \|\| t === 'style' \|\| !styleOnly\) && makerPartToolWorks\(picked, t\) && !emptyHere\(t\)\);/);
  /* Its rows are the toolbar's own, and the work area's tool stands aside for them. */
  assert.match(TOOLS, /const blockRows = open && block !== null && shownTool === 'animate';/);
  assert.match(TOOLS, /\{blockRows && block \? <BlockAnimateRows key=\{block\} block=\{block\} \/> : null\}/);
  assert.match(TOOLS, /\[data-maker-shell\]:has\(\[data-stage-tools\]\[data-stage-own-rows\]\) \[data-phone-chrome="panel"\]\{visibility:hidden;pointer-events:none\}/);
  assert.match(src(`${L}/details-lazy.tsx`), /export const BlockAnimateRows = dynamic\(\(\) => import\(\s*'\.\/stage-panel\/block-animate'\)/, 'the block’s Animate is in the first load');
  /* It IS the cover line's Animate — every phase, Plays, Delay — on the block's own save through the one draft door. */
  const ROWS = src(`${L}/stage-panel/block-animate.tsx`);
  assert.match(ROWS, /<StageAnimate\s+pending=\{pending\}\s+error=\{error\}/);
  for (const prop of ['plays=', 'inFx=', 'outFx=', 'delay=', 'does=']) assert.ok(ROWS.includes(prop), `the block’s Animate lost ${prop}`);
  assert.doesNotMatch(ROWS, /only="in"|leaves=/, 'a block is not a one-screen page, and it hands over to nothing');
  assert.match(ROWS, /fd\.set\('patch', JSON\.stringify\(\{ events: \{ style_preferences: \{ \[BLOCK_LOOKS_PREF_KEY\]: looks \} \} \}\)\);[\s\S]{0,400}?fd\.set\(MERGE_BASE_FIELD, [^\n]*\n\s*const door = draftDoor\(\);\s*const r = await makerSave\(\(\) => door\(eventId, fd\), \(\) => router\.refresh\(\)\);/);
  /* …through the work area's own draft door (the Camera look's): `hubDraftAction` on a real event, the lab's stand-in
     on the lab — the server action itself sent the lab to the sign-in page (seen 2026-10-10). */
  assert.match(ROWS, /return \(got as MakerPartRaw \| null\)\?\.elementEditing\?\.draftAction \?\? hubDraftAction;/);

  /* THE SAMPLES: no look, by the part rule AND by the block list — and each says why, naming the thing.
     🔁 RE-AIMED 2026-10-10 (a sample made real): Your seat left this list when its real block took the look — the
     toolbar's `block` now names it (`blockOfCanvas`), so `ownTool` lights Background and Animate there through the
     very lines pinned above, and no line of the toolbar changed. The claim is the same: a part still listed here
     has no real root a look could reach, stays grey, and says so. */
  /* 🔁 RE-AIMED 2026-10-10 (owner: "animate only"): Photos of you left this list too — its real block took its
     Animate. Same claim, three samples. */
  /* 🔁 RE-AIMED 2026-10-12 (the last three made real): the list is EMPTY — Announcements, What to wear and the Live
     hub each took their real block's look. Same claim, no samples left. */
  assert.deepEqual(Object.keys(BLOCK_SAMPLE_WHY).sort(), []);
  /* The part rule itself is as it was (a first-load file, not edited): the two tools of Your seat and of the pass are
     the BLOCK's. (The pass is also a line of the reply's thank-you page — there the toolbar asks no block: `!rsvpOpen`.) */
  for (const canvas of ['f:find_your_seat', 'f:pass', 'f:photos_of_you', 'f:announcements', 'f:live_hub', 'f:look']) {
    for (const tool of ['bg', 'animate'] as const) assert.equal(makerPartToolWorks((Object.keys(MAKER_PARTS) as MakerPartKey[]).find((k) => MAKER_PARTS[k].canvas === canvas)!, tool), false);
  }
  /* 🖼 PHOTOS OF YOU: Animate is the block's (`block`); Background is NOBODY's — not the block's (`groundBlock` is
     null for a block that only moves) and not the part rule's (above) — so it stays grey, `aria-disabled`, and a tap
     answers with the part's own shipped line: no new words, and never "This is a sample" (it is not one any more). */
  assert.equal(MAKER_PARTS.myphotos.canvas, 'f:photos_of_you');
  assert.equal(blockTakesGround(blockOfCanvas(MAKER_PARTS.myphotos.canvas)!), false);
  assert.equal(BLOCK_SAMPLE_WHY['f:photos_of_you'], undefined);
  assert.equal(makerPartToolWhy('myphotos', 'bg'), 'Background has nothing to change on this part.');
  /* 🧰 20 Nov 2026 (DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR" (1)): three TABS — Style holds Background's rows, so it
     works when either does (`tabWorks`); every other tab is its tool's own answer, exactly as before. */
  assert.match(TOOLS, /aria-disabled=\{tabWorks\(t\) \? undefined : true\}/);
  assert.match(TOOLS, /const tabWorks = \(t: MakerPartTab\) => \(t === 'style' \? toolWorks\('style'\) \|\| toolWorks\('bg'\) : toolWorks\(t\)\);/);
  assert.match(TOOLS, /const blockGround = open && groundBlock !== null && shownTool === 'bg';/);
  assert.match(TOOLS, /\{blockGround && groundBlock \? <BlockGroundRows key=\{groundBlock\} block=\{groundBlock\} \/> : null\}/);
  assert.doesNotMatch(TOOLS, /<BlockGroundRows key=\{block\}/, 'the Background rows are drawn for any block — one that only moves would get tiles');
  for (const [canvas, why] of Object.entries(BLOCK_SAMPLE_WHY)) {
    assert.match(why, /^This is a sample\. /, `${canvas}: ${why}`);
    const part = (Object.keys(MAKER_PARTS) as MakerPartKey[]).find((k) => MAKER_PARTS[k].canvas === canvas)!;
    for (const tool of ['bg', 'animate'] as const) assert.equal(makerPartToolWorks(part, tool), false, `${part} › ${tool} is live on a sample`);
  }
  assert.equal(new Set(Object.values(BLOCK_SAMPLE_WHY)).size, Object.keys(BLOCK_SAMPLE_WHY).length, 'two samples say the same thing');
  /* 📺 THE LIVE HUB, like Photos of you: Animate the block's, Background nobody's — grey, with the part's own line. */
  assert.equal(MAKER_PARTS.livehub.canvas, 'f:live_hub');
  assert.equal(blockTakesGround(blockOfCanvas(MAKER_PARTS.livehub.canvas)!), false);
  assert.equal(makerPartToolWhy('livehub', 'bg'), 'Background has nothing to change on this part.');
  /* 📣 👗 …and Announcements and What to wear take both. */
  for (const part of ['announce', 'mywear'] as const) assert.equal(blockTakesGround(blockOfCanvas(MAKER_PARTS[part].canvas)!), true, part);
  assert.match(TOOLS, /const sample = picked && \(t === 'bg' \|\| t === 'animate'\) \? BLOCK_SAMPLE_WHY\[makerPartCanvasOn\(stageKey, picked\) \?\? ''\] : undefined;/);
  /* 🔁 RE-AIMED 2026-10-10 (same change): E-Gifts with nothing for a guest to see says so for Background too — it
     would otherwise answer "edit it in Studio", which is no longer where a block's background is. */
  assert.match(TOOLS, /const empty = blockAt && !blockIsReal && \(t === 'bg' \|\| t === 'animate'\) \? BLOCK_EMPTY_WHY : undefined;\s*return sample \?\? empty \?\? makerPartToolWhy\(picked, t\);/);

  /* 🔁 RE-AIMED 2026-11-13 (Maker Edit shell v3, owner-approved "maker shell approved"): a tap on a grey tool no longer
     says its line in a toast over blank rows — it opens the line IN THE ROWS as Problem → Solution (`setLockTool`,
     `makerPartToolLock(picked, lockShown, whyNot(lockShown))`). The claim is unchanged: the tap answers with the line
     `whyNot` works out, and sets no tool. */
  assert.match(TOOLS, /if \(!toolWorks\(t\)\) return setLockTool\(t\);/);
  assert.match(TOOLS, /const lock = lockShown \? makerPartToolLock\(picked, lockShown, whyNot\(lockShown\)\) : null;/);
  assert.match(BLOCK_EMPTY_WHY, /^Guests see nothing here until /);
  /* Nothing a couple reads here says "celebration". */
  for (const words of [...Object.values(BLOCK_SAMPLE_WHY), BLOCK_EMPTY_WHY]) assert.doesNotMatch(words, /celebration/i);
});

test('6 · first load: the files the Maker loads first carry only the KEY — never the reader, the rules or the rows', () => {
  /* The Maker's first load has about 0.1 KB to spare (a real build, 2026-10-10). What this work adds there is three
     short lines in `lib/hub-draft.ts` (carry the key · count it · name it), paid for by moving
     `rsvpAskConfigOnGoingPublic` out of `lib/rsvp-ask.ts` — measured single-file gz, hub-draft +67 B, rsvp-ask −77 B.
     Held as a property, not a number (a byte count pinned here would break on the next honest edit of either file):
     no first-load file may reach the reader, the motion builder or the rows — they load with the toolbar. */
  for (const file of ['lib/hub-draft.ts', 'lib/maker-parts.ts', 'lib/rsvp-ask.ts', 'lib/hub-canvas.ts', 'lib/hub-scenes.ts', `${L}/maker-shell.tsx`, `${L}/details-workspace.tsx`]) {
    assert.doesNotMatch(src(file), /from '(?:@\/lib|\.)\/(?:block-looks|rsvp-look|rsvp-form-words)'|stage-panel\/block-animate|rsvp-line-look/, `${file} is in the Maker’s first load and reaches a lazy module`);
  }
  /* The key is said outright in the draft's cleaner (no import to carry) — and it is the module's own. */
  const DRAFT = src('lib/hub-draft.ts');
  assert.match(DRAFT, /if \(isPlainObject\(raw\.block_looks\)\) out\.block_looks = raw\.block_looks;/);
  assert.equal(BLOCK_LOOKS_PREF_KEY, 'block_looks');
  /* What paid for it stays out: the going-public rule lives beside its draft half, and only server code asks it. */
  assert.doesNotMatch(src('lib/rsvp-ask.ts'), /rsvpAskConfigOnGoingPublic|RSVP_WORD_LINES|rsvpAskConfigFits/, 'a give-back came back into the first-load file');
  assert.match(src('lib/going-public.ts'), /export function rsvpAskConfigOnGoingPublic\(/);
  assert.match(src('app/dashboard/[eventId]/website/privacy/actions.ts'), /import \{ rsvpAskConfigOnGoingPublic \} from '@\/lib\/going-public';/);
});
