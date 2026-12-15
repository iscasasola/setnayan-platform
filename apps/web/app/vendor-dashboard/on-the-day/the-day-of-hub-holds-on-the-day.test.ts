/**
 * QA walk, 15 Dec 2026 — three faults a supplier would have met on an event day, found by walking the shipped Hub
 * components in a browser (390 × 844 touch and 1280 × 800 mouse) on lab data. Each is pinned here.
 *
 *   1 · THE CREW LIST FOLLOWS THE SERVER. `CrewPanel` seeded its rows from `passes` once (`useState(passes)`) and never
 *       read the prop again — yet every save ends in a re-read "of the crew list". The re-read was drawn into
 *       nothing: a phone that scanned the crew QR while the page was open never appeared (its owner looking at
 *       "waiting for Allow") until the supplier left the page and came back. The list now takes each fresh server
 *       answer, and while the QR is live it asks again on the waiting phone's own beat.
 *   2 · THE PAPIC CAMERA'S WORDS MATCH ITS RULE. The tool's line in the Hub (and its how-to) still said "It spends
 *       your Papic credits" — untrue since 23 Nov 2026 (lib/vendor-papic-tier.ts: a supplier's capture spends
 *       nothing; the plan sets the limit).
 *   3 · THE CAMERA'S LIMIT LINE FITS A PHONE. "7 of 10 photos at this event · Go Plus for unlimited" sat in a pill that
 *       could not shrink (`flex: none`, one line): at 390 px it ran 17 px past the right edge, cut mid-word, and
 *       squeezed the plan pill beside it to 20 px (the word "Free" gone).
 *   4 · POST AN UPDATE COMES BACK WITH THE SIGNAL. Its first read failing (the Hub opened from its saved copy, no
 *       signal) was drawn as "switched off": no button, and none after the signal returned, until the page was opened
 *       again. A read that never arrived is now asked again — by itself, and when the phone is back online — and a
 *       button already on screen is not taken away by a later failed read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getModule } from '@/lib/vendor-dayof-modules';
import { WIDGET_GUIDES } from '@/lib/supplier-store-guides';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const panel = read('app/vendor-dashboard/on-the-day/_components/crew-panel.tsx');
const waiting = read('app/join/crew/[token]/_components/crew-waiting-refresh.tsx');
const updates = read('app/vendor-dashboard/on-the-day/_components/vendor-status-updates.tsx');
const css = read('app/vendor-dashboard/_components/set-two/set-two.module.css');

test('1 · the crew list takes a fresh server answer — not only the first one', () => {
  assert.match(panel, /useState<readonly CrewPanelPass\[\]>\(passes\)/, 'the rows are still seeded from the server');
  const effect = panel.match(/useEffect\(\(\) => \{[^}]*setRows\(passes\);\s*\}, \[([^\]]*)\]\);/);
  assert.ok(effect, 'no effect puts a later `passes` on screen — the re-read after a save is drawn into nothing');
  assert.match(effect![1]!, /\bpasses\b/, 'the effect does not run when `passes` changes');
  // A save of ours on its way keeps its optimistic row: the fresh answer is taken when it settles.
  assert.match(effect![0]!, /if \(pending \|\| /, 'a fresh answer may overwrite a save that is still on its way');
  assert.match(effect![1]!, /\bpending\b/, 'the answer skipped during a save is never taken afterwards');
});

test('1 · while the crew QR is live, the open list asks again — only while it is looked at', () => {
  const poll = panel.match(/useEffect\(\(\) => \{\s*if \(!liveQr\) return;[\s\S]*?\}, \[liveQr, router\]\);/);
  assert.ok(poll, 'the crew list never asks again: a phone that scans is not shown until the page is reopened');
  assert.match(poll![0], /document\.visibilityState === 'visible'\) router\.refresh\(\)/, 'it asks while hidden too');
  assert.match(poll![0], /return \(\) => clearInterval\(id\)/, 'the timer outlives the page');
  assert.match(panel, /const liveQr = qr !== null && !unreadable;/, 'it asks with no QR to scan');
  // The same beat as the phone that waits for the Allow.
  assert.match(panel, /export const CREW_LIST_REASK_MS = 15_000;/);
  assert.match(waiting, /\}, 15_000\);/, 'the waiting phone changed its beat — the list should keep the same one');
});

test('2 · the Papic camera never says it spends Papic credits', () => {
  const said = [getModule('vendor_papic').blurb, ...WIDGET_GUIDES.papic_camera.steps.map((s) => `${s.title} ${s.body}`)];
  for (const line of said) {
    assert.doesNotMatch(line, /spends your Papic credits/i, `still says the camera spends credits: “${line}”`);
  }
  assert.match(getModule('vendor_papic').blurb, /spends no Papic credits/);
  // The rule the words follow: nothing in the supplier's capture lane spends.
  assert.match(read('lib/vendor-papic-tier.ts'), /A supplier's captures no longer spend anything/);
});

test('3 · the camera’s limit pill can shrink and wrap — it never runs off a phone', () => {
  const rule = css.match(/\n\.camEnd \{([^}]*)\}/);
  assert.ok(rule, '.camEnd left the stylesheet');
  assert.doesNotMatch(rule![1]!, /flex:\s*none/, 'the limit pill cannot shrink: at 390 px it runs past the right edge');
  assert.match(rule![1]!, /flex:\s*0 1 auto/);
  assert.match(rule![1]!, /white-space:\s*normal/, 'the limit line cannot break onto a second line');
  // The longest line the pill carries is still the one measured (51 characters).
  assert.match(read('lib/vendor-papic-tier.ts'), /photos at this event`;\s*return a\.rule\.liftedBy \? `\$\{head\} · Go \$\{a\.rule\.liftedBy\} for unlimited` : head;/);
});

test('4 · Post an update: a read that never arrived is asked again, not drawn as switched off', () => {
  const load = updates.slice(updates.indexOf('const load = useCallback('), updates.indexOf('function close()'));
  const failed = load.slice(load.indexOf('} catch {'), load.indexOf('} finally {'));
  assert.ok(failed.length > 0, 'the read is no longer caught');
  // The failed branch no longer switches the button off outright — only an answer read for another event is dropped.
  assert.doesNotMatch(failed.replace(/if \(readFor\.current !== eventId\) setActive\(false\);/, ''), /setActive\(false\)/, 'a failed read still reads as "off"');
  assert.match(failed, /retryTimer\.current = setTimeout\(\(\) => void loadRef\.current\(\), LOAD_RETRY_MS \* retries\.current\)/, 'a failed read is never asked again');
  assert.match(failed, /if \(retries\.current < LOAD_RETRIES\)/, 'the retries have no end');
  assert.match(load, /window\.addEventListener\('online', back\)/, 'the phone coming back online does not ask again');
  assert.match(load, /window\.removeEventListener\('online', back\);\s*if \(retryTimer\.current\) clearTimeout\(retryTimer\.current\);/, 'the listener or the timer outlives the page');
  // The server's own "off" (the control, or a caller who is not booked) still draws nothing.
  assert.match(load, /setActive\(view\.active && view\.side !== null\)/);
  assert.match(updates, /if \(!ready \|\| !active \|\| !eventId\) return null;/);
});
