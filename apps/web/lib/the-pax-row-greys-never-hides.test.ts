/**
 * GUARD — THE PER-GUEST SUPPLIER ROW (owner 2026-11-13, amended 8 Dec 2026 for the Show & sort pop-up).
 * Owner, verbatim (13 Nov): "do not hide it. just grey it out until there is an available pax related booked supplier" ·
 * "same on guest card". The guest card still draws a greyed, unpressable row while no supplier is priced per head.
 * Show & sort (owner 8 Dec: "this pop up is not simplified?"; the controller's look rule 3 — a row that can't be used
 * isn't shown in a pop-up until it can be) no longer draws the "None yet" row. In BOTH places a refused read is drawn,
 * greyed, and says "Couldn't load" — never "none yet", never nothing (a failure must not render as emptiness).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const G = join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'guests');
const read = (p: string) => stripComments(readFileSync(join(G, p), 'utf8'));

test('Show & sort draws the pax topic once a service is per head; a refusal is drawn greyed and says so', () => {
  const screen = read('_components/guests-screen.tsx');
  assert.match(screen, /pax=\{\{\s*services: paxServices,\s*refused: paxRefused,/, 'pax is always handed to the sheet (it decides)');
  const panel = read('_components/guests-filter-panel.tsx');
  assert.match(panel, /\{pax && \(pax\.services\.length > 0 \|\| pax\.refused\) \? \(/, 'the pax topic is drawn with no service and no refusal (a row that cannot be used), or hidden on a refusal');
  assert.match(panel, /pax\.services\.length === 0 \?[\s\S]{0,200}aria-disabled="true"[\s\S]{0,120}opacity-50/, 'the refused row is not greyed');
  assert.match(panel, /line=\{PAX_REFUSED_LINE\}/, 'the refused row does not say it could not load');
  assert.doesNotMatch(panel, /None yet/, 'the unusable "None yet" row is back in the pop-up');
  assert.match(read('page.tsx'), /paxRefused=\{!notCountedList\}/);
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
