/**
 * studio-rsvp-wears-the-templates.test.ts — STUDIO › RSVP AND THE RSVP STAGE'S FORM ARE ONE LIST OF TEMPLATE ROWS.
 *
 * Owner, 2026-10-08: *"Then let us fix RSVP"* · *"we want the whole app to be adaptive to the same feel"* · *"field
 * follow form row style"* · *"cannot edit the other. no more check just (X) tapping out is auto accept or pressing
 * enter"* · the minimum-request rule: *"the least amount of request for the tasks to be done"*. The approved gallery
 * (`prototypes/control_templates_2026-10-08.html`): § 1 Pill selector · § 2 Dropdown · § 6 Form row (and its
 * "Reply by") · § 8 Calendar · § 10 Field · § 11 Chips.
 *
 *   (1) ONE SOURCE, TWO DOORS — Studio › RSVP and the stage's form draw the SAME rows, in the same order (rendered:
 *       the two lists are the same markup), on the Studio's white band and in the stage's panel.
 *   (2) EACH ROW IS ITS KIND, RENDERED — How guests answer is a pill selector; each word a typed pill reading the
 *       page's own words in grey until the couple writes theirs, with Start from ▾ under it — whose first choice,
 *       Automatic, IS the reset (one control per answer; no separate button); a message opens the taller box. No
 *       box, no native field, no switch, no Save and no "Saved" in ANY door's rows — the two after-screens included.
 *   (3) THE SHARED PARTS, IN THE MAKER'S FRAME — Reply by is the date pill, How guests get in a dropdown in a row
 *       (its sentence behind the ⓘ), the six asks ONE dropdown with ticks in a row (owner 2026-11-01, "Dropdown with
 *       ticks" — they were chips); each still carries its part's own marks, and no part wraps its row. The asks' row is
 *       the SAME markup in Guests › Setup.
 *   (4) A PRESS IN STUDIO = ONE DRAFT WRITE, NO RENDER OF THE MAKER — held, the newest of a burst winning, the Apply
 *       count in the answer, on the Maker's own copy; typing in a row sends NOTHING until the row is left, and the
 *       page still shows the words as they are typed.
 *   (5) EVERYTHING WAITS FOR ✓ APPLY — the panel's only writers are the draft door and the Reply by part mounted
 *       with `draft`; no row says "Guests see this right away".
 *   (6) A REFUSAL IS SAID ONCE, WHERE IT HAPPENED — a word's own row says it (with Try again) and the panel's line
 *       stays quiet; every other control says it on the panel's one line, in red.
 *   (7) A WORD TAPPED ON THE CANVAS still brings its row up — and opens it.
 *   (8) THE WATCH — the panel and the Celebration pick hand-make no field, switch, dropdown, date input or button.
 *   (9) THE REST OF THE STAGE — When yes opens on Celebration ▾ in a Form row with the Pro mark beside its name
 *       (◆ PRO while tried, the diamond once owned; not drawn at all in the store shell without Pro — and no empty
 *       band is left in Studio), "Play it again" is the house action and only for a pick that plays; nothing is
 *       printed on the after-screens' panels (what each screen is and the {name} rule are behind the rows' ⓘ, word
 *       for word; no "In your draft…"); the typing bar's Done is the app's main button, as the shipped bar draws it.
 *  (10) THE LAB CAN BE DRIVEN BY HAND (dev-only) — the Maker lab's RSVP stand-in screens carry the part marks the
 *       real RSVP pages carry and mount their bridge, so a tap on the form PICKS it (EXECUTED: the shipped tap
 *       reader over the lab's own shape) and never ticks an answer; both labs' Reply-by stand-ins answer as the
 *       real action does, so a picked day is not read as refused.
 *
 * Mutations seen RED (2026-10-08), each restored: the stage's form given its own list (the words first) → (1); the
 * Studio drawing How guests answer as a dropdown again → (1) and (8); a word's pill no longer reading the page's own
 * words → (2); Automatic no longer the first choice of Start from ▾ → (2); picking Automatic not clearing the words →
 * (2); a separate reset button back beside Start from ▾ → (2); a dropdown of one choice for a word with no premade
 * line → (2); a message no longer `long` → (2); the asks'
 * frame dropping the part's marks → (3); the get-in sentence drawn under the row instead of behind its ⓘ → (3); the
 * Studio save through an unheld `makerSave` → (4); the Studio save under a write key of its own (not the stage's) →
 * (4); `previewWord`
 * also saving → (4); the Maker's Reply by mounted without `draft` → (5); a word's refusal also said on the panel's
 * line → (6); the canvas tap still looking for an `<input>` → (7); a hand-made `<input>` back in the panel → (8);
 * the Pro mark dropped from the Celebration row → (9); the Celebration drawn in the store shell without Pro → (9);
 * "Play it again" offered for None → (9); a caption printed on the When yes panel again → (9); the typing bar's
 * Done as a hex pill again → (9); the lab's form screen without its `f:rsvp` mark → (10); the lab's screens without
 * the bridge → (10); the Studio lab's Reply-by stand-in answering nothing → (10).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';

import { stripComments } from './strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  /* The panel imports the draft door (a server action file): its server-only marks are not for a test run. */
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const L = 'app/dashboard/[eventId]/launch/_components';
const G = 'app/dashboard/[eventId]/_components/guest-setup';
const PANEL = `${L}/maker-rsvp-ask.tsx`;
const STAGE = `${L}/maker-rsvp-stage.tsx`;
const PICK = `${L}/celebration-pick.tsx`;
const E = 'app/dashboard/[eventId]/website/editor/_components';
const ROW = 'app/_components/form-row.tsx';
const PILL = 'app/_components/pill-selector.tsx';
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const h = React.createElement;

async function paint(el: React.ReactElement): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  return renderToStaticMarkup(el);
}
/**
 * The three shared parts reach the panel through a lazy door (`guest-setup-lazy.tsx`, the Maker's first-load budget):
 * a render draws them only once their chunk has arrived. So the panel is drawn until they are in it — every render
 * after that holds ALL the rows, and two doors can be compared row for row (never one drawn before the parts came
 * and one after).
 */
let partsIn = false;
async function panel(door: Record<string, unknown>, current: Record<string, unknown> = {}): Promise<string> {
  for (let i = 0; !partsIn && i < 200; i += 1) {
    partsIn = /data-setup-row="asks"/.test(await panelOnce({ studio: true }, {}));
    if (!partsIn) await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(partsIn, 'anti-vacuity: the shared parts never arrived in the panel');
  return panelOnce(door, current);
}
async function panelOnce(door: Record<string, unknown>, current: Record<string, unknown>): Promise<string> {
  const { MakerRsvpSettings } = await import(`../${PANEL}`);
  return paint(
    h(MakerRsvpSettings, {
      eventId: 'ev-1',
      current,
      drafted: false,
      replyBy: { date: '2026-11-18', isDefault: true },
      replyByOwn: { deadline: null, pricingMode: 'realtime' },
      requests: { count: 0, list: null },
      draftAction: async () => ({ ok: true }),
      replyByAction: async () => ({ ok: true }),
      ...door,
    } as Record<string, unknown>),
  );
}
/** One element's own markup, from its opening tag to its matching close (`<div …>` nesting counted). */
function block(html: string, open: string): string {
  const at = html.indexOf(open);
  assert.ok(at >= 0, `anti-vacuity: ${open} was not drawn`);
  let depth = 0;
  for (const m of html.slice(at).matchAll(/<(\/?)div\b[^>]*>/g)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(at, at + m.index! + m[0].length);
  }
  assert.fail(`${open} never closes`);
}
/** React's generated ids differ from one render to the next: they are not what a row is. */
const noIds = (html: string) => html.replace(/(id|aria-labelledby|aria-controls|for)="[^"]*"/g, '$1=""');
/** A stretch of the panel's source between two anchors. */
function between(src: string, from: string | RegExp, to: string): string {
  const at = typeof from === 'string' ? src.indexOf(from) : src.search(from);
  assert.ok(at >= 0, `anti-vacuity: "${from}" was not found`);
  const end = src.indexOf(to, at + (typeof from === 'string' ? from.length : 1));
  assert.ok(end > at, `anti-vacuity: "${to}" was not found after "${from}"`);
  return src.slice(at, end);
}

/* ── (1) one source, two doors ────────────────────────────────────────── */

test('(1) one source, two doors: Studio › RSVP and the stage’s form draw the SAME rows, in the same order', async () => {
  const words = { words: { attending: 'Count me in' }, oneAtATime: true };
  const studio = block(await panel({ studio: true }, words), '<div data-form-rows="rsvp"');
  const stage = block(await panel({ scene: 'form' }, words), '<div data-form-rows="rsvp"');
  assert.ok(studio.length > 1500, 'anti-vacuity: the rows were not drawn');
  const [a, b] = [noIds(stage), noIds(studio)];
  let at = 0;
  while (at < Math.min(a.length, b.length) && a[at] === b[at]) at += 1;
  assert.ok(a === b, `the stage’s form and Studio › RSVP are not the same rows — they part at ${at}: stage …${a.slice(Math.max(0, at - 90), at + 90)}… · Studio …${b.slice(Math.max(0, at - 90), at + 90)}…`);
  // In the Studio's order: Reply by · How guests answer · the two answers, each with its Start from · How guests
  // get in · the six asks.
  assert.deepEqual([...studio.matchAll(/data-form-row="([^"]+)"/g)].map((m) => m[1]), ['reply-by', /* 📬 2026-10-14 */ 'replies-open', 'replies-close', 'how-guests-answer', 'word-attending', 'word-attending-start', 'word-declined', 'word-declined-start', 'get-in', 'asks']);
  // Each is a direct child of the ONE list — so the hairline between rows is drawn (`first:` is the list's first).
  assert.equal(count(studio, /class="border-t border-ink\/10 first:border-t-0"/g), 10, 'a row is wrapped, or a row is not on the list’s hairline');
  // ONE list in the source, drawn by both doors — with the three lazy parts in their places.
  const src = read(PANEL);
  assert.match(src, /<FormRows data="rsvp">\s*\{replyByRow\}\s*\{windowRows\}\s*\{answerRow\}\s*\{wordRows\('form'\)\}\s*\{getInRow\}\s*\{asksRow\}\s*<\/FormRows>/);
  assert.equal(count(src, /<FormRows data="rsvp">/g), 1, 'a door has a list of its own');
  assert.match(src, /<div className="flex flex-col px-1" data-rsvp-stage-controls="form">\s*\{formRows\}\s*\{status\}\s*<\/div>/, 'the stage’s form draws more than the rows');
  assert.match(src, /<div className="flex flex-col" data-studio-rsvp="">\s*<div className=\{STUDIO_GROUP\}>\{formRows\}<\/div>/, 'Studio › RSVP does not open on the rows (a title or a heading is over them)');
  // No title and no group heading inside the Studio's page.
  const page = await panel({ studio: true });
  assert.doesNotMatch(page, /<h[1-6]\b|uppercase tracking-\[0\.2em\]|>Words<|the two answers/, 'Studio › RSVP has a title row or a group heading');
});

/* ── (2) each row is its kind ─────────────────────────────────────────── */

test('(2) each row is its kind: a pill selector, typed pills with Start from ▾ and the quiet reset — no box, no native field, no switch, no Save', async () => {
  const { PILL_PICKED_CLASS } = await import(`../${PILL}`);
  const { FORM_PILL_WIDTH } = await import(`../${ROW}`);
  const empty = await panel({ studio: true });
  // HOW GUESTS ANSWER — the pill selector: two named things, the stored one in the "on" look, its ⓘ beside the name.
  const answer = block(empty, '<div data-rsvp-setting="how-guests-answer"');
  assert.match(answer, /aria-label="About How guests answer"/);
  assert.match(answer, /<div role="group" aria-label="How guests answer" data-pill-selector="rsvp-answer"/);
  const onClass = (/<button type="button" aria-pressed="true" class="([^"]*)" data-seg="all"/.exec(answer)?.[1] ?? '').split(' ');
  /* 🔁 RE-AIMED 2026-12-10 (owner, "ONE ORANGE PER SCREEN"): the picked look is the white thumb, never the accent. */
  for (const cls of PILL_PICKED_CLASS.split(' ')) assert.ok(onClass.includes(cls), `the picked answer is not in the "on" look (${cls})`);
  assert.ok(!onClass.includes('bg-sn-accent'), 'the picked answer wears the accent');
  // THE WORDS, none written yet — each pill reads the words the page uses by itself, in grey; nothing to reset.
  assert.match(empty, /data-rsvp-word-field="attending" data-form-row="word-attending" data-form-row-kind="typed"/);
  assert.match(empty, /data-form-row-pill="typed" aria-label="Yes answer: not set yet\. Tap to change"[^>]*>(?:<span[^>]*text-ink\/45[^>]*>)<span>Joyfully accepts<\/span>/, 'an unwritten answer does not read the page’s own words');
  assert.match(empty, /aria-label="No answer: not set yet\. Tap to change"[^>]*><span[^>]*text-ink\/45[^>]*><span>Regretfully declines<\/span>/);
  assert.equal(count(empty, /data-form-row-pill="typed"/g), 2);
  assert.equal(count(empty, /aria-label="Yes answer — start from: Automatic"|aria-label="No answer — start from: Automatic"/g), 2, 'Start from ▾ is not under each answer, or does not say the page’s own words are in use');
  // Every pill of the list is the list's ONE width — typed and chosen alike.
  for (const m of empty.matchAll(/data-form-row-pill="typed"[^>]*class="([^"]*)"/g)) assert.ok(m[1]!.split(' ').includes(FORM_PILL_WIDTH.wide));
  // Written: the pill reads them; Start from names the premade line (or "Your own"); the quiet reset appears.
  const written = await panel({ studio: true }, { words: { attending: 'Count me in', declined: 'Next time!' } });
  assert.match(written, /aria-label="Yes answer: Count me in\. Tap to change"/);
  assert.match(written, /aria-label="Yes answer — start from: Count me in"/);
  assert.match(written, /aria-label="No answer — start from: Your own"/);
  // ONE control per answer: the reset is Start from ▾'s own first choice — never a button of its own beside it.
  assert.doesNotMatch(written, /Use the automatic words|data-rsvp-word-reset/, 'a separate reset is drawn beside Start from ▾');
  const rowsSrc = between(read(PANEL), 'function WordRows(', '\n}\n');
  assert.match(rowsSrc, /options=\{\[\s*\{ key: AUTOMATIC_WORDS, label: 'Automatic', hint: automatic\.replace\(\/\^Automatic — \/, ''\) \},\s*\.\.\.lines\.map\(/, 'Automatic is not the first choice of Start from ▾');
  assert.match(rowsSrc, /const next = line === AUTOMATIC_WORDS \? '' : line;\s*if \(next !== value\) put\(next\);/, 'picking Automatic does not put the page’s own words back');
  assert.match(rowsSrc, /value=\{value === '' \? AUTOMATIC_WORDS : \(picked \?\? OWN_WORDS\)\}/);
  assert.doesNotMatch(rowsSrc, /ActionButton|<button\b/, 'the answer has a second control');
  // THE AFTER-SCREENS: a heading (one line) and a message (the taller box), the {name} sentence behind each ⓘ.
  for (const [scene, heading, message] of [['thanks', 'thanksHeading', 'thanksMessage'], ['decline', 'declineHeading', 'declineMessage']] as const) {
    const html = await panel({ scene }, { words: { [message]: 'Thank you for telling us' } });
    const rows = block(html, `<div data-form-rows="rsvp-${scene}"`);
    assert.deepEqual([...rows.matchAll(/data-rsvp-word-field="(\w+)"/g)].map((m) => m[1]), [heading, message]);
    // A word with no premade line and nothing written has nothing to start from: no Start from row for it.
    const bare = block(await panel({ scene }), `<div data-form-rows="rsvp-${scene}"`);
    assert.equal(/data-form-row="word-declineMessage-start"/.test(bare), false, 'a dropdown of one choice is drawn');
    assert.equal(/data-form-row="word-thanksMessage-start"/.test(bare), scene === 'thanks');
    assert.equal(count(rows, /aria-label="About (Heading|Message)"/g), 2, 'the {name} sentence is not behind each row’s ⓘ');
    assert.match(rows, /aria-label="Message: Thank you for telling us\. Tap to change"/);
    assert.match(rows, /aria-label="Heading: not set yet\. Tap to change"/);
    assert.doesNotMatch(rows, /Type \{name\}/, 'the {name} sentence is printed on the panel');
  }
  const src = read(PANEL);
  assert.match(src, /long=\{RSVP_WORD_MAX\[wordKey\] > 80\}\s*maxLength=\{RSVP_WORD_MAX\[wordKey\]\}/, 'a message does not open the taller box, or a word can outgrow its limit');
  assert.match(src, /const RSVP_NAME_HINT = 'Type \{name\} and each guest sees their own name\.';/);
  // IN EVERY DOOR'S ROWS: no box, no native field, no switch, no Save, no "Saved".
  for (const door of [{ studio: true }, { scene: 'form' }, { scene: 'thanks' }, { scene: 'decline' }]) {
    const html = await panel(door, { words: { attending: 'Count me in', thanksMessage: 'x', declineMessage: 'y' } });
    const rows = block(html, '<div data-form-rows="rsvp');
    assert.doesNotMatch(rows, /<input\b|<textarea\b|<select\b|role="switch"|type="date"|>\s*Save\s*<|>\s*Saved\b/, `${JSON.stringify(door)}: a hand-made field, switch or Save is in the rows`);
  }
});

/* ── (3) the shared parts, in the Maker's frame ───────────────────────── */

test('(3) the shared parts in the Maker’s frame: a date pill, a dropdown in a row, the asks a dropdown with ticks in a row — the part’s marks kept, and the SAME row in Guests › Setup', async () => {
  const { replyByFrame, getInFrame, asksFrame } = await import(`../${PANEL}`);
  const { FormRows } = await import(`../${ROW}`);
  const { ReplyBy } = await import(`../${G}/reply-by`);
  const { GuestsGetIn } = await import(`../${G}/guests-get-in`);
  const { RsvpAsks } = await import(`../${G}/rsvp-asks`);
  const list = (...rows: React.ReactElement[]) => paint(h(FormRows, { data: 'rsvp' } as Record<string, unknown>, ...rows));
  // REPLY BY — the date pill; the 30-day default is read while there is no date of their own.
  const replyBy = await list(h(ReplyBy, { layout: 'frame', frame: replyByFrame, eventId: 'ev-1', own: null, pricingMode: 'realtime', fallback: '2026-11-18', action: async () => ({ ok: true }), draft: true } as Record<string, unknown>));
  assert.match(replyBy, /^<div data-form-rows="rsvp"[^>]*><div data-setup-row="reply-by" data-rsvp-setting="reply-by" data-reply-by-field="draft" data-form-row-kind="date"/, 'Reply by is wrapped, or lost its part’s marks');
  assert.match(replyBy, /data-form-row-pill="date" aria-haspopup="dialog" aria-expanded="false" aria-label="Reply by: November 18, 2026\. Tap to change"/);
  assert.doesNotMatch(replyBy, /<input\b|type="date"|Guests see this right away|data-writes-live|>\s*Saved/);
  // HOW GUESTS GET IN — the dropdown in the row's own pill; the picked choice's sentence is behind the ⓘ.
  const getIn = await list(h(GuestsGetIn, { frame: getInFrame, value: 'list', onPick: () => {} } as Record<string, unknown>));
  assert.match(getIn, /^<div data-form-rows="rsvp"[^>]*><div data-setup-row="get-in" data-rsvp-setting="who-can-rsvp" data-get-in="list" data-form-row-kind="chosen"/);
  assert.match(getIn, /aria-label="About How guests get in"/);
  assert.match(getIn, /data-rsvp-who-pick=""/);
  assert.match(getIn, /Only my list · They reply/);
  assert.doesNotMatch(getIn, /You list every guest\. They answer yes or no\./, 'the choice’s sentence is printed under the row');
  assert.match(read(PANEL), /about=\{\{ words: row\.hint \}\}/);
  // THE SIX ASKS (owner 2026-11-01, "Dropdown with ticks") — a row named by the part, its sentence behind the ⓘ, its
  // answer ONE dropdown with ticks in the row's pill (the shared PickMenu with `picked`): its face says how many are on.
  const asks = await list(h(RsvpAsks, { frame: asksFrame, config: { meal: false, mobile: false }, onToggle: () => {} } as Record<string, unknown>));
  assert.match(asks, /^<div data-form-rows="rsvp"[^>]*><div data-setup-row="asks" data-made-once="rsvp-ask" data-rsvp-asks-on="plus_ones dietary song_request note" data-form-row-kind="chosen" data-form-row="asks"/, 'the asks’ row is wrapped, lost its part’s marks, or is not the dropdown row');
  assert.match(asks, /aria-label="About RSVP asks"/);
  assert.doesNotMatch(asks, /Yes or no is always asked\./, 'the asks’ sentence is printed on the panel');
  const pills = [...asks.matchAll(/<button type="button" aria-label="RSVP asks: ([^"]+)" aria-haspopup="listbox" aria-expanded="false" data-rsvp-asks=""/g)];
  assert.equal(pills.length, 1, 'the six asks are not ONE dropdown');
  assert.equal(pills[0]![1], '4 of 6 on', 'the dropdown’s face does not say how many are on');
  assert.doesNotMatch(asks, /aria-pressed|data-chip=|data-chips=/, 'the six asks are chips (or toggles) again');
  // ONE LOOK IN BOTH DOORS: Guests › Setup's frame draws the very same row.
  const { asksFrame: setupAsksFrame } = await import(`../${G}/setup-frames`);
  const setupFramed = await list(h(RsvpAsks, { frame: setupAsksFrame, config: { meal: false, mobile: false }, onToggle: () => {} } as Record<string, unknown>));
  assert.equal(setupFramed, asks, 'the six asks look different in Guests › Setup');
  // …and the part's own row (unframed) is the same dropdown with ticks, its sentence beside it.
  const setup = await paint(h(RsvpAsks, { config: { meal: false, mobile: false }, onToggle: () => {} } as Record<string, unknown>));
  assert.match(setup, /^<section [^>]*data-setup-row="asks"[^>]*>[\s\S]*Yes or no is always asked\./, 'anti-vacuity: the part’s own row was not drawn');
  assert.match(setup, /aria-label="RSVP asks: 4 of 6 on" aria-haspopup="listbox"[^>]*data-rsvp-asks=""/, 'the part’s own row is not the dropdown with ticks');
});

/* ── (4) a press = one draft write, no Maker render ───────────────────── */

/** Where the Studio's own save begins, in `save`. */
const STUDIO_SAVE = /if \(studio\) \{\s*announceRsvpPreview\(next\);/;

test('(4) a press in Studio = ONE draft write and no render of the Maker; typing sends nothing until the row is left', () => {
  const src = read(PANEL);
  const studio = between(src, STUDIO_SAVE, 'start(async () => {');
  // THE CLAIM: a Studio press is kept the ONE way a Studio page keeps a drafted answer — `studioDraftKeep` — once,
  // under the RSVP stage's own write key (a change in Studio and one on the stage never land out of order).
  assert.match(studio, /res = await studioDraftKeep\(eventId, canvasWriteKey\(RSVP_DRAFT_TYPE\), \{ rsvp_ask_config: next \}\);/, 'a Studio press is not kept through the one Studio draft helper');
  assert.equal(count(studio, /studioDraftKeep\(/g), 1, 'more than one request per press');
  assert.doesNotMatch(studio, /\bmakerSave\(|draftAction\(|hubDraftAction\(|router\.refresh|makerNeedsRender|requestMakerRefresh|setTimeout|setInterval/, 'the Studio save asks for a render, writes on a timer, or goes round the helper');
  // …and that helper IS the claim (read from its own source, not trusted by name): held (`makerRedrawSave` — no
  // Maker render is owed) around the latest-write around the ONE draft door, the Apply count in the answer.
  const keep = between(read(`${L}/studio-info.tsx`), 'export async function studioDraftKeep(', '\n}\n');
  assert.match(keep, /res = await makerRedrawSave\(\s*\(\) =>\s*makerLatestWrite\(key, \(\) => \{/, 'a kept answer brings a whole render of the Maker, or a burst is more than one write');
  assert.match(keep, /fd\.set\('intent', 'save'\);\s*fd\.set\('patch', JSON\.stringify\(\{ events \}\)\);\s*if \(from\) fd\.set\(MERGE_BASE_FIELD, JSON\.stringify\(\{ events: from\.base\(events\) \}\)\);\s*fd\.set\(HUB_DRAFT_BAR_FIELD, '1'\);\s*return door\(eventId, fd\);/, 'the Apply count does not come back with the save');
  assert.equal(count(keep, /\bdoor\(/g), 1, 'more than one request per kept answer');
  assert.doesNotMatch(keep, /\bmakerSave\(|router\.refresh|makerNeedsRender/);
  // It returns before the unheld path (Event Details' own) can run.
  assert.match(studio, /return \(async \(\): Promise<SaveAnswer> => \{[\s\S]*\}\)\(\);\s*\}\s*$/, 'the Studio save falls through to the unheld save');
  // The panel builds on the Maker's own copy — no render brings the server's back after a save.
  assert.match(src, /stage \|\| studio \? \(draftedCanvasOr\(RSVP_DRAFT_TYPE, server as HubSectionCanvas\) as RsvpAskConfig\) : server;/, 'reopening Studio › RSVP shows the rows as they were before this visit’s edits');
  assert.match(studio, /noteDraftedCanvas\(RSVP_DRAFT_TYPE, next as HubSectionCanvas, current as HubSectionCanvas\);/);
  // TYPING: the page is shown the words (a preview) — and nothing is saved until the row is left, ONCE.
  const preview = between(src, 'const previewWord = ', '};');
  assert.match(preview, /announceRsvpPreview\(\{ \.\.\.latest\.current, words: wordsWith\(key, text\) \}\);/);
  assert.doesNotMatch(preview, /save\(|draftAction|latest\.current =|setLocal/, 'typing in a row saves, or changes what the panel holds');
  assert.match(src, /onType=\{\(text\) => previewWord\(key, text\)\}\s*onKeep=\{\(text\) => saveWord\(key, text, true\)\}/);
  // The stage's own save is as it was: held, batched, the bar in the answer.
  const stage = src.slice(src.indexOf('if (stage) {'), src.search(STUDIO_SAVE));
  assert.ok(stage.length > 400, 'anti-vacuity: the stage’s save was not found');
  assert.match(stage, /res = await makerSave\(\s*\(\) =>\s*makerLatestWrite\(canvasWriteKey\(RSVP_DRAFT_TYPE\)/);
  /* (2026-10-13: …and hands its ↺ inverse — `undo`, `lib/maker-drawn-undo.ts`) */
  assert.match(stage, /\{ held: true, ok: \(r\) => r !== SUPERSEDED && r\.ok === true, undo \}/);
});

/* ── (5) everything waits for Apply ───────────────────────────────────── */

test('(5) everything waits for ✓ Apply: the panel’s only writers are the draft door and the Reply by part mounted with `draft`', () => {
  const src = read(PANEL);
  // The only actions the panel can call.
  const actions = [...src.matchAll(/import \{([^}]*)\} from '(\.\.\/\.\.\/[^']*actions)';/g)].map((m) => `${m[1]!.trim()} ← ${m[2]}`);
  assert.deepEqual(actions, ['hubDraftAction ← ../../website/hub-draft-actions', 'updatePaxSettings ← ../../actions']);
  assert.match(src, /import \{ studioDraftKeep \} from '\.\/studio-info';/);
  // Every write of the config is the draft door's `intent=save`.
  assert.equal(count(src, /fd\.set\('intent', 'save'\);\s*fd\.set\('patch', JSON\.stringify\(\{ events: \{ rsvp_ask_config: next \} \}\)\);/g), 2, 'the stage or Event Details writes the config some other way');
  assert.equal(count(src, /fd\.set\('intent'/g), 2);
  assert.equal(count(src, /studioDraftKeep\(eventId, canvasWriteKey\(RSVP_DRAFT_TYPE\), \{ rsvp_ask_config: next \}\)/g), 1, 'Studio writes the config some other way');
  // Reply by: the part's one writer, asked for the DRAFT in every mount the Maker has.
  const mounts = src.match(/<ReplyBy\b[\s\S]*?\/>/g) ?? [];
  assert.equal(mounts.length, 2, 'anti-vacuity: the Maker’s Reply by mounts were not found');
  for (const m of mounts) assert.match(m, /\baction=\{replyByAction\}\s+draft\s*\/>$/, 'a Maker Reply by writes the live date');
  assert.match(read(`${G}/reply-by.tsx`), /if \(draft\) fd\.set\(HUB_DRAFT_FIELD, '1'\);/);
  // …and what `updatePaxSettings` does with it is unchanged: the date into the draft; the pricing view only if it differs.
  const pax = read('app/dashboard/[eventId]/actions.ts');
  assert.match(pax, /if \(isHubDraftWrite\(formData\)\) \{\s*try \{\s*await saveHubDraftPatch\(eventId, \{ events: \{ guest_list_edit_deadline: deadline \} \}\);/);
  assert.doesNotMatch(src, /Guests see this right away|HubSavesImmediately|data-writes-live/, 'a row of the Maker’s RSVP says it is live');
});

/* ── (6) a refusal is said once ───────────────────────────────────────── */

test('(6) a refusal is said once, where it happened: a word’s own row says it; every other control on the panel’s one red line', () => {
  const src = read(PANEL);
  // A word kept in its row: `said` — the row's own line and Try again say it (the template's), the panel's stays quiet.
  assert.match(src, /const saveWord = \(key: RsvpWordKey, text: string, said = false\) => save\(\{ words: wordsWith\(key, text\) \}, `“\$\{sceneWordName\(key\)\}”`, said\);/);
  assert.equal(count(src, /if \(!said\) setError\(/g), 2, 'a refusal of a word is also said on the panel’s line (or another control’s is not said at all)');
  // The save ANSWERS the row: kept, or not — and why (the stage's, then Studio's).
  assert.equal(count(src, /return \{ ok: false, error: `It is back as it was\. \$\{res\.error(?: \|\| 'Please try again\.')?\}` \};/g), 2);
  // A pick from Start from ▾ and the reset are the row's own saves too: said under the row they belong to.
  const rows = between(src, 'function WordRows(', '\n}\n');
  assert.match(rows, /void onKeep\(text\)\.then\(\(r\) => \{\s*if \(!r\.ok\) setProblem\(`\$\{name\} did not save\. \$\{r\.error\}`\);/);
  // A word typed on the PAGE has no row to say it: the panel's line does.
  assert.match(src, /void saveWordRef\.current\(d\.key as RsvpWordKey, d\.text\);/);
  // The panel's one line is red (something is WRONG), never the gold the old one wore.
  assert.match(src, /<p role="alert" className="px-1 pt-2 text-\[12\.5px\] font-semibold text-danger-700" data-rsvp-stage-error="">/);
  assert.doesNotMatch(between(src, 'const status = error ? (', ') : null;'), /terracotta/);
});

/* ── (7) a word tapped on the canvas ──────────────────────────────────── */

test('(7) a word tapped on the canvas still brings its row up — and opens it', () => {
  const src = read(STAGE);
  const door = between(src, 'const openWordField = useCallback(', '}, []);');
  assert.match(door, /document\.querySelector<HTMLElement>\(`\[data-rsvp-word-field="\$\{key\}"\] \[data-form-row-pill\]`\)/, 'the tap looks for a box the rows no longer have');
  assert.match(door, /if \(key === 'reply-by'\) pill\?\.focus\(\{ preventScroll: true \}\);\s*else pill\?\.click\(\);/);
  assert.doesNotMatch(door, /\binput\b|textarea/, 'the tap still looks for a hand-made field');
  // The panel's rows carry the mark the tap looks for.
  assert.match(read(PANEL), /attrs=\{\{ 'data-rsvp-word-field': wordKey \}\}/);
});

/* ── (8) the watch ────────────────────────────────────────────────────── */

const HAND_MADE: Array<{ what: string; re: RegExp }> = [
  { what: 'a text box of its own (`<textarea>`)', re: /<textarea\b/ },
  { what: 'a field of its own (`<input>`)', re: /<input\b/ },
  { what: 'a native `<select>`', re: /<select\b/ },
  { what: 'a native date field', re: /type="date"/ },
  { what: 'a switch of its own', re: /role="switch"|peer-checked:|<Switch\b/ },
  { what: 'a dropdown outside a row (`<PickMenu>` — use `ChosenRow`)', re: /<PickMenu\b/ },
  { what: 'a bare `<button>` (the quiet action is `ActionButton`)', re: /<button\b/ },
  { what: 'a toggle made of buttons (`aria-pressed` — the six asks are the part’s dropdown with ticks)', re: /aria-pressed/ },
  { what: 'the Studio’s old row skin', re: /STUDIO_ROW\b|STUDIO_ROW_PICK|STUDIO_GROUP_HEAD/ },
  { what: 'a Save button', re: />\s*Save\s*</ },
  { what: 'a "Saved" word', re: />\s*Saved\b/ },
];

test('(8) the watch: the RSVP panel and the Celebration pick hand-make no field, switch, dropdown, date input or button', () => {
  const src = read(PANEL);
  assert.ok(src.length > 8000, 'anti-vacuity: the panel was not read');
  for (const file of [PANEL, PICK]) {
    const code = read(file);
    assert.ok(code.length > 1500, `anti-vacuity: ${file} was not read`);
    assert.match(code, /<(TypedRow|ChosenRow|FormRow)\b/, `${file} draws no Form row`);
    for (const { what, re } of HAND_MADE) {
      const line = code.split('\n').find((l) => re.test(l));
      assert.equal(line, undefined, `${file} draws ${what}: ${line?.trim().slice(0, 120)}`);
    }
  }
  // The templates it wears are the shared ones — imported, never copied.
  assert.match(src, /import \{ ChosenRow, FormRow, FormRows, TypedRow, type FormRowAbout \} from '@\/app\/_components\/form-row';/);
  assert.match(src, /import \{ DateRow \} from '@\/app\/_components\/form-row-date';/);
  assert.match(src, /import \{ PillSelector \} from '@\/app\/_components\/pill-selector';/);
  assert.doesNotMatch(src, /ActionButton/, 'the panel has an action of its own again (the reset is Start from ▾’s first choice)');
});

/* ── (9) the rest of the stage ────────────────────────────────────────── */

test('(9) the rest of the stage: Celebration ▾ in a Form row with the Pro mark; nothing printed on the after-screens; Done is the main button', async () => {
  const free = { celebration: { ownsPro: false, storeShell: false, colours: ['#5B1A22'] } };
  // WHEN YES opens on the Celebration, then the heading and the message — ONE list.
  const yes = await panel({ scene: 'thanks', ...free }, { celebration: 'confetti' });
  const rows = block(yes, '<div data-form-rows="rsvp-thanks"');
  assert.deepEqual([...rows.matchAll(/data-form-row="([^"]+)"/g)].map((m) => m[1]), ['celebration', 'word-thanksHeading', 'word-thanksHeading-start', 'word-thanksMessage', 'word-thanksMessage-start']);
  // The row: the name, the Pro mark BESIDE the name (◆ PRO while it is only tried), the pick in the row's own pill.
  const row = block(rows, '<div data-rsvp-setting="celebration"');
  assert.match(row, /data-rsvp-setting="celebration" data-form-row-kind="chosen" data-form-row="celebration"/);
  assert.match(row, />When they say yes<span data-form-row-name-mark=""[^>]*><span data-paid-mark="try"/, 'the Pro mark is not beside the name');
  assert.match(row, /data-rsvp-celebration-pick=""/);
  assert.match(row, /Confetti ◆/, 'a tried Pro pick does not carry its ◆ on the pill');
  // Owned: the diamond, no "PRO" word, no ◆ on the pill.
  const owned = block(await panel({ scene: 'thanks', celebration: { ...free.celebration, ownsPro: true } }, { celebration: 'confetti' }), '<div data-rsvp-setting="celebration"');
  assert.match(owned, /data-paid-mark="unlocked"/);
  assert.doesNotMatch(owned, /Confetti ◆/);
  // "Play it again": the house action, and only for a pick that plays.
  const again = /<div class="flex justify-end pb-2" data-rsvp-celebration-again=""><button type="button" aria-label="Play it again"[^>]*class="([^"]*)"/.exec(row);
  assert.ok(again && again[1]!.split(' ').includes('ab'), '"Play it again" is not the house action');
  assert.doesNotMatch(await panel({ scene: 'thanks', ...free }, {}), /Play it again/, '"Play it again" is offered while nothing plays');
  // THE PRO BEHAVIOUR IS UNCHANGED: in the store shell without Pro the pick is not drawn at all — on the stage, and
  // in Studio where no empty band is left behind; with Pro (or on the web) it is.
  const shell = { celebration: { ...free.celebration, storeShell: true } };
  assert.doesNotMatch(await panel({ scene: 'thanks', ...shell }), /data-rsvp-setting="celebration"|When they say yes/);
  const studioShell = await panel({ studio: true, ...shell });
  assert.doesNotMatch(studioShell, /data-rsvp-setting="celebration"|data-form-rows="rsvp-celebration"/);
  assert.equal(count(studioShell, /class="mb-2\.5 flex flex-col border-y /g), 1, 'an empty band is left where the Celebration is not shown');
  const studioWeb = await panel({ studio: true, ...free });
  assert.match(studioWeb, /data-form-rows="rsvp-celebration"[\s\S]*data-rsvp-setting="celebration"/);
  assert.equal(count(studioWeb, /class="mb-2\.5 flex flex-col border-y /g), 2);
  assert.match(studioWeb, /data-rsvp-setting="celebration"[\s\S]*?>None</, 'a new event does not start on None');
  const pick = read(PICK);
  assert.match(pick, /if \(!makerProUsable\(\{ owns: ownsPro, storeShell \}\)\) return null;/);
  assert.match(pick, /text: mark === 'try' \? '◆ Plus' : '◆'/);
  assert.match(pick, /: \{ text: 'Free', tone: 'muted' as const \}/);
  assert.match(pick, /if \(key !== value\) onPick\(key\);\s*announceCelebrate\(key\);/, 'a pick is not drafted, or not played');
  // NOTHING IS PRINTED ON THE AFTER-SCREENS' PANELS — each sentence is behind a row's ⓘ, word for word.
  for (const scene of ['thanks', 'decline'] as const) {
    const html = await panel({ scene, ...free }, { words: { thanksHeading: 'x' } });
    assert.doesNotMatch(html, /What a guest sees|Type \{name\}|In your draft|data-made-once-drafted|<p class="text-\[13px\] text-ink\/65">/, `${scene}: a caption is printed on the panel`);
  }
  const src = read(PANEL);
  assert.match(src, /thanks: 'What a guest sees right after they say yes — with their Digital tickets under it\.',\s*decline: 'What a guest sees after they say they can’t come\.',/, 'the screens’ own sentences were reworded');
  assert.match(src, /if \(key !== RSVP_SCENE_WORDS\[scene\]\[0\]\) return RSVP_NAME_HINT;\s*return \(\s*<>\s*<span>\{RSVP_SCREEN_LINE\[scene\]\}<\/span>\s*<span>\{RSVP_NAME_HINT\}<\/span>\s*<\/>\s*\);/);
  assert.match(src, /about=\{of === 'form' \? null : \{ words: wordAbout\(of, key\) \}\}/);
  assert.doesNotMatch(src, /DraftNote/);
  // THE TYPING BAR'S DONE — the app's main button, drawn as the shipped typing bar draws it; no colour written here.
  const stage = read(STAGE);
  // It is the ONE typing band (`typing-band.tsx`, 2026-10-24): the stage hands it its own Done, and the band draws Done
  // as the app's main button.
  assert.match(stage, /<TypingBand\b(?:[^<>]|=>)*?onDone=\{doneTyping\}/);
  assert.match(read(`${E}/type-in-place.tsx`), /<TypingBand\b(?:[^<>]|=>)*?onDone=\{p\.onClose\}/, 'anti-vacuity: the shipped typing bar draws its Done some other way');
  assert.match(read('app/_components/typing-band.tsx'), /<span data-type-done="" className=\{SP_KEY_DONE\}>\s*<ActionButton tone="brand" main icon=\{Check\} label="Done" onClick=\{onDone \?\? blurTyping\} \/>/, 'the one typing band’s Done is not the main button');
  assert.doesNotMatch(stage, /#[0-9a-fA-F]{6}\b|\btext-white\b|\bbg-ink(?![\/\w-])/, 'the RSVP stage writes a colour for a button');
});

/* ── (10) the lab can be driven by hand ───────────────────────────────── */

test('(10) the lab: its RSVP stand-in screens carry the real pages’ part marks and bridge; a picked day is not read as refused', async () => {
  const { RSVP_CANVAS_SECTIONS, RSVP_WORD_SECTION, rsvpPartOfTap } = await import('../app/[slug]/_components/rsvp-canvas-parts');
  const lab = read('app/dev/maker-lab/guest/page.lab.tsx');
  const at = lab.indexOf('if (rsvp) {');
  assert.ok(at > 0, 'anti-vacuity: the lab’s RSVP stand-in was not found');
  const screens = lab.slice(at, lab.indexOf('\n  return (', at + 20));
  // The bridge that makes a tap PICK (and never tick an answer) is mounted, as on the real pages' canvas.
  assert.match(screens, /\{play === null \? <RsvpCanvasBridge \/> : null\}/, 'a tap on the lab’s RSVP screens is the form’s own');
  // The masthead sits in the door's header, so the shipped stamp names its parts and marks it the hero.
  /* 🔁 RE-AIMED 2026-10-10: the stand-in now draws the door's CARD round the masthead and every section, as
     `DoorShell` does (the card is the screen's group, picked from its edge) — so the header's parent wears a class. */
  assert.match(screens, /<div className="[^"]*">\s*<header data-door-header="">[\s\S]*?<h1 [^>]*>Maria &amp; Jose<\/h1>[\s\S]*?<span data-el="date">/);
  // Every part the stand-in draws is marked with the real page's own key — and no key is made up.
  const marks = [...screens.matchAll(/mark\('(f:[a-z]+)'\)/g)].map((m) => m[1]!);
  const real = new Set<string>(Object.values(RSVP_CANVAS_SECTIONS).flat());
  /* 🔁 RE-AIMED 2026-10-09: the stand-in now also draws When yes's pass and its Save button (a LINE of the pass on
     the RSVP stage), marked `f:pass` as `invite/enter` marks it. The claim is unchanged — the next line still holds
     every mark to the real pages' own keys. */
  assert.deepEqual([...new Set(marks)], ['f:greeting', 'f:rsvp', 'f:yesnote', 'f:pass', 'f:nonote']);
  for (const k of marks) assert.ok(real.has(k), `${k} is not a part of the real RSVP pages`);
  // Each word carries its key, in the section the real page puts it in.
  /* 🔁 RE-AIMED 2026-10-10: the lab no longer keeps a hand-made copy of the card and the notes — it draws the REAL
     ones (`RsvpWidget` as the Reply door on the Maker's sample, `RsvpNoteLines` for each note), so every word and
     every line's name is the real page's by construction and cannot drift. What is held now: that it IS the real
     components, each straight after its own marker, and that no hand-made answer is left behind. */
  assert.match(screens, /\{rsvp === 'form' \? mark\('f:rsvp'\) : null\}\s*\{rsvp === 'form' \? \(\s*(?:\/\*[\s\S]*?\*\/\s*)?<div className="mt-4 space-y-4">\s*<RsvpWidget\b[\s\S]*?doorAction=\{labReply\}[\s\S]*?previewEveryQuestion/, 'the lab’s form is not the real reply card on the Maker’s sample');
  for (const [marker, reply, keys] of [['f:yesnote', 'yes', "heading: 'thanksHeading', message: 'thanksMessage'"], ['f:nonote', 'no', "heading: 'declineHeading', message: 'declineMessage'"]] as const) {
    const at = screens.indexOf(`{mark('${marker}')}`);
    const note = screens.slice(at, screens.indexOf('/>', screens.indexOf('<RsvpNoteLines', at)));
    assert.ok(at > 0 && note.includes(`<div data-landing="message"`) && note.includes(`reply="${reply}"`) && note.includes(`wordKeys={{ ${keys} }}`), `the lab’s ${marker} is not the real note`);
  }
  assert.doesNotMatch(screens, /name="rsvp_status"|rsvpWordBridgeKey\(/, 'a hand-made copy of a reply screen is back in the lab');
  /* The one line the lab still names itself: the pass's Save button (the pass is a stand-in — a guest's own ticket). */
  assert.deepEqual([...screens.matchAll(/data-rsvp-line="(\w+)"/g)].map((m) => m[1]), ['save']);
  assert.equal(RSVP_WORD_SECTION.attending, 'f:rsvp');
  assert.equal(RSVP_WORD_SECTION.thanksHeading, 'f:yesnote');
  // EXECUTED — the shipped tap reader over the lab's own shape: marker · form › fieldset › label › span[word].
  type El = { getAttribute(n: string): string | null; parentElement: El | null; previousElementSibling: El | null };
  const node = (attrs: Record<string, string>, parent: El | null, before: El | null): El => ({ getAttribute: (n) => attrs[n] ?? null, parentElement: parent, previousElementSibling: before });
  const marker = node({ 'data-maker-section': 'f:rsvp' }, null, null);
  const form = node({}, null, marker);
  /* 🔁 RE-AIMED 2026-10-09: the label now carries its LINE's name, as the real card's does (`data-rsvp-line`), and
     the tap reader answers with it. The claim is unchanged: over the lab's own shape, the tap finds the form and the
     word under the finger. */
  const word = node({ 'data-rsvp-word': 'rsvp:attending' }, node({ 'data-rsvp-line': 'yes' }, node({}, form, null), null), null);
  assert.deepEqual(rsvpPartOfTap(word as never), { key: 'f:rsvp', el: null, word: 'rsvp:attending', line: 'yes' });
  /* (The answers name their line in the real card — the lab draws that card: `the-rsvp-stage-is-parts.test.ts` § 8.) */
  assert.equal(rsvpPartOfTap(node({}, null, null) as never), null, 'a tap on the ground picks a part');
  // A picked day is not read as refused: both labs' Reply-by stand-ins answer as the action does when it lands.
  assert.match(read('app/dev/maker-lab/maker-lab-shell.tsx'), /replyByAction: \(async \(\) => \(\{ ok: true \}\)\) as never,/);
  const studioLab = read('app/dev/details-lab/lab-studio-rsvp.tsx');
  assert.match(studioLab, /const replyByLanded = \(async \(\) => \(\{ ok: true \}\)\) as unknown as /);
  assert.match(studioLab, /<MakerRsvpSettings \{\.\.\.props\} studio replyByAction=\{replyByLanded\} \/>/);
  assert.match(read('app/dev/details-lab/details-lab-node.tsx'), /<LabStudioRsvp\s+eventId=\{EVENT\}/);
  // Every OTHER row of Studio › RSVP reaches the lab's stand-in for the draft door through the ONE seam Info built
  // (`setStudioDraftDoor`, set once by the lab's shell) — the panel hands no door of its own.
  assert.match(read('app/dev/maker-lab/maker-lab-shell.tsx'), /setStudioDraftDoor\(labDraft as never\);/);
  assert.doesNotMatch(read(PANEL), /setStudioDraftDoor/, 'the panel sets a draft door (a second seam)');
  // …and the part reads "nothing answered" as refused — which is why the stand-ins must answer.
  assert.match(read(`${G}/reply-by.tsx`), /if \(res\.ok\) \{\s*saved\.current = next;/);
});
