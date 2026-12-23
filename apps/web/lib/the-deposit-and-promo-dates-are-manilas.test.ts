import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { manilaDay } from '@/lib/manila-clock';
import { stripComments } from '@/lib/strip-comments';

/**
 * THE DEPOSIT CARD'S DATES AND THE PROMO BANNER'S END DATE ARE MANILA'S DAY.
 *
 * Owner, 23 Dec 2026: *"yes to all"* — the deposit-reservation dates and the couple promo banner's "Free through
 * Dec 31" show the Manila day, like the rest of the app. DISPLAY ONLY: no amount, rule, or the instant a promo
 * actually ends (`ends_at`) changes.
 *
 * Before: the deposit card (a client component) formatted with no `timeZone` — the browser's zone, or UTC on the
 * server's first paint — and the couple banner (a server component) formatted `ends_at` in the server's UTC, so a
 * window ending at 23:59 Manila on 31 Dec could read "Dec 31" or "Dec 30" depending on where it was drawn.
 *
 * MUTATION: drop `timeZone: MANILA_TZ` from the banner, or put a bare `toLocaleDateString('en-PH', …)` back in the
 * deposit card's `fmtDate` → this fails.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const DEPOSIT = 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx';
const BANNER = 'app/_components/promo-free-window-banner.tsx';

test('the deposit card says its dates with manilaDay', () => {
  const src = read(DEPOSIT);
  assert.match(src, /import \{ manilaDay \} from '@\/lib\/manila-clock';/);
  assert.match(src, /function fmtDate\(iso: string \| null\): string \{\s*return manilaDay\(iso\);\s*\}/);
  assert.doesNotMatch(src, /toLocaleDateString\(/, 'no zone-less date formatter left on the deposit card');
});

test('the couple promo banner formats its end date in Manila', () => {
  const src = read(BANNER);
  assert.match(src, /import \{ MANILA_TZ \} from '@\/lib\/manila-clock';/);
  const fmt = /new Intl\.DateTimeFormat\('en-PH', \{([^}]*)\}\)\.format\(new Date\(promo\.ends_at\)\)/.exec(src);
  assert.ok(fmt, 'the end-date formatter is there');
  assert.match(fmt[1] ?? '', /timeZone: MANILA_TZ/);
});

test('a moment after 4 PM UTC is already the next Manila day', () => {
  // 31 Dec 16:30 UTC = 1 Jan 00:30 Manila; 31 Dec 15:59 UTC = 31 Dec 23:59 Manila.
  assert.equal(manilaDay('2026-12-31T16:30:00Z'), 'Jan 1, 2027');
  assert.equal(manilaDay('2026-12-31T15:59:00Z'), 'Dec 31, 2026');
  assert.equal(manilaDay(null), '');
  assert.equal(
    new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(new Date('2026-12-30T16:30:00Z')),
    'Dec 31',
  );
});
