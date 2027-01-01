/**
 * GUARD — THE PER-GUEST SUPPLIER ROW GREYS, NEVER HIDES (owner 2026-11-13).
 * Owner, verbatim: "do not hide it. just grey it out until there is an available pax related booked supplier" ·
 * "same on guest card". Both places draw a greyed, unpressable row while no supplier is priced per head, and a
 * refused read says "Couldn't load" — never "none yet" (a failure must not render as emptiness).
 *
 * 🍽 Seat plan 2a (item 6, 10 Dec): the row left Show & sort for one quiet line under the Guests headline's counts — the
 * ruling moved with it: with no per-head supplier the line is drawn GREYED, never dropped.
 *
 * The 8 Dec simpler pop-ups ("a row that can't be used isn't shown") do NOT reach this row: hiding it in Show & sort
 * was held by the controller as a reversal of the verbatim ruling (#8883 review). Only the owner can lift it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const G = join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'guests');
const read = (p: string) => stripComments(readFileSync(join(G, p), 'utf8'));

test('the headline always draws the per-guest line; with no service it is greyed, and a refusal says so', () => {
  const screen = read('_components/guests-screen.tsx');
  const line = screen.slice(screen.indexOf('{paxRefused ? ('), screen.indexOf('data-roster-extra'));
  assert.ok(line.length > 0, 'the per-guest line is gone from the headline');
  assert.match(line, /^\{paxRefused \? \(\s*<p[^>]*data-guests-pax="refused">\s*Per-guest suppliers: couldn’t read/, 'a refusal no longer says so');
  assert.match(line, /\) : paxServices\.length > 0 \? \([\s\S]*?\) : \(\s*<p className=\{styles\.sumPax\} aria-disabled="true" data-guests-pax="none">\s*Per-guest suppliers · \{paxUnshared \? 'not shared with you' : 'none yet'\}/, 'with no per-head service the line is hidden, not greyed');
  assert.match(readFileSync(join(G, '_components/guests-screen.module.css'), 'utf8'), /\.sumPax\[aria-disabled='true'\] \{\s*opacity: 0\.8;/, 'the line is not greyed (0.8 since 12 Dec: 0.5 on grey words was 1.8:1 in light)');
  assert.match(read('page.tsx'), /paxRefused=\{!notCountedList\}/);
  // Who may not read the suppliers is not told there are none.
  assert.match(read('page.tsx'), /paxUnshared=\{isDelegateWithoutArea\(viewer, 'vendors'\)\}/);
});

test('the guest card draws a greyed "Not counted for" that posts nothing while no service is per head', () => {
  const card = read('_components/guest-card-body.tsx');
  const greyed = card.match(/data-card-not-counted-none=""[\s\S]*?<\/div>/)?.[0] ?? '';
  assert.ok(greyed, 'the greyed row exists');
  assert.match(card, /aria-disabled="true" className="pointer-events-none[^"]*opacity-50[^"]*" data-card-not-counted-none=""/);
  assert.match(greyed, /name="not_counted_unavailable"/, 'a decoy name, never the real field');
  assert.doesNotMatch(greyed, /NOT_COUNTED_POSTED|NOT_COUNTED_FIELD/, 'the greyed row can never save');
  assert.match(greyed, /Couldn’t load your suppliers/, 'a refused read is said as such');
});
