/**
 * Walkthrough round 11 (30 Dec 2026): the home lab drew two things the real page no longer does.
 *  · `?type=wake` counted down ("59 days to go") — the real page names the day since #9472 (`solemnWord` → `homeFacts`).
 *  · `?as=coordinator&type=…` read "until Dec 25, 2026" — the wedding fixture's day + 7, not the typed event's.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { labTypedEvent } from '../app/dev/home-lab/lab-event-type';
import { homeFacts } from './home-facts';

const lab = readFileSync(join(__dirname, '..', 'app/dev/home-lab/page.lab.tsx'), 'utf8');

test('the lab hands homeFacts the solemn word, as composeEventToday does', () => {
  assert.match(lab, /solemnWord: T\?\.profile\.terminology\?\.register === 'solemn' \? T\.profile\.terminology\.eventWord : null/);
  const T = labTypedEvent('wake', {})!;
  const f = homeFacts({ eventDate: T.eventDate, precision: 'day', timezone: null, guests: { stats: { total: 0 } as never, measured: false, noReply: 0, coming: 0 }, money: 'hidden', solemnWord: 'wake' });
  assert.equal(f.days.label, 'the wake');
});

test('the coordinator\'s "until" follows the typed event\'s own day', () => {
  assert.match(lab, /labYourAccessRows\(E, labAs, q\.asked === '1', T\?\.eventDate\)/);
  const rows = readFileSync(join(__dirname, '..', 'app/dev/home-lab/lab-event-settings.tsx'), 'utf8');
  assert.match(rows, /asked = false, eventDate = '2026-12-18'\)/, 'the wedding fixture keeps its day');
  assert.match(rows, /window: \{ eventDate, eventEndDate: null, precision: 'day' \}/, 'the window reads the day handed in');
});
