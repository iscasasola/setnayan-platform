/**
 * 🛡 A MAKER DRAFT KEEPS THE JEWELLERY SET, AND THE GOWN MAKER REOPENS ON THE STEP WHERE SHE STOPPED.
 *
 * Owner, 23 Dec 2026 — the follow-ups to the on-device drafts (PR #9207, "keep building the next versions of the makers"):
 *
 *   1. Jewellery: the draft kept only the piece being designed, not the other pieces ticked to go with it as a set. Now
 *      the draft is the set (this piece first, then the ticked ones — the same shape a set reopens from), and ticking a
 *      piece in or out changes the draft. A ticked piece the jeweller no longer allows leaves the set on restore.
 *   2. Gown/Attire: a restored draft opened on the Design step. Now her step (part, step, fine-tune) is kept beside the
 *      design — an `aside` that rides with the draft but is not the design, so moving around alone never makes a draft.
 *   3. Phone check (Playwright, the dev labs at 390×844 and 360×740): at a fixed 64 px the "Picked up where you left off ·
 *      Start fresh" line covered a two-line head (Shoe at 360, Bag) and the Shoe stage's 3D button. Now it sits just
 *      under the maker's own head (notch included: the head is measured, not guessed) and steps down past any control.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { makerDraftKey, readMakerDraft, readMakerDraftRecord, writeMakerDraft } from '@/lib/maker-design-draft';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

function memoryStore(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

test('the aside is kept with the draft and read back, and a draft without one still reads', () => {
  const s = memoryStore();
  const k = makerDraftKey('gown', 't', null);
  assert.ok(writeMakerDraft(s, k, { config: { a: 1 } }, 1000, { tab: 'meas', mi: 3, di: 0, fine: false }));
  assert.deepEqual(readMakerDraftRecord(s, k, 2000), { value: { config: { a: 1 } }, aside: { tab: 'meas', mi: 3, di: 0, fine: false } });
  assert.deepEqual(readMakerDraft(s, k, 2000), { config: { a: 1 } }, 'the design alone, as before');
  writeMakerDraft(s, k, { config: { a: 2 } }, 1000);
  assert.deepEqual(readMakerDraftRecord(s, k, 2000), { value: { config: { a: 2 } }, aside: null }, 'an older draft: no step');
});

test('the hook: the aside never makes a draft on its own, and restore hands it to the check', () => {
  const hook = src('app/_components/maker-design-draft.tsx');
  assert.match(hook, /keep: \(value: T, aside\?: unknown\) => void;/);
  assert.match(hook, /if \(json === baseline\.current\) \{[\s\S]*?if \(onDraft\.current\) writeMakerDraft\(makerDraftStore\(\), keyRef\.current, value, undefined, aside\);\s*else if \(wrote\.current\) removeMakerDraft/, 'back to the opening design: only a restored draft is written');
  assert.match(hook, /result = check\(stored\.value, stored\.aside\);/);
});

test('1 · Jewellery: the draft is the set, this piece first, and a tick changes it', () => {
  const ring = src('app/_components/ring-maker/ring-designer.tsx');
  assert.match(ring, /onDraftChange\(withIt\.length > 0 \? \[current, \.\.\.withIt\] : current\);/);
  assert.match(ring, /now\.picked\.filter\(\(k\) => k !== now\.kind\)\.map\(draftOf\)/);
  assert.match(ring, /useEffect\(reportDraft, \[picked\]\);/, 'ticking a piece in or out is kept');
  const plus = src('app/_components/ring-maker/ring-plus.tsx');
  assert.match(plus, /if \(!Array\.isArray\(raw\)\) return ringPieceOf\(raw, offer\);/);
  assert.match(plus, /if \(pieces\.length === 0 && p == null\) return null;/, 'the piece being designed must still fit');
  assert.match(plus, /useMakerDraft<RingConfig \| JewelConfig \| \(RingConfig \| JewelConfig\)\[\]>/);
});

test('2 · Gown: the step rides beside the design and a restored draft reopens there', () => {
  const chat = src('app/_components/gown-maker/gown-chat-maker.tsx');
  assert.match(chat, /onPlace=\{keepPlace\}/);
  assert.match(chat, /draft\.restore\(\(raw, aside\) => gownDraftOf\(raw, ready\.offer, aside\)\)/);
  assert.match(chat, /tab: restored\.place\?\.tab \?\? \('design' as const\), place: restored\.place/);
  assert.match(chat, /keepDraft\(s, last\.current\.place \?\? undefined\)/);
  const d = src('app/_components/gown-maker/gown-designer.tsx');
  assert.match(d, /useState<Tab>\(\(\) => \(startPlace \? \(startPlace\.tab === 'send' && !send \? 'design' : startPlace\.tab\) : start\)\)/);
  assert.match(d, /useState\(startPlace\?\.mi \?\? 0\)/);
  assert.match(d, /useState\(startPlace\?\.di \?\? 0\)/);
  assert.match(d, /onPlace\?\.\(\{ tab, mi: placeMi, di: placeDi, fine: fineOn \}\)/);
});

test('2 · Gown: a kept step is read back only when it makes sense', () => {
  // gown-designer is a client module with a 3D stage; read the guard's rules from its source instead of importing it.
  const d = src('app/_components/gown-maker/gown-designer.tsx');
  assert.match(d, /export function gownPlaceOf\(raw: unknown\): GownPlace \| null \{/);
  assert.match(d, /p\.tab !== 'meas' && p\.tab !== 'design' && p\.tab !== 'send'/);
  assert.match(d, /Number\.isInteger\(n\) && n >= 0 && n < 100/);
});

test('3 · the line sits under the maker\'s own head and steps past any control it would cover', () => {
  const hook = src('app/_components/maker-design-draft.tsx');
  assert.match(hook, /export function makerDraftLineTop\(line: HTMLElement\): number \| null \{/);
  assert.match(hook, /document\.elementsFromPoint\(vw \/ 2, 4\)\.find\(\(e\) => !line\.contains\(e\)\)/, 'the head of the layer on top, not the chat behind it');
  assert.match(hook, /closest\('\[data-rise-head\],header'\)/, 'a RiseScreen head or a designer\'s own header');
  assert.match(hook, /const LINE_KEEPS_CLEAR = 'button,a\[href\],input,select,textarea,\[role=button\]/);
  assert.match(hook, /return Math\.min\(top, Math\.round\(vh \/ 2\)\);/, 'never pushed down over the steps');
  assert.match(hook, /style=\{top == null \? undefined : \{ top \}\}/);
  assert.match(hook, /top-\[calc\(env\(safe-area-inset-top\)\+64px\)\]/, 'before it is measured: under the notch');
  assert.match(hook, /window\.addEventListener\('resize', place\)/, 'placed again when the phone turns');
});
