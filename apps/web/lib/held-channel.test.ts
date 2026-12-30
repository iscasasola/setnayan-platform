/** 🤝 GUARD — a chat drawn twice on one page never crashes it: one presence channel for both, and a message channel each. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOLD_AFTER_LAST_MS, holdChannel } from '@/lib/held-channel';
import { stripComments } from '@/lib/strip-comments';

function rig() {
  let opened = 0;
  const closed: number[] = [];
  let tell: (say: (ear: string[]) => void) => void = () => {};
  const hold = (key: string, ear: string[]) =>
    holdChannel<number, string[]>(key, ear, (t) => { tell = t; opened += 1; return opened; }, (c) => { closed.push(c); });
  return { hold, closed, opened: () => opened, tell: (w: string) => tell((e) => e.push(w)) };
}

test('two copies share one channel and both hear it; it closes only after the last leaves', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const r = rig();
  const a: string[] = [];
  const b: string[] = [];
  const one = r.hold('k1', a);
  const two = r.hold('k1', b);
  assert.deepEqual([r.opened(), one.first, two.first, two.channel], [1, true, false, one.channel]);
  r.tell('hi');
  assert.deepEqual([a, b], [['hi'], ['hi']]);
  one.leave();
  one.leave();
  t.mock.timers.tick(HOLD_AFTER_LAST_MS);
  assert.deepEqual(r.closed, [], 'one copy leaving closed it for the other');
  r.tell('again');
  assert.deepEqual([a, b], [['hi'], ['hi', 'again']]);
  two.leave();
  t.mock.timers.tick(HOLD_AFTER_LAST_MS);
  assert.deepEqual(r.closed, [1]);
});

test('a swap keeps the channel; after a real close the next copy opens a new one', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const r = rig();
  r.hold('k2', []).leave();
  const next = r.hold('k2', []);
  t.mock.timers.tick(HOLD_AFTER_LAST_MS * 2);
  assert.deepEqual([r.opened(), r.closed], [1, []]);
  next.leave();
  t.mock.timers.tick(HOLD_AFTER_LAST_MS);
  assert.equal(r.hold('k2', []).first, true);
  assert.deepEqual([r.opened(), r.closed], [2, [1]]);
});

test('the chat uses both: a message channel of its own, and the held presence channel', () => {
  const s = stripComments(readFileSync(join(__dirname, '..', 'app/_components/chat-message-stream.tsx'), 'utf8'));
  assert.match(s, /\.channel\(`chat-\$\{threadId\}:\$\{instance\}`\)/, 'two copies of a chat ask for the same message channel (the page crashes)');
  assert.match(s, /holdChannel<RealtimeChannel, PresenceEar>\(/, 'the presence channel is not shared');
  assert.doesNotMatch(s, /void supabase\.removeChannel\(channel\);\s*\};\s*\}, \[supabase, threadId, currentUserId, viewerRole\]/, 'one copy leaving closes presence for the other');
});
