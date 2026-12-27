/**
 * A PRESS ON SEND ALWAYS DOES SOMETHING OR SAYS SOMETHING, and a reply page never says a reply is saved when there is none.
 *
 *   1 · no box the guest cannot see holds Send back: every required box of the reply is listed here with the reason it
 *       cannot be hidden, and a new one has to join the list;
 *   2 · a guest marked "maybe" by the couple is asked whether they come, first;
 *   3 · the tagging answer already given is shown; one that could not be read is said, never drawn as unanswered;
 *   4 · the seats keep their numbers, also when several were made in one go;
 *   5 · a +1 already on the list says who can take them off.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { bySeatOrder, companionNames, seatToName } from '@/lib/extra-seats';
import { FACE_TAGGING_UNREAD } from '@/lib/face-tagging-wish';
import { rsvpGate } from '@/lib/guest-one-path';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const HERE = join(process.cwd(), 'app/[slug]/_components');
const read = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const WORDS = {
  organizer: 'couple',
  theOrganizer: 'the couple',
  TheOrganizer: 'The couple',
  theOrganizerPossessive: 'the couple’s',
  TheOrganizerPossessive: 'The couple’s',
  eventWord: 'wedding',
  organizerIsHonoree: false,
};
const GUEST = {
  guest_id: 'g-1',
  first_name: 'Tita',
  last_name: 'Baby',
  display_name: 'Tita Baby',
  rsvp_status: 'attending',
  meal_preference: null,
  dietary_restrictions: null,
  guest_note: null,
  email: null,
  mobile: null,
  qr_token: 't',
  photo_source: null,
  photo_url: null,
  plus_one_allowed: false,
};

async function card(over: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { RsvpWidget } = await import('./rsvp-widget');
  return renderToStaticMarkup(
    React.createElement(RsvpWidget as never, {
      words: WORDS,
      guest: { ...GUEST, ...over },
      editDeadline: null,
      profileDetails: null,
      faceMode: 'mode_a',
      askTagging: true,
      eventId: 'e-1',
      slug: 'maria-jose',
      ...extra,
    } as never),
  );
}

test('1 · every required box of the reply is one the guest can see when it holds Send back', () => {
  // file → how many times it asks for a box, and why none of them can be hidden while it does.
  const LISTED: Record<string, [number, string]> = {
    'rsvp-styles.tsx': [1, 'the yes or no itself: always drawn'],
    'rsvp-plus-ones.tsx': [1, 'the +1 tick: asked only while the answer is a yes'],
    'terms-tick.tsx': [1, 'the Terms: taken out of the page on a no, never hidden'],
    'rsvp-widget.tsx': [5, 'yes or no (two styles) · the number, on a yes only · the short form’s number, always drawn'],
  };
  const found: Record<string, number> = {};
  for (const f of readdirSync(HERE).filter((n) => /^(rsvp|reply|terms|tick|plus-one|selfie)[\w-]*\.tsx$/.test(n))) {
    const n = (read(`app/[slug]/_components/${f}`).match(/(?<![\w.-])required(?=[\s=/>])(?!=\s)/g) ?? []).filter(Boolean).length;
    if (n) found[f] = n;
  }
  for (const [f, [n]] of Object.entries(LISTED)) assert.ok((found[f] ?? 0) >= 1, `${f} asks for no box any more (${n} listed): take it off the list`);
  const strange = Object.keys(found).filter((f) => !(f in LISTED));
  assert.deepEqual(strange, [], 'a new required box in the reply: make sure it is not asked for while it is hidden, then list it');
});

test('1 · the +1 tick is asked for with a yes only, and always where no yes or no is asked', async () => {
  const { answerPutsPlusOnesAway } = await import('./rsvp-plus-ones');
  const form = (...radios: { value: string; checked: boolean }[]) => ({ querySelectorAll: () => radios }) as never;
  const yes = (checked: boolean) => ({ value: 'attending', checked });
  const no = (checked: boolean) => ({ value: 'declined', checked });
  assert.equal(answerPutsPlusOnesAway(form(yes(true), no(false))), false);
  assert.equal(answerPutsPlusOnesAway(form(yes(false), no(true))), true);
  assert.equal(answerPutsPlusOnesAway(form(yes(false), no(false))), true, 'no answer yet: the boxes are not drawn');
  assert.equal(answerPutsPlusOnesAway(form()), false, 'Add name on Me and a closed list still ask for it');
  const src = read('app/[slug]/_components/rsvp-plus-ones.tsx');
  assert.match(src, /required=\{!putAway\}/);
  assert.match(src, /form\.addEventListener\('change', read\)/, 'a changed answer is not heard');
  // The name typed before a no is not added: the seats are written for a guest who is not declining only.
  assert.match(read('app/[slug]/actions.ts'), /if \(status !== 'declined'\) await nameTheSeats\(/);
});

test('1 · should an unseen box ever refuse, the card says so or walks to it', () => {
  const form = read('app/[slug]/_components/reply-form.tsx');
  assert.match(form, /form\.addEventListener\('invalid', onInvalid, true\)/);
  assert.match(form, /getClientRects\(\)\.length === 0\) \{\s*if \(!box\.closest\('\[data-rsvp-away\]'\)\) setUnseen\(true\);/);
  assert.match(form, /\{REPLY_UNSEEN_BOX\}/);
  assert.match(read('app/[slug]/_components/rsvp-one-at-a-time.tsx'), /findIndex\(\(step\) => step\.contains\(box\)\);\s*show\(form, at >= 0 \? at : index\);/);
});

test('1 · a box in sight that refuses says its own reason at the box, not the browser’s general line', async () => {
  const { neededWordsOf } = await import('./reply-form');
  const place = { dataset: {} };
  const box = (dataset: Record<string, string>, at: unknown = place) => ({ dataset, closest: () => at }) as never;
  assert.deepEqual(neededWordsOf(box({ neededWords: 'Tick to confirm they’re coming' })), { at: place, words: 'Tick to confirm they’re coming' });
  assert.deepEqual(neededWordsOf(box({})), { at: place, words: 'Needed to continue' });
  assert.equal(neededWordsOf(box({}, null)), null, 'a box with no place for a line keeps the browser’s');
  const form = read('app/[slug]/_components/reply-form.tsx');
  // The number's own line stands under its box; the browser's line is only cancelled where one of ours is drawn.
  assert.match(form, /setMobileNeeded\(isMobile \? 'none' : false\);\s*setMobileAt\(isMobile \? box\.parentElement : null\);/);
  assert.match(form, /if \(ours\) e\.preventDefault\(\);\s*if \(box\.getClientRects/, 'the browser’s own line covers ours');
  assert.match(form, /if \(!own && !isMobile\) return;\s*ours = true;\s*e\.preventDefault\(\);\s*box\.focus/);
  assert.match(form, /sayAt\(\s*needed\.at,/);
  // The Terms and the +1's tick each name their place.
  for (const f of ['terms-tick', 'rsvp-plus-ones']) assert.match(read(`app/[slug]/_components/${f}.tsx`), /data-needed-at=""/);
});

test('2 · a guest marked maybe is asked whether they come, before anything else', () => {
  const facts = { rsvpStatus: 'maybe', mealPreference: 'fish', mobile: '09171234567', askMeal: true, askMobile: true };
  assert.deepEqual(rsvpGate({ ...facts, locked: false }), { kind: 'ask', missing: ['attending'], coupleMarked: false });
  assert.deepEqual(rsvpGate({ ...facts, mobile: null, locked: false }), { kind: 'ask', missing: ['attending', 'mobile'], coupleMarked: false });
  // Nobody is asked once the list is final, and the couple's own mark is not "Didn't reply".
  assert.deepEqual(rsvpGate({ ...facts, locked: true }), { kind: 'inside', didntReply: false });
  assert.match(
    read('app/[slug]/invite/reply/page.tsx'),
    /const hasAnswered = gate\.kind === 'inside' && \(guest\.rsvp_status === 'attending' \|\| guest\.rsvp_status === 'declined'\);/,
    '“Your reply is saved” is said to a guest who gave none',
  );
});

const tag = (html: string, value: string) => new RegExp(`<input[^>]*name="face_tagging"[^>]*value="${value}"[^>]*>`).exec(html)?.[0] ?? '';

test('3 · the tagging answer already given is the one shown', async () => {
  const yes = await card({ face_tagging_wanted: true });
  assert.match(tag(yes, 'yes'), /checked/);
  assert.doesNotMatch(tag(yes, 'no'), /checked/);
  const no = await card({ face_tagging_wanted: false });
  assert.match(tag(no, 'no'), /checked/);
  const never = await card({ face_tagging_wanted: null });
  assert.ok(tag(never, 'yes'), 'the question is not on this card: the test proves nothing');
  assert.doesNotMatch(tag(never, 'yes') + tag(never, 'no'), /checked/);
  assert.doesNotMatch(never, /data-face-tagging-unread/);
  // The reply page reads it with the guest's own row, where a failed read stops the page; the Event Hub says it.
  assert.match(read('app/[slug]/invite/reply/page.tsx'), /'guest_id, first_name[^']*face_tagging_wanted'/);
  const unread = await card({ face_tagging_wanted: null, face_tagging_unread: true });
  assert.ok(unread.includes(FACE_TAGGING_UNREAD), 'a failed read looks like a question never answered');
  assert.match(read('app/[slug]/_lib/loaders.ts'), /faceWishUnread \? \{ face_tagging_unread: true \}/);
});

test('4 · seats made in one go keep their places', () => {
  const at = '2026-12-01T00:00:00Z';
  const a = { guest_id: 'a', created_at: at };
  const b = { guest_id: 'b', created_at: at };
  const older = { guest_id: 'z', created_at: '2026-11-01T00:00:00Z' };
  assert.deepEqual([b, a, older].sort(bySeatOrder).map((s) => s.guest_id), ['z', 'a', 'b']);
  assert.deepEqual([a, older, b].sort(bySeatOrder).map((s) => s.guest_id), ['z', 'a', 'b']);
  const open = (guest_id: string) => ({ guest_id, first_name: 'TBA', confirmed_at: null, created_at: at });
  assert.equal(seatToName([open('b'), open('a')]), 'a');
  assert.equal(seatToName([open('a'), open('b')]), 'a');
  const seat = (guest_id: string, first_name: string) => ({ guest_id, plus_one_of_guest_id: 'g', first_name, last_name: 'Cruz', plus_one_name_confirmed_at: at, created_at: at });
  assert.deepEqual(companionNames({ guest_id: 'g' }, [seat('b', 'Ben'), seat('a', 'Ana')]), ['Ana Cruz', 'Ben Cruz']);
  // Every read that numbers them asks the database for the same order.
  for (const rel of [
    'app/[slug]/_lib/plus-one-seats.server.ts',
    'app/[slug]/_lib/loaders.ts',
    'app/dashboard/[eventId]/guests/_components/guest-card-data.ts',
    'app/dashboard/[eventId]/guests/inline-actions.ts',
  ]) {
    const src = read(rel);
    for (const m of src.matchAll(/\.eq\('plus_one_of_guest_id', \w+(?:\.\w+)?\)\s*\.is\('deleted_at', null\)\s*(\.order\('created_at'[^\n]*)\s*([^\n]*)/g)) {
      assert.match(m[2]!, /\.order\('guest_id', \{ ascending: true \}\)/, `${rel} reads the seats in an order that can change`);
    }
  }
});

test('5 · a +1 already on the list says who can take them off, in the event’s own words', async () => {
  const seats = [
    { guest_id: 's-1', name: 'Ben Cruz', first: 'Ben', last: 'Cruz', rsvp_status: 'attending' },
    { guest_id: 's-2', name: null },
  ];
  const html = await card({ plus_one_allowed: true, plus_one_count: 2, plus_one_seats: seats });
  assert.equal(html.split('Already on the list. To take them off, ask the couple.').length - 1, 1, 'said once, for the saved one only');
  const theirs = await card({ plus_one_allowed: true, plus_one_count: 1, plus_one_seats: [{ ...seats[0], linked: true }] });
  assert.doesNotMatch(theirs, /Already on the list/, 'a +1 with their own account answers for themself');
});
