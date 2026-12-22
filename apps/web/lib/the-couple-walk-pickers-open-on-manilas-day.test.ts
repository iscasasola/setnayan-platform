/**
 * 🔒 THE COUPLE AND GUEST WALK (22 Dec 2026) — THE DATE PICKERS' "TODAY" IS MANILA'S, AND TWO MORE STAMPS SAY MANILA'S DAY.
 *
 * Owner, 20 Dec 2026: "yes keep going… you do not ask decisions from me." The Ship's ruling (lib/manila-clock.ts, 20 Dec
 * 2026): hosts see Manila time everywhere — Setnayan is a Philippine event platform.
 *
 * Walked at 390 and 1440 with the browser on another clock:
 *   · The wedding's "When's the big day?" calendar (and the Suppliers fact sheet's, the same DateCalendar) counted today
 *     from the phone's own midnight. At 2 AM Manila on the 23rd a phone abroad still offered the 22nd, and the server's
 *     first paint (UTC) and a Manila phone disagreed on today from midnight to 8 AM.
 *   · Set your date's picker kept "today" in a MODULE constant — on the server, frozen at the instance's first load in UTC,
 *     so its SSR'd `min` could be days old.
 *   · "N months to plan" on a candidate day counted from the server's UTC day.
 *   · A contract's date and a finished live stream's "Ended …" were drawn on the server with no zone: the UTC day.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('the date calendar opens on Manila’s today, not the phone’s midnight', () => {
  const src = code('app/onboarding/_shared/date-calendar.tsx');
  assert.match(src, /const today = useMemo\(\(\) => fromISO\(manilaDayKey\(\)\), \[\]\);/, 'the calendar’s today left Manila');
  assert.doesNotMatch(src, /setHours\(0, 0, 0, 0\)/, 'the calendar counts today from the phone’s midnight again');
});

test('Set your date reads Manila’s today when it opens — never a module constant', () => {
  const src = code('app/dashboard/[eventId]/date-selection/_components/date-picker.tsx');
  assert.doesNotMatch(src, /TODAY_ISO/, 'a module-level today is back (frozen at the server instance’s first load)');
  assert.match(src, /const \[todayISO\] = useState\(\(\) => manilaDayKey\(\)\);/);
  assert.match(src, /min=\{eventDateMinFor\(todayISO, dateExempt\)\}/);
  const page = code('app/dashboard/[eventId]/date-selection/page.tsx');
  const prep = page.slice(page.indexOf('function prepStatus'), page.indexOf('let status', page.indexOf('function prepStatus')));
  assert.match(prep, /manilaDayKey\(\)/, '"months to plan" counts from the server’s day again');
  assert.doesNotMatch(prep, /new Date\(\)/);
});

test('a contract’s date and a stream’s "Ended" say Manila’s day', () => {
  assert.match(code('app/_components/contracts/contract-card.tsx'), /\{manilaDay\(createdAt\)\}/);
  const rec = code('app/_components/live-studio-recordings-card.tsx');
  assert.match(rec, /`Ended \$\{new Date\(rec\.endedAt\)\.toLocaleDateString\('en-PH', \{[^}]*timeZone: MANILA_TZ,\s*\}\)\}`/, 'the stream’s end is drawn on the server’s UTC day again');
});
