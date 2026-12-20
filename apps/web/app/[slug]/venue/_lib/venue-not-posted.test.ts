/** L2 (walk #8925): on the day, a missing room plan is said plainly, never "opens on the day". */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { venueNotPostedWords } from './venue-not-posted';
import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';

const day = new Date('2026-12-12T04:00:00Z'); // noon in Manila on the 12th

test('L2: before the day the plate promises the day; on and after it, it says there is no room', () => {
  assert.match(venueNotPostedWords('2026-12-13', 'day', day).title, /opens on the day/);
  const onTheDay = venueNotPostedWords('2026-12-12', 'day', day);
  assert.equal(onTheDay.dayHasCome, true);
  assert.doesNotMatch(`${onTheDay.title} ${onTheDay.line}`, /opens on the day|come back on the day/i);
  assert.equal(venueNotPostedWords('2026-12-01', 'day', day).dayHasCome, true);
  // A month-only date has no day to open on; it keeps the wait wording.
  assert.equal(venueNotPostedWords('2026-12-01', 'month', day).dayHasCome, false);
});

test('L2: the venue page draws the plate from this one reader and reads the precision it needs', () => {
  const page = readFileSync(join(__dirname, '../page.tsx'), 'utf8');
  assert.match(page, /venueNotPostedWords\(eventRow\.event_date, eventRow\.event_date_precision, new Date\(\), theDayIsOverAt\(theDayFor\(eventRow\)\)\)/);
  assert.match(page, /event_date_precision, slug, landing_page_visibility, \$\{EVENT_CLOCK_COLUMNS\}/);
  assert.match(EVENT_CLOCK_COLUMNS, /^event_date, event_end_date,/);
  assert.doesNotMatch(page, />The 3D room opens on the day</);
});
