/**
 * 📝 AN UNSENT REPLY SURVIVES A RELOAD — and is one guest's own (lib/reply-draft.ts says why).
 * Guest walk, 24 Dec 2026: "typed words must survive and the page must say so"; "neither may see the other's details".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FACE_TAGGING_FIELD } from './face-tagging-wish';
import { TERMS_FIELD } from './terms-agreement';
import {
  REPLY_DRAFT_KEPT,
  REPLY_DRAFT_KEY,
  REPLY_DRAFT_MAX_AGE_MS,
  clearReplyDraft,
  draftFor,
  draftKeepsBox,
  readReplyDraft,
  redirectIsARefusal,
  saveReplyDraft,
  takeReplyDraft,
  type DraftBox,
} from './reply-draft';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
function store() {
  const held = new Map<string, string>();
  return {
    held,
    getItem: (k: string) => held.get(k) ?? null,
    setItem: (k: string, v: string) => void held.set(k, v),
    removeItem: (k: string) => void held.delete(k),
  };
}
const text = (name: string, value: string, defaultValue = ''): DraftBox => ({ name, type: 'text', value, defaultValue });
const tick = (name: string, value: string, checked: boolean, defaultChecked = false, type = 'radio'): DraftBox => ({ name, type, value, checked, defaultChecked });
const picker = (name: string, value: string, ...options: string[]): DraftBox => ({
  name, type: 'select-one', value, options: options.map((v, i) => ({ value: v, defaultSelected: i === 0 })),
});
const NOW = 1_800_000_000_000;

test('what a guest changed comes back, and only that', () => {
  const s = store();
  saveReplyDraft(s, 'e/g1', readReplyDraft([
    tick('rsvp_status', 'attending', true), tick('rsvp_status', 'declined', false),
    text('contact_mobile', '0917 000 0000'), text('contact_display_name', 'Known', 'Known'),
    picker('meal_preference', 'fish', 'no_preference', 'beef', 'fish'),
  ]), NOW);
  const draft = takeReplyDraft(s, 'e/g1', NOW + 1000)!;
  assert.deepEqual(draftFor(draft, tick('rsvp_status', 'attending', false)), { checked: true });
  assert.equal(draftFor(draft, tick('rsvp_status', 'declined', false)), null);
  assert.deepEqual(draftFor(draft, text('contact_mobile', '')), { value: '0917 000 0000' });
  assert.equal(draftFor(draft, text('contact_display_name', 'Corrected by the couple')), null, 'an untouched box put an old value back');
  assert.deepEqual(draftFor(draft, picker('meal_preference', 'no_preference', 'no_preference', 'fish')), { value: 'fish' });
  assert.equal(draftFor(draft, picker('meal_preference', 'no_preference', 'no_preference', 'beef')), null, 'a dish no longer offered was picked');
  assert.equal(readReplyDraft([text('guest_note', 'as drawn', 'as drawn')]), null);
});

test('never another guest’s, never an old one', () => {
  const s = store();
  const draft = readReplyDraft([text('guest_note', 'private words')]);
  saveReplyDraft(s, 'e/g1', draft, NOW);
  assert.equal(takeReplyDraft(s, 'e/g2', NOW), null);
  assert.equal(s.held.size, 0, 'one guest’s words are still held after another guest’s card was drawn');
  saveReplyDraft(s, 'e/g1', draft, NOW);
  assert.equal(takeReplyDraft(s, 'e/g1', NOW + REPLY_DRAFT_MAX_AGE_MS + 1), null);
  assert.equal(s.held.size, 0);
  s.setItem(REPLY_DRAFT_KEY, '{not json');
  assert.equal(takeReplyDraft(s, 'e/g1', NOW), null);
  saveReplyDraft(s, 'e/g1', draft, NOW);
  clearReplyDraft(s);
  assert.equal(s.held.size, 0);
});

test('a yes to something is asked afresh, and a blocked store changes nothing', () => {
  for (const name of [TERMS_FIELD, FACE_TAGGING_FIELD, 'plus_one_coming_1', '']) assert.equal(draftKeepsBox({ name, type: 'checkbox' }), false, name);
  for (const type of ['hidden', 'file', 'password']) assert.equal(draftKeepsBox({ name: 'x', type }), false, type);
  assert.equal(draftKeepsBox({ name: 'plus_one_first_name_1', type: 'text' }), true);
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => saveReplyDraft(blocked, 'e/g1', { text: { a: 'b' }, ticks: {} }, NOW));
  assert.equal(takeReplyDraft(blocked, 'e/g1', NOW), null);
  assert.equal(takeReplyDraft(null, 'e/g1', NOW), null);
});

test('a landed reply clears the words, a refused one keeps them', () => {
  const to = (url: string) => `NEXT_REDIRECT;push;${url};307;`;
  // Every refusal `submitRsvp` answers with, read from the action itself.
  const refusals = [...new Set([...read('app/[slug]/actions.ts').matchAll(/\?rsvp=([a-z]+)/g)].map((m) => m[1]!))];
  assert.ok(refusals.length >= 4, `anti-vacuity: ${refusals.join(', ')}`);
  for (const r of refusals) assert.equal(redirectIsARefusal(to(`/fx?rsvp=${r}`)), true, r);
  for (const url of ['/fx?rsvp=ok', '/fx?rsvp=saved', '/fx/invite', '/fx']) assert.equal(redirectIsARefusal(to(url)), false, url);
});

test('the card is wired to it: filled before paint, kept on every change, emptied on Switch, and said', () => {
  const form = read('app/[slug]/_components/reply-form.tsx');
  assert.match(form, /useLayoutEffect\(\(\) => \{\s*if \(draftOwner && formEl\.current && fillFromDraft\(formEl\.current, draftOwner\)\) setKept\(true\);/);
  assert.match(form, /const onEdit = \(\) => \{\s*readAnswer\(\);\s*keepDraft\(\);\s*\};/);
  assert.match(form, /endsWith\('\/sign-out'\)\) clearReplyDraft\(/);
  assert.match(form, /!redirectIsARefusal\(/);
  assert.match(form, /data-reply-draft-kept=""[^>]*>\s*\{REPLY_DRAFT_KEPT\}/);
  assert.match(REPLY_DRAFT_KEPT, /not sent until you press Send/);
  const widget = read('app/[slug]/_components/rsvp-widget.tsx');
  assert.match(widget, /const draftOwner = previewEveryQuestion \? undefined : `\$\{eventId\}\/\$\{guest\.guest_id\}`;/, 'the words are not tied to one guest of one event');
  assert.equal(widget.match(/<ReplyForm action=\{action\} draftOwner=\{draftOwner\}/g)?.length, 2, 'the card and the missing-details card');
});
