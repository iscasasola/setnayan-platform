/**
 * a-draft-is-one-persons.test.ts — the wedding flow and /onboarding/[type] kept one draft per device, so the next person
 * on it was shown the last one's answers for up to 30 days. The rule (lib/onboarding/draft.ts) runs here against a
 * pretend browser for every owner and visitor; the wiring that calls it is read from the source.
 *
 * SABOTAGE: `mine.owner !== owner` never true in `readDraftFor` → 8 red · `handoff` ignored → 6 red · the untouched
 * check dropped from `keep` → 1 red · `is_anonymous` dropped from `draftOwnerOf` → 1 red.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { LAST_SEEN_PREFIX } from '@/lib/last-seen/wipe';
import {
  CLAIM_WITHOUT_HANDOFF_MS,
  DRAFT_TTL_MS,
  draftOwnerOf,
  markChangingWho,
  markNewStart,
  onboardingDraftFor,
  onboardingDraftKey,
  readDraftFor,
  signedOutDraftKey,
  takeArrival,
  writeDraftFor,
} from '@/lib/onboarding/draft';
import { ONBOARDING_DRAFT_KEY } from './wedding/types';

const APP = join(import.meta.dirname, '..');
const read = (f: string) => stripComments(readFileSync(join(APP, f), 'utf8'));
const GENERIC = read('onboarding/[type]/_components/generic-onboarding.tsx');
const WEDDING = read('onboarding/wedding/_components/onboarding-shell.tsx');

const pretend = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
let local = pretend();
let session = pretend();
const browser = (l: unknown, s: unknown) => {
  Object.defineProperty(globalThis, 'localStorage', { value: l, configurable: true });
  Object.defineProperty(globalThis, 'window', { value: { localStorage: l, sessionStorage: s }, configurable: true });
};
beforeEach(() => {
  local = pretend();
  session = pretend();
  browser(local, session);
});

const MIN = 60_000;
type D = { v?: 1; startedAt?: number; lastSavedAt?: string; name: string };
/** The two shapes a draft is dated in: every type's, and the wedding's. */
const SHAPES = [
  { key: onboardingDraftKey('birthday'), at: (name: string, ago = 0): D => ({ v: 1, startedAt: Date.now() - ago, name }) },
  { key: ONBOARDING_DRAFT_KEY, at: (name: string, ago = 0): D => ({ startedAt: 1, lastSavedAt: new Date(Date.now() - ago).toISOString(), name }) },
];
const seen = (key: string, who: string | null, handoff = false) => readDraftFor<D>(key, who, handoff)?.name ?? null;

for (const { key, at } of SHAPES) {
  const flow = key === ONBOARDING_DRAFT_KEY ? 'wedding' : 'other types';

  test(`${flow} · an owned draft: its owner sees it, a signed-out visitor does not, another account deletes it`, () => {
    writeDraftFor(key, 'ana', at('Ana', 20 * 24 * 60 * MIN));
    assert.equal(seen(key, 'ana'), 'Ana');
    assert.equal(seen(key, null), null);
    assert.equal(seen(key, null, true), null, 'the sign-in address does not open it either');
    assert.equal(seen(key, 'ana'), 'Ana', 'it did not wait for its owner');
    assert.equal(seen(key, 'ben', true), null);
    assert.equal(seen(key, 'ana'), null, 'it outlived another account opening the form');
    assert.equal(local.m.size, 0);
  });

  test(`${flow} · a signed-out visitor's typing never replaces an owner's draft`, () => {
    writeDraftFor(key, 'ana', at('Ana'));
    writeDraftFor(key, null, at('Visitor'));
    assert.equal(seen(key, null), 'Visitor');
    assert.equal(seen(key, 'ana'), 'Ana');
  });

  test(`${flow} · signed out, then signed in through the flow: kept at any age, and theirs from then on`, () => {
    writeDraftFor(key, null, at('Typed first', 5 * 24 * 60 * MIN));
    assert.equal(seen(key, null), 'Typed first', 'a refresh before signing in');
    assert.equal(seen(key, 'ana', true), 'Typed first');
    assert.equal(seen(key, null), null, 'still open to a signed-out visitor');
    assert.equal(seen(key, 'ana'), 'Typed first', 'a refresh after signing in');
    assert.equal(seen(key, 'ben'), null);
  });

  test(`${flow} · signed in from another door: kept within one sitting, unseen after`, () => {
    writeDraftFor(key, null, at('Just now', CLAIM_WITHOUT_HANDOFF_MS - MIN));
    assert.equal(seen(key, 'ana'), 'Just now');
    local.m.clear();
    writeDraftFor(key, null, at('This morning', CLAIM_WITHOUT_HANDOFF_MS + MIN));
    assert.equal(seen(key, 'ben'), null);
    writeDraftFor(key, 'ben', at('Ben'));
    assert.equal(seen(key, null), 'This morning', 'the person who typed it lost it');
  });

  test(`${flow} · both kinds here: the flow's sign-in brings the newer one, any other visit the account's own`, () => {
    writeDraftFor(key, 'ana', at('Older', 60 * MIN));
    writeDraftFor(key, null, at('Newer', MIN));
    assert.equal(seen(key, 'ana'), 'Older');
    assert.equal(seen(key, 'ana', true), 'Newer');
    // Her session ended midway and she signed back in: an older signed-out draft must not take its place.
    writeDraftFor(key, 'ana', at('Hers'));
    writeDraftFor(key, null, at('Old visitor', 60 * MIN));
    assert.equal(seen(key, 'ana', true), 'Hers');
    // Somebody else's owned draft never stands in the way.
    writeDraftFor(key, 'ben', at('Ben'));
    assert.equal(seen(key, 'ana', true), 'Old visitor');
  });

  test(`${flow} · a draft from before owners: the first person to open it keeps it, then it is theirs alone`, () => {
    local.setItem(key, JSON.stringify(at('Before', 10 * 24 * 60 * MIN)));
    assert.equal(seen(key, 'ana'), 'Before');
    assert.equal(seen(key, null), null);
    assert.equal(seen(key, 'ben'), null);
    local.setItem(key, JSON.stringify(at('Before', 10 * 24 * 60 * MIN)));
    assert.equal(seen(key, null), 'Before');
    assert.equal(seen(key, 'ben'), null, 'opened signed out, it is a signed-out draft');
    assert.equal(seen(key, 'ana', true), 'Before');
  });

  test(`${flow} · too old, unreadable, or refused by the browser: no draft, and nothing breaks`, () => {
    for (const who of ['ana', null]) {
      writeDraftFor(key, who, at('Old', DRAFT_TTL_MS + MIN));
      assert.equal(seen(key, who, true), null);
      local.setItem(who ? key : signedOutDraftKey(key), '{not json');
      assert.equal(seen(key, who, true), null);
    }
    const refuse = () => {
      throw new Error('blocked');
    };
    browser({ getItem: refuse, setItem: refuse, removeItem: refuse }, { getItem: refuse, setItem: refuse, removeItem: refuse });
    for (const who of ['ana', null]) {
      const d = onboardingDraftFor<D>(key, who);
      assert.equal(d.read(true), null);
      d.keep(at('a'));
      d.keep(at('b'));
      d.startAfresh();
      d.forget();
    }
    markNewStart('birthday');
    markChangingWho('birthday');
    assert.equal(takeArrival('birthday'), null);
  });

  test(`${flow} · a browser that is full: the signed-out draft is shown and stays where it was`, () => {
    writeDraftFor(key, null, at('Full'));
    browser({ ...local, setItem: () => { throw new Error('quota'); } }, session);
    assert.equal(seen(key, 'ana', true), 'Full');
    assert.ok(local.getItem(signedOutDraftKey(key)), 'the only copy was deleted');
  });
}

test('one open form: untouched is not a draft, the made event leaves none', () => {
  const { key, at } = SHAPES[0]!;
  writeDraftFor(key, 'ana', at('Ana', MIN));
  // Her session ended; the page reopened signed out, on the sign-in's own address, and nobody typed.
  const out = onboardingDraftFor<D>(key, null);
  assert.equal(out.read(true), null);
  out.keep(at('', 10));
  out.keep(at('', 0));
  assert.equal(seen(key, 'ana', true), 'Ana', 'an empty form replaced the answers');
  out.keep(at('Typed'));
  out.keep(at(''));
  assert.equal(readDraftFor<D>(key, null)?.name, '', 'clearing a box is an answer too');

  const mine = onboardingDraftFor<D>(key, 'ana');
  mine.read(false);
  mine.startAfresh();
  assert.equal(local.getItem(key), null);
  mine.keep(at('Again'));
  assert.equal(seen(key, 'ana'), 'Again');
  mine.forget();
  mine.keep(at('Late re-render'));
  assert.equal(local.getItem(key), null);
});

test('a signed-out page deletes only a signed-out draft', () => {
  const { key, at } = SHAPES[0]!;
  writeDraftFor(key, 'ana', at('Ana'));
  writeDraftFor(key, null, at('Visitor'));
  onboardingDraftFor<D>(key, null).forget();
  assert.equal(seen(key, null), null);
  assert.equal(seen(key, 'ana'), 'Ana');
});

test('the mark is the account id, and an anonymous session is not an account', () => {
  assert.equal(draftOwnerOf({ id: 'u1' }), 'u1');
  assert.equal(draftOwnerOf({ id: 'u1', is_anonymous: true }), null);
  assert.equal(draftOwnerOf(null), null);
  for (const page of ['onboarding/[type]/page.tsx', 'onboarding/wedding/page.tsx']) {
    assert.match(read(page), /draftOwner=\{draftOwnerOf\(user\)\}/, page);
  }
});

test('both flows keep their draft only through the one rule', () => {
  for (const [name, src] of [['[type]', GENERIC], ['wedding', WEDDING]] as const) {
    assert.match(src, /useState\(\(\) => onboardingDraftFor<\w+>\((?:onboardingDraftKey\(eventType\)|ONBOARDING_DRAFT_KEY), draftOwner\)\)/, name);
    assert.match(src, /draft\.read\(resume\)/, name);
    assert.match(src, /draft\.forget\(\);/, name);
    assert.doesNotMatch(src, /localStorage/, `${name} reaches storage around the rule`);
  }
  // Without the draft there is nothing to finish: another account on the sign-in address starts at the first question.
  assert.match(WEDDING, /if \(hydrated && resume && authed && draftRestored\.current\) \{/);
});

test('every way in from the flow comes back with ?resume=1', () => {
  assert.equal(GENERIC.match(/\/login\?next=/g)?.length, GENERIC.match(/\/login\?next=\$\{encodeURIComponent\(`\/onboarding\/\$\{eventType\}\?resume=1`\)\}/g)?.length);
  assert.match(WEDDING, /const RESUME_NEXT = '\/onboarding\/wedding\?resume=1';/);
  assert.match(WEDDING, /<OAuthButtonRow next=\{RESUME_NEXT\}/);
  assert.match(WEDDING, /name="next" value=\{RESUME_NEXT\}/);
  assert.match(WEDDING, /next=\{RESUME_NEXT\}\s*accountType="customer"/);
});

test('signing out leaves the draft for its owner: the sign-out wipe does not name it', () => {
  for (const { key } of SHAPES) assert.ok(!key.startsWith(LAST_SEEN_PREFIX));
});

test('a new start opens empty; "Change who it’s for" keeps the answers; a refresh restores', () => {
  markNewStart('birthday');
  assert.equal(takeArrival('birthday'), 'new_start');
  assert.equal(takeArrival('birthday'), null, 'read once, so a refresh restores');
  markNewStart('debut');
  assert.equal(takeArrival('birthday'), null, 'another type');
  markChangingWho('birthday');
  markNewStart('birthday');
  assert.equal(takeArrival('birthday'), 'changing_who');
  assert.equal(takeArrival('birthday'), null);
  markChangingWho('birthday');
  session.setItem('setnayan_create_change_who_v1', JSON.stringify({ k: 'birthday', t: Date.now() - 11 * MIN }));
  assert.equal(takeArrival('birthday'), null, 'an old mark');

  assert.match(read('dashboard/(account)/create-event/_components/event-type-picker.tsx'), /else if \(type\.key !== 'wedding'\) markNewStart\(type\.key\);/);
  assert.match(GENERIC, /const newStart = arrival !== 'changing_who' && \(arrival !== null \|\| carried !== null \|\| moment !== null\);\s*if \(newStart\) draft\.startAfresh\(\);/);
  assert.match(GENERIC, /const d = newStart \? null : draft\.read\(resume\);/);
  assert.match(GENERIC, /onChange=\{\(\) => markChangingWho\(eventType\)\}/);
  assert.match(read('_components/self-celebrant-lock.tsx'), /href=\{changeHref\} onClick=\{onChange\}/);
});
