/**
 * 🗣 A FAILED SAVE IS SAID WHERE IT CAN BE SEEN, IN PLAIN WORDS, WITH WHAT WAS TYPED STILL THERE (couple walk on a
 * phone with no signal, 24 Dec 2026). What was on screen that day, each held here:
 *   · Add a step answered "Failed to fetch";
 *   · Add a guest emptied the whole form without a word;
 *   · a guest's card drew "Couldn’t save. Try again" in the hidden twin of its panel, so a phone showed nothing;
 *   · a refused name on the guest list said so above the screen;
 *   · the budget target threw away the amount typed;
 *   · "Another name…" for a chapter answered "Required" instead of opening its field.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { NO_SIGNAL, thrownWords } from './thrown-words';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const EV = 'app/dashboard/[eventId]';

test('1 · what a caught error may say', () => {
  for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
    assert.equal(thrownWords(new TypeError(m), 'Could not save.'), NO_SIGNAL, m);
  }
  assert.equal(thrownWords(new TypeError('x is undefined'), 'Could not save.'), 'Could not save.');
  assert.equal(thrownWords(Object.assign(new Error('An error occurred in the Server Components render.'), { digest: '12' }), 'Could not save.'), 'Could not save.');
  assert.equal(thrownWords(new Error('An unexpected response was received from the server.'), 'Could not save.'), 'Could not save.');
  assert.equal(thrownWords('?', 'Could not save.'), 'Could not save.');
  assert.equal(thrownWords(new Error('Pick a day first.'), 'Could not save.'), 'Pick a day first.');
});

test('2 · no couple or supplier screen prints a caught error as it came', () => {
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name) && !/\.test\./.test(e.name)) {
        // Said on screen = handed to a setter or a toast on that same line (a console or a fault report is not).
        if (/(set(Error\w*|Message)|toast\.error)\([^;\n]*(instanceof Error \? \w+\.message|\((e|err|error) as Error\)\.message)/.test(read(p))) bad.push(p);
      }
    }
  };
  walk(EV);
  walk('app/vendor-dashboard');
  // These two make a film on the phone itself: no request, and the encoder's own reason is the useful one.
  assert.deepEqual(bad.filter((p) => !/memories\/thank-you|studio\/patiktok/.test(p)), []);
});

test('3 · Add a guest saves in place, so a lost or refused send keeps every field', () => {
  const src = read(`${EV}/guests/new/page.tsx`);
  assert.match(src, /<StayForm door="guests\.createGuest" action=\{action\} resetOnSaved=\{false\}/);
  assert.match(src, /name="event_id" value=\{eventId\}/);
});

test('4 · the guest card draws its save line in its own card, never by an id the hidden twin shares', () => {
  const src = read(`${EV}/guests/_components/guest-card-rows.tsx`);
  assert.match(src, /closest\('\[data-guest-card-root\]'\)[^;]*querySelector<HTMLElement>\('\[data-guest-card-save-slot\]'\)/);
  assert.doesNotMatch(src, /getElementById\(`\$\{form\.id\}-saved`\)/);
  assert.match(src, /if \(failedNow\) lineRef\.current\?\.scrollIntoView/);
});

test('5 · a typed name’s answer is brought into sight on the list', () => {
  assert.match(read(`${EV}/guests/_components/just-added.tsx`), /if \(newest\) listRef\.current\?\.scrollIntoView\(\{ block: 'nearest' \}\)/);
});

test('6 · the target that did not land stays in its field', () => {
  const src = read(`${EV}/budget/_components/budget-summary.tsx`);
  assert.match(src, /if \(next === null\) setText\(targetText\(before\)\)/);
  assert.match(src, /targetPhp === null && !editing && !unsent/);
});

test('7 · a typed row put up by a press opens at once', () => {
  assert.match(read('app/_components/form-row.tsx'), /useLayoutEffect\(\(\) => \{\s*if \(openNow\) open\(\);/);
  for (const f of ['schedule/_components/chapter-sheets.tsx', 'schedule/_components/moment-sheets.tsx', 'guests/_components/guest-proxy-row.tsx']) {
    const src = read(`${EV}/${f}`);
    assert.match(src, /\bopenNow\b/, f);
    // `openAsk` counts asks made AFTER the row is up: a row that arrives with one never opens.
    assert.doesNotMatch(src, /openAsk=\{1\}/, f);
  }
});

test('8 · the money and gig forms keep their words, and a payment never says just "try again"', () => {
  const card = read(`${EV}/_components/vendor-itemization-card.tsx`);
  assert.doesNotMatch(card, /<form\s+action=\{(addLineItem|logPayment|logScheduledPayment)\}/);
  assert.match(card, /action=\{logScheduledPayment\}\s*notSaved="We couldn’t confirm the payment was recorded\. Check the payments here before recording it again\."/);
  assert.match(read(`${EV}/manpower/_components/post-gig-drawer.tsx`), /<SafeForm action=\{postManpowerGig\}/);
});

test('9 · a refusal below the fold is brought into sight', () => {
  assert.match(read('app/_components/stay-form.tsx'), /if \(error\) said\.current\?\.scrollIntoView\(\{ block: 'nearest' \}\)/);
  assert.match(read(`${EV}/schedule/_components/prep-item-controls.tsx`), /role="alert" ref=\{bringIntoSight\}/);
  // The save status is an absolute chip under its bar: with no positioned bar it hung off the bottom of the whole sheet.
  assert.match(read(`${EV}/_components/event-settings-rows.tsx`), /data-event-settings-dock="" className="relative /);
});

test('10 · a guest file that could not be sent is said, and stays chosen', () => {
  const src = read(`${EV}/guests/import/import-form.tsx`);
  assert.match(src, /catch \(e\) \{\s*if \(isNextControlFlow\(e\)\) \{\s*saved\.current = true;\s*throw e;\s*\}\s*keepWhatWasTyped\(upload\.current\);\s*setUnsent\(thrownWords\(/);
  assert.equal(src.match(/<p role="alert" className="text-sn-base text-terracotta-700">/g)?.length, 2, 'the upload and the preview both say it');
});

test('a refusal under a supplier form is red, never the colour of a link or of good news', () => {
  const bad: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(join(process.cwd(), dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.tsx$/.test(e.name) && !/\.test\./.test(e.name)) {
        for (const [tag] of read(p).matchAll(/<(?:p|span|div)\b[^<>]*role="alert"[^<>]*>/g)) if (/text-(terracotta|sn-accent|link)\b/.test(tag)) bad.push(`${p} ${tag}`);
      }
    }
  };
  walk('app/vendor-dashboard');
  walk('app/_components');
  assert.deepEqual(bad, []);
});
