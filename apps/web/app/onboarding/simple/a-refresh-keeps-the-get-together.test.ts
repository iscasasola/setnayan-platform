/**
 * a-refresh-keeps-the-get-together.test.ts — the Get-together's form (/onboarding/simple) lost everything typed when
 * the page was refreshed (walk of 24 Dec 2026). It keeps the same draft as the other flows (lib/onboarding/draft.ts).
 * The rules are run here against a pretend browser; the wiring that calls them is read from the source.
 *
 * SABOTAGE: the owner check dropped from `readSimpleDraft` → 1 red · `forgetSimpleDraft()` dropped from the form → 1
 * red · a refusal in actions.ts sent to a page without `?error=` → 1 red.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { DRAFT_TTL_MS, onboardingDraftKey } from '@/lib/onboarding/draft';
import {
  SIMPLE_DRAFT_KEY,
  forgetSimpleDraft,
  keepSimpleDraft,
  readSimpleDraft,
  redirectTarget,
  saveMadeTheEvent,
} from './_components/simple-draft';

const APP = join(import.meta.dirname, '../..');
const read = (f: string) => stripComments(readFileSync(join(APP, f), 'utf8'));
const FLOW = read('onboarding/simple/_components/simple-setup-flow.tsx');
const FORM = read('onboarding/simple/_components/simple-form.tsx');

const store = new Map<string, string>();
const working = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const browser = (localStorage: unknown) => Object.defineProperty(globalThis, 'localStorage', { value: localStorage, configurable: true });
beforeEach(() => {
  store.clear();
  browser(working);
});

test('a refresh gives back the answers and the screen', () => {
  keepSimpleDraft('one', { name: 'Potluck', when: '2027-03-06', screen: 'setup_look' });
  keepSimpleDraft('one', { carried: { name: 'Shop', dependentId: 'd1' } });
  const d = readSimpleDraft('one', false);
  assert.equal(d?.name, 'Potluck');
  assert.equal(d?.screen, 'setup_look');
  assert.equal(d?.carried?.dependentId, 'd1');
  // Found by name in the list the restored rows build, and nothing is written over it before that.
  assert.match(FLOW, /\['needs', \.\.\.cards, 'finish'\]\.indexOf\(returnTo\)/);
  assert.match(FLOW, /if \(!hydrated \|\| returnTo !== null\) return;\s*draft\?\.keep\(/);
});

test('another account on this device finds nothing, and the first person’s draft is gone', () => {
  keepSimpleDraft('one', { name: 'Potluck' });
  assert.equal(readSimpleDraft('two', false), null);
  assert.equal(store.size, 0);
  keepSimpleDraft('one', { name: 'Potluck' });
  keepSimpleDraft('two', { when: '2027-01-01' });
  assert.equal(readSimpleDraft('two', false)?.name, undefined, 'one person’s words joined another’s draft');
  assert.match(read('onboarding/simple/page.tsx'), /<SimpleForm action=\{commitSimpleEvent\} owner=\{user\.id\} refused=\{refused\}/);
});

test('the draft goes when the event is made, and a refused save keeps it', () => {
  assert.match(FORM, /if \(to !== null && saveMadeTheEvent\(to\)\) \{\s*made\.current = true;\s*forgetSimpleDraft\(\);\s*\}\s*throw e;/);
  assert.match(FORM, /if \(!made\.current\) keepSimpleDraft/);
  assert.equal(redirectTarget({ digest: 'NEXT_REDIRECT;push;/dashboard/e1?a=1;2;307;' }), '/dashboard/e1?a=1;2');
  assert.equal(redirectTarget(new Error('dropped')), null, 'a dropped connection is not an answer');
  assert.ok(saveMadeTheEvent('/dashboard/e1'));
  assert.ok(saveMadeTheEvent('/pay/ref'));
  // Every fixed address the commit sends to is a refusal; only the made event's address is worked out.
  const sent = [...read('onboarding/simple/actions.ts').matchAll(/redirect\(\s*(['`])(.+?)\1/g)].map((m) => m[2]!);
  assert.ok(sent.length >= 8, `anti-vacuity: ${sent.length}`);
  for (const to of sent) assert.equal(saveMadeTheEvent(to), false, `${to} would throw the draft away`);
});

test('a save answered without saying where: the next page settles it', () => {
  keepSimpleDraft('one', { name: 'Potluck' });
  keepSimpleDraft('one', { answered: true });
  assert.equal(readSimpleDraft('one', true)?.name, 'Potluck', 'refused: kept');
  assert.equal(readSimpleDraft('one', false), null, 'made: gone');
});

test('starting one from the create grid opens empty', () => {
  assert.match(
    read('dashboard/(account)/create-event/_components/event-type-picker.tsx'),
    /if \(type\.key === 'simple_event'\) forgetOnboardingDraft\(onboardingDraftKey\(type\.key\)\);/,
  );
  assert.equal(SIMPLE_DRAFT_KEY, onboardingDraftKey('simple_event'));
});

test('an old or unreadable draft, and a browser with no storage, are simply no draft', () => {
  store.set(SIMPLE_DRAFT_KEY, JSON.stringify({ v: 1, owner: 'one', startedAt: Date.now() - DRAFT_TTL_MS - 1 }));
  assert.equal(readSimpleDraft('one', false), null);
  store.set(SIMPLE_DRAFT_KEY, '{not json');
  assert.equal(readSimpleDraft('one', false), null);
  const refuse = () => {
    throw new Error('blocked');
  };
  browser({ getItem: refuse, setItem: refuse, removeItem: refuse });
  keepSimpleDraft('one', { name: 'x' });
  forgetSimpleDraft();
  assert.equal(readSimpleDraft('one', false), null);
});

test('the Papic picks are a purchase: never in the draft, kept only across a refused save', () => {
  const picks = read('onboarding/simple/_components/papic-step-fields.tsx');
  assert.doesNotMatch(picks, /SimpleDraftContext|localStorage/);
  assert.match(picks, /if \(keepPicks && picksInHand\) setSelection\(picksInHand\);\s*else picksInHand = null;/);
  assert.match(read('onboarding/simple/page.tsx'), /keepPicks=\{refused && !fixOnFirst\}/);
});
