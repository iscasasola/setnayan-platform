/**
 * all-dates-opens-the-whole-month.test.ts — 🔒 checker S7 (walk 27 Nov 2026), owner ruling 29 Nov 2026:
 * *"All dates" opens the whole month.* Everywhere else the Clients calendar rests on the week strip (owner "Yes, all
 * three", 19 Nov — DECISION_LOG "SUPPLIER CLIENTS, CLEANER", Q1).
 *
 *   1 · Today's "All dates" goes through the ONE builder (`routes.vendorDashboard.customersWholeMonth`), never a typed
 *       string, and the builder lands on the calendar (`#calendar`) asking for the month (`?cal=month`);
 *   2 · the page hands that ask to the shipped calendar (`initialWholeMonth`), and nothing else does;
 *   3 · the calendar opens on the whole month when asked, and rests on the week strip when not.
 *
 * Sabotage (run 29 Nov 2026, each reverted): `useState(initialWholeMonth)` → `useState(false)` turns 2 and 3 red; the "All
 * dates" door back to `'/vendor-dashboard/customers?seg=dates'` turns 1 red; `wholeMonth: search.cal === …` → `false`
 * turns 2 red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CLIENTS_WHOLE_MONTH_PARAM, CLIENTS_WHOLE_MONTH_VALUE, routes } from '@/lib/routes';
import { CALENDAR_ANCHOR } from './anchors';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));

test('1 · "All dates" goes through the builder, which lands on the calendar asking for the whole month', () => {
  const href = routes.vendorDashboard.customersWholeMonth();
  const url = new URL(href, 'https://setnayan.com');
  assert.equal(url.pathname, '/vendor-dashboard/customers');
  assert.equal(url.searchParams.get(CLIENTS_WHOLE_MONTH_PARAM), CLIENTS_WHOLE_MONTH_VALUE);
  assert.equal(url.hash, CALENDAR_ANCHOR, 'the door must land on the month itself (`id="calendar"` in customers-pin.tsx)');

  // Five tabs (owner 1 Dec 2026): the "All dates" door left Today with Coming up (it lives on Clients now); Today draws no
  // such door, and no typed string for it is back on Today either. The builder above is still the one way to ask.
  for (const rel of ['../_components/supplier-today-first-screen.tsx', '../_components/supplier-today-screen.tsx', '../_components/today-v2.tsx', '../page.tsx']) {
    const today = read(rel);
    assert.doesNotMatch(today, /label: 'All dates'/, `${rel} draws an "All dates" door on Today`);
    assert.doesNotMatch(today, /'\/vendor-dashboard\/customers\?seg=dates'/, `the typed "All dates" string is back in ${rel}`);
  }
});

test('2 · the page passes the ask to the shipped calendar; no other door asks for it', () => {
  const page = read('page.tsx');
  assert.match(page, /wholeMonth: search\.cal === CLIENTS_WHOLE_MONTH_VALUE/);
  assert.match(page, /initialWholeMonth: wholeMonth/);
  const cal = read('_components/customers-calendar.tsx');
  assert.match(cal, /useState\(initialWholeMonth\)/);
  assert.match(cal, /initialWholeMonth = false/, 'the week strip must stay the default everywhere else');
});

test('3 · the ask decides the rest: the week strip rests only while the month is not opened whole', () => {
  // A source pin, not a render: the calendar imports its server actions (`server-only`), which a unit render cannot load.
  const cal = read('_components/customers-calendar.tsx');
  assert.match(cal, /const \[wholeMonth, setWholeMonth\] = useState\(initialWholeMonth\);/);
  assert.match(cal, /const restWeek = oneScreen && onClients && !wholeMonth;/, 'the week strip no longer follows the whole-month state');
  assert.match(cal, /data-dates-whole-month=\{wholeMonth \? 'open' : 'shut'\}/, '"Whole month" must still fold it back');
  // The one screen mounts the calendar with every month prop the page built, so the ask reaches it.
  const pin = read('_components/customers-pin.tsx');
  assert.match(pin, /<CustomersCalendar \{\.\.\.month\} oneScreen/);
});
