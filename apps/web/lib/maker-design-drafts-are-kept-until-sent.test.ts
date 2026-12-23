/**
 * 🛡 EVERY MAKER KEEPS THE DESIGN IN PROGRESS ON THIS DEVICE UNTIL SEND — ONE HELPER, ALL SIX MAKERS.
 *
 * Owner, 22 Dec 2026: "keep building the next versions of the makers" — the maker walkthrough's leftovers: closing a
 * designer before Send lost the design. Now (lib/maker-design-draft.ts + app/_components/maker-design-draft.tsx):
 *
 *   1. A draft lives in this browser's localStorage only (no table), keyed by maker + chat thread + where the design
 *      started (fresh, or the sent design / shared look it was opened from). Kept 30 days; refused storage = no draft.
 *   2. Each of the six makers (Cake, Gown, Shoe, Jewellery, Bag, Bouquet) reads it through the ONE hook, checks it with its own
 *      server check against the shop's offer, opens on it with "Picked up where you left off · Start fresh", keeps every
 *      change, and forgets it on Send. Previews and labs keep nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import {
  MAKER_DRAFT_MAX_AGE_MS,
  MAKER_DRAFT_PREFIX,
  MAKER_DRAFT_WORDS,
  makerDraftFrom,
  makerDraftKey,
  readMakerDraft,
  removeMakerDraft,
  writeMakerDraft,
} from '@/lib/maker-design-draft';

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

test('1 · a draft is keyed by maker, chat and where it started', () => {
  assert.equal(makerDraftFrom(null), 'new');
  assert.equal(makerDraftFrom({ a: 1 }), makerDraftFrom({ a: 1 }), 'the same sent design gives the same key');
  assert.notEqual(makerDraftFrom({ a: 1 }), makerDraftFrom({ a: 2 }), 'another sent design gets its own draft');
  const k = makerDraftKey('cake', 'thread-1', null);
  assert.ok(k.startsWith(MAKER_DRAFT_PREFIX));
  assert.notEqual(k, makerDraftKey('bag', 'thread-1', null), 'per maker');
  assert.notEqual(k, makerDraftKey('cake', 'thread-2', null), 'per chat (one couple, one shop, one event)');
  assert.notEqual(k, makerDraftKey('cake', 'thread-1', { config: { v: 2 } }), 'a "Change my design" draft is not the fresh one');
});

test('1 · it is kept, read back, expires after 30 days, and storage that throws is no draft', () => {
  const s = memoryStore();
  const k = makerDraftKey('shoe', 't', null);
  assert.equal(readMakerDraft(s, k), null);
  assert.ok(writeMakerDraft(s, k, { type: 'pump' }, 1000));
  assert.deepEqual(readMakerDraft(s, k, 2000), { type: 'pump' });
  assert.equal(readMakerDraft(s, k, 1000 + MAKER_DRAFT_MAX_AGE_MS + 1), null, 'too old: dropped');
  assert.equal(s.getItem(k), null, 'and removed');
  s.setItem(k, 'not json');
  assert.equal(readMakerDraft(s, k), null);
  writeMakerDraft(s, k, { a: 1 });
  removeMakerDraft(s, k);
  assert.equal(readMakerDraft(s, k), null, 'removed on Send');
  const refusing = { getItem: () => { throw new Error('refused'); }, setItem: () => { throw new Error('refused'); }, removeItem: () => { throw new Error('refused'); } } as unknown as Storage;
  assert.equal(readMakerDraft(refusing, k), null);
  assert.equal(writeMakerDraft(refusing, k, { a: 1 }), false);
  assert.doesNotThrow(() => removeMakerDraft(refusing, k));
  assert.equal(readMakerDraft(null, k), null, 'no storage (the server): no draft');
});

test('1 · the hook: the opening design is never kept on its own, and Send forgets the draft', () => {
  const hook = src('app/_components/maker-design-draft.tsx');
  assert.match(hook, /if \(baseline\.current === undefined\) \{\s*baseline\.current = json;\s*return;\s*\}/, 'the first report is the design it opened with');
  assert.match(hook, /const clear = useCallback\(\(\) => \{\s*done\.current = true;/);
  assert.match(hook, /window\.addEventListener\('pagehide', onHide\)/, 'the last change is written as the page goes away');
  assert.match(hook, /\{MAKER_DRAFT_WORDS\.restored\}/);
  assert.match(hook, /\{MAKER_DRAFT_WORDS\.fresh\}/);
  assert.deepEqual(MAKER_DRAFT_WORDS, { restored: 'Picked up where you left off', fresh: 'Start fresh' });
  assert.doesNotMatch(src('lib/maker-design-draft.ts'), /supabase|\.from\(/, 'no table: this device only');
});

// 💐 Owner, 23 Dec 2026: "Put Bouquet on sale" — the sixth maker is held to the same rule.
const MAKERS = [
  { maker: 'cake', file: 'app/_components/cake-maker/cake-designer.tsx', check: /sanitizeCakeConfig\(/, off: /off: preview \|\| seed != null/ },
  { maker: 'bag', file: 'app/_components/bag-maker/bag-designer.tsx', check: /sanitizeBagConfig\(raw, data\.offer\)/, off: /off: preview \|\| seed != null/ },
  { maker: 'bouquet', file: 'app/_components/bouquet-maker/bouquet-designer.tsx', check: /bouquetDraftOf\(raw, read\.data\.offer\)[\s\S]*sanitizeBouquetConfig\(raw, offer\)/, off: /off: preview \|\| seed != null/ },
  { maker: 'shoe', file: 'app/_components/shoe-maker/shoe-chat-maker.tsx', check: /sanitizeShoeConfig\(raw\)/, off: /off: seed != null/ },
  { maker: 'gown', file: 'app/_components/gown-maker/gown-chat-maker.tsx', check: /sanitizeGownConfig\(r\.config, offer\)/, off: /off: seed != null/ },
  { maker: 'jewellery', file: 'app/_components/ring-maker/ring-plus.tsx', check: /sanitizeJewelConfig\(raw, offer\)[\s\S]*sanitizeRingConfig\(raw, offer\)/, off: null },
] as const;

test('2 · all six makers use the one hook, check the draft, show the line, keep changes and forget on Send', () => {
  for (const m of MAKERS) {
    const s = src(m.file);
    assert.match(s, new RegExp(`useMakerDraft<[^>]+>\\(\\{ maker: '${m.maker}', threadId, start`), `${m.maker}: the one hook`);
    if (m.off) assert.match(s, m.off, `${m.maker}: previews and labs keep nothing`);
    assert.match(s, /draft\.restore\(/, `${m.maker}: the draft goes through the maker's own check`);
    assert.match(s, m.check, `${m.maker}: the server's check against the shop's offer`);
    assert.match(s, /<MakerDraftLine show=\{draft\.showLine && restored != null\} onStartFresh=\{draft\.startFresh\} \/>/, `${m.maker}: the line`);
    assert.match(s, /draft\.clear\(\);/, `${m.maker}: Send forgets it`);
    assert.match(s, /restored \?\? start|if \(restored\) return/, `${m.maker}: opens on the draft`);
    assert.match(s, /round=\{draft\.round\}|key=\{draft\.round\}/, `${m.maker}: Start fresh opens again from its own start`);
    assert.match(s, m.maker === 'gown' ? /onChange=\{keepDesign\}/ : /=\{draft\.keep\}/, `${m.maker}: every change is kept`);
  }
  // Every designer reports its changes.
  assert.match(src('app/_components/cake-maker/cake-designer.tsx'), /onDraft\?\.\(\{ config, cardId \}\);/);
  assert.match(src('app/_components/bag-maker/bag-designer.tsx'), /onDraft\?\.\(config\);/);
  assert.match(src('app/_components/bouquet-maker/bouquet-designer.tsx'), /onDraft\?\.\(config\);/);
  assert.match(src('app/_components/shoe-maker/shoe-designer.tsx'), /onDraft\?\.\(config\);/);
  assert.match(src('app/_components/shoe-maker/shoe-designer.tsx'), /<Designer key=\{props\.round \?\? 0\}/);
  const ring = src('app/_components/ring-maker/ring-designer.tsx');
  assert.equal((ring.match(/drafts\.current\.(ring|other\[kind\]) = c;\s*reportDraft\(\);/g) ?? []).length, 2, 'a ring and every other piece');
  assert.match(ring, /<Designer key=\{props\.round \?\? 0\}/);
  assert.match(src('app/_components/gown-maker/gown-designer.tsx'), /onChange\?\.\(\{ config, body \}\)/);
});
