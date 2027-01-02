import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { stripComments } from '@/lib/strip-comments';

const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const LAYOUT = src('app/dashboard/[eventId]/layout.tsx');
const PAGE = src('app/dashboard/[eventId]/page.tsx');
const TODAY = src('lib/event-today-read.server.ts');

test('the menu counts the guests only for whoever the guest list is shared with', () => {
  assert.match(LAYOUT, /guestListOpenP = applyDelegateAccessWindow\([^;]+resolveAreaLevel\(p, 'guest_list'\) !== null\)\s*\.catch\(\(\) => false\);/);
  assert.match(LAYOUT, /guestCountRead = Promise\.all\(\[countGuestsByEvent\(supabase, eventId\)\.catch\(\(\) => null\), guestListOpenP\]\)\.then\(\(\[n, open\]\) => \(open \? n : null\)\);/);
});

test('the offline lines leave out a part that is not shared, never "0"', () => {
  assert.match(TODAY, /seats: isDelegateWithoutArea\(v, 'seat_plan'\),/);
  assert.match(PAGE, /notShared: Record<string, boolean> = \{ guests: todayRaw\.closed\.guests, seats: todayRaw\.closed\.seats, run: todayRaw\.closed\.schedule \};/);
  assert.match(PAGE, /\]\.filter\(\(r\) => !notShared\[r\.key\]\)/);
});

test('the plan stays out of Home where Schedule is closed, and the list says it is not open', () => {
  assert.match(TODAY, /const homeChecklist = raw\.closed\.schedule \? null : raw\.checklist;/);
  assert.match(PAGE, /scheduleClosed=\{todayRaw\.closed\.schedule\}/);
  assert.match(src('app/dashboard/[eventId]/_components/home-first-screen.tsx'), /closed=\{todayList\?\.closed \|\| scheduleClosed\}/);
});
