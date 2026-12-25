/**
 * the-saved-mark-waits-for-its-slot.test.ts — SW-HYDR, final check A2-P11 (25 Nov 2026).
 *
 * Every Schedule load threw React #418 (a hydration mismatch) and re-drew the page on the phone. Caught in the browser
 * on the staging copy: React's internal mismatch (#519) was thrown at `div[data-schedule-copy]`, the empty slot the page
 * sends for the saved mark. The schedule layout's `ScheduleSavedSlot` hydrates first and drew the mark INTO that slot
 * before the page's own Suspense boundary had hydrated, so React found children the server never drew. Proved by
 * rewriting the page response so the mark could not find its slot: #418 gone (2 of 2), and back as served (2 of 2).
 *
 * The rule held here: the mark is drawn only into a slot React has already claimed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { isClaimedByReact } from '@/lib/react-claimed';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string): string => stripComments(readFileSync(join(web, rel), 'utf8'));

test('isClaimedByReact: only an element React has hydrated carries its fiber key', () => {
  assert.equal(isClaimedByReact({}), false, 'a server-drawn node React has not reached');
  assert.equal(isClaimedByReact({ dataset: {} }), false);
  assert.equal(isClaimedByReact({ __reactFiber$k3j2: {}, __reactProps$k3j2: {} }), true);
  assert.equal(isClaimedByReact({ __reactProps$k3j2: {} }), false, 'props alone is not the claim');
});

test('the saved mark is portaled only into a slot React has claimed, never on the layout’s first hydrated render', () => {
  const s = src('app/_components/offline-ready/schedule-saved-slot.tsx');
  assert.doesNotMatch(s, /useMemo\(\(\) => \(hydrated \? readSlot\(\) : null\)/, 'the old draw-at-once read');
  assert.match(s, /if \(found && isClaimedByReact\(found\.el\) && found\.el\.closest\('\[data-page-up\]'\)\) return setSlot\(found\);/);
  assert.match(s, /frame = requestAnimationFrame\(look\);/, 'it keeps looking, a frame at a time');
  assert.ok(s.indexOf('if (!slot) return null;') < s.indexOf('createPortal('), 'no portal before the slot is claimed');
});

/* 25 Dec 2026, guest walk: "claimed" is written while React is still rendering, and a slow phone drops that render and
   starts it over — with the mark already in the slot. The wait is for the page to be UP. */
test('…and only once the page around the slot is committed: an effect of its own wrapper says so', () => {
  const wrap = src('app/_components/last-seen/last-seen-capture.tsx');
  assert.match(wrap, /useEffect\(\(\) => \{\s*ref\.current\?\.setAttribute\('data-page-up', ''\);/, 'the page never says it is up');
  assert.doesNotMatch(wrap, /<div[^>]*data-page-up/, 'drawn by the server it would say so before React arrives');
  const page = src('app/dashboard/[eventId]/schedule/page.tsx');
  const open = page.indexOf('<LastSeenCapture page="schedule">');
  const slot = page.indexOf('data-schedule-copy=""');
  assert.ok(open > 0 && slot > open && page.indexOf('</LastSeenCapture>', slot) > slot, 'the slot stands outside the wrapper: the mark would never be drawn');
});
