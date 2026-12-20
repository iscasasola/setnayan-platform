/**
 * 🔒 THE SUPPLIER-SIDE WALK, ROUND 3 (20 Dec 2026) — THE SUPPLIER'S CLOCK IS MANILA'S TOO.
 *
 * Owner, 19 Dec 2026, the day after the first real wedding: "start the post-wedding walkthrough first" — and on the
 * 20th: "yes keep going… you do not ask decisions from me." Under that word the couple walk (round 2,
 * `lib/the-hosts-clock-is-manilas.test.ts`) decided hosts see Manila time everywhere. This round holds the SUPPLIER's
 * screens to the same clock: Setnayan is a Philippine event platform, and a supplier and the couple who booked them
 * must read one moment one way.
 *
 * Found by rendering the supplier screens with the browser in America/Los_Angeles: a formatter with no `timeZone`
 * says the server's UTC day when a page is drawn there (a review left at 7 AM Manila read as "yesterday"), and the
 * phone's own zone when it is drawn on a phone abroad (the on-the-day status times, the Instagram "last synced").
 *
 *   · an INSTANT (timestamptz)                 → Manila: `manilaTime` / `manilaStamp` / `manilaDayKey` / `MANILA_TZ`.
 *   · a bare DAY parsed as `${day}T00:00:00`   → local parse + local format: the same day on any machine; left alone.
 *   · a bare DAY parsed as `new Date(day)`     → UTC midnight; Manila (+8) keeps the day, the phone abroad does not.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { MANILA_TZ } from '@/lib/manila-clock';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const VD = 'app/vendor-dashboard';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(WEB, dir))) {
    const p = `${dir}/${name}`;
    if (statSync(join(WEB, p)).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Every `.toLocale*String(` / `new Intl.DateTimeFormat(` call, whole, with the 40 characters before it. */
function formatterCalls(src: string): Array<{ call: string; before: string }> {
  const out: Array<{ call: string; before: string }> = [];
  const re = /\.toLocale(?:Date|Time)?String\(|new Intl\.DateTimeFormat\(/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let i = m.index + m[0].length;
    for (let depth = 1; i < src.length && depth > 0; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
    }
    out.push({ call: src.slice(m.index, i), before: src.slice(Math.max(0, m.index - 40), m.index) });
  }
  return out;
}

const FILES = walk(VD);

test('no supplier screen says a clock TIME without naming a zone', () => {
  assert.ok(FILES.length > 300, `expected to scan the supplier screens, found ${FILES.length}`);
  const offenders: string[] = [];
  let seen = 0;
  for (const f of FILES) {
    for (const { call } of formatterCalls(code(f))) {
      if (!/hour|minute|timeStyle/.test(call) && !/^\.toLocaleTimeString/.test(call)) continue;
      seen += 1;
      if (!/timeZone/.test(call)) offenders.push(`${f} → ${call.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.ok(seen >= 4, `the scan matched only ${seen} time formatters — it is measuring nothing`);
  assert.deepEqual(offenders, [], `a supplier time is said on the browser's (or the server's) clock again:\n  ${offenders.join('\n  ')}`);
});

/**
 * A DAY said from an instant. Two payment screens are left as they are, for the payment owner (the round's brief: do
 * not touch payment code) — named here so a new one cannot hide among them.
 */
const LEFT_FOR_PAYMENTS = new Set([`${VD}/clients/[eventId]/_pages/payment.tsx`, `${VD}/messages/[threadId]/_components/vendor-payment-live.tsx`]);

test('no supplier screen says a DAY from an instant without naming a zone (a bare day built at T00:00:00 is fine)', () => {
  const offenders: string[] = [];
  let seen = 0;
  for (const f of FILES) {
    if (LEFT_FOR_PAYMENTS.has(f)) continue;
    for (const { call, before } of formatterCalls(code(f))) {
      if (!/month|dateStyle|weekday/.test(call) || /hour|minute|timeStyle/.test(call)) continue;
      seen += 1;
      if (/timeZone/.test(call) || /T00:00:00Z?`\)$/.test(before)) continue;
      offenders.push(`${f} → ${before.trim().slice(-30)}${call.replace(/\s+/g, ' ').slice(0, 90)}`);
    }
  }
  assert.ok(seen > 15, `the scan matched only ${seen} date formatters — it is measuring nothing`);
  assert.deepEqual(offenders, [], `a supplier day is cut on the server's UTC clock (or the phone's) again:\n  ${offenders.join('\n  ')}`);
});

test('the instants this round met go through the one Manila clock', () => {
  const uses: Array<[string, RegExp]> = [
    [`${VD}/on-the-day/_components/vendor-status-updates.tsx`, /return manilaTime\(d\);/],
    [`${VD}/_components/instagram-connect-card.tsx`, /manilaStamp\(connection\.lastSyncedAt\)/],
    [`${VD}/clients/[eventId]/production-sheet/production-sheet-body.tsx`, /timeStyle: 'short', timeZone: MANILA_TZ/],
    [`${VD}/contracts/[contractId]/contract-body.tsx`, /timeStyle: 'short', timeZone: MANILA_TZ/],
    [`${VD}/clients/[eventId]/_components/booth-event-section.tsx`, /month: 'short', timeZone: MANILA_TZ/],
    [`${VD}/clients/[eventId]/mood-board/page.tsx`, /dateStyle: 'medium',\s*timeZone: MANILA_TZ/],
  ];
  for (const [f, re] of uses) assert.match(code(f), re, f);
  assert.equal((code(`${VD}/website/_components/review-replies.tsx`).match(/day: 'numeric', timeZone: MANILA_TZ/g) ?? []).length, 3);
  // The sum the fix rests on: a review left at 7 AM Manila on the 20th is the 19th in UTC, and the 20th in Manila.
  const at = new Date('2026-12-19T23:00:00Z');
  const day = (timeZone: string) => at.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone });
  assert.match(day('UTC'), /19/);
  assert.match(day(MANILA_TZ), /20/);
});

test('"today" in a supplier form is Manila’s day — not the phone’s', () => {
  for (const f of [`${VD}/bookings/_components/vendor-prep-add.tsx`, `${VD}/invite/_components/locked-qr-generator.tsx`]) {
    const src = code(f);
    assert.match(src, /return manilaDayKey\(\);/, f);
    assert.doesNotMatch(src, /getMonth\(\) \+ 1|toLocaleDateString\('en-CA'\)/, `${f}: "today" is cut from the device's clock again`);
  }
});
