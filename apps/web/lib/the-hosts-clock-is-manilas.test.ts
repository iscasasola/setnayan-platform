/**
 * 🔒 THE COUPLE-SIDE WALK, ROUND 2 (20 Dec 2026) — THE HOSTS' CLOCK IS MANILA'S, ON THE PHONE TOO.
 *
 * Owner, 19 Dec 2026, the day after the first real wedding: "start the post-wedding walkthrough first" — and on the
 * 20th: "yes keep going… you do not ask decisions from me." Under that word, Ship decided (not an owner quote): hosts
 * see Manila time everywhere — Setnayan is a Philippine event platform.
 *
 * Round 1 fixed the stamps a SERVER page drew in UTC. This round is the CLIENT components under `app/dashboard`: a
 * formatter with no `timeZone` says the browser's zone, so a host abroad read a check-in, a broadcast, a kept seating
 * draft and "last saved" on a different clock from the host beside the venue — and the first paint (drawn on the
 * server) disagreed with the second. They all go through `lib/manila-clock.ts` now.
 *
 * Three things this guard holds apart, because mixing them is the bug in the other direction:
 *   · an INSTANT (timestamptz)            → Manila, by `manilaTime` / `manilaDay` / `manilaStamp` / `MANILA_TZ`.
 *   · a bare CALENDAR DAY built from parts → no zone at all; it is the same day everywhere.
 *   · a schedule block's `start_at`        → the venue's WALL CLOCK inside a UTC column (lib/schedule.ts): read in
 *                                            UTC. Naming Manila there moves every evening chapter to the next day.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { MANILA_TZ, manilaDay, manilaDayKey, manilaStamp, manilaTime } from '@/lib/manila-clock';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const EVENT = 'app/dashboard/[eventId]';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(WEB, dir))) {
    const p = `${dir}/${name}`;
    if (statSync(join(WEB, p)).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** Every `.toLocale*String(` / `new Intl.DateTimeFormat(` call in a source, whole (to its closing paren). */
function formatterCalls(src: string): string[] {
  const out: string[] = [];
  const re = /\.toLocale(?:Date|Time)?String\(|new Intl\.DateTimeFormat\(/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let i = m.index + m[0].length;
    for (let depth = 1; i < src.length && depth > 0; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') depth--;
    }
    out.push(src.slice(m.index, i));
  }
  return out;
}

test('the clock itself: 11 PM UTC on the 19th is 7 AM on the 20th, and a non-date says nothing', () => {
  const at = '2026-12-19T23:00:00Z';
  assert.equal(MANILA_TZ, 'Asia/Manila');
  assert.match(manilaTime(at), /^7:00\sAM$/i);
  assert.match(manilaDay(at), /^Dec 20, 2026$/);
  assert.match(manilaStamp(at), /^Dec 20, 7:00\sAM$/i);
  assert.equal(manilaDayKey(at), '2026-12-20');
  assert.equal(manilaDayKey(new Date('2026-12-19T15:59:59Z')), '2026-12-19');
  for (const bad of [null, undefined, '', 'not a date']) {
    assert.equal(manilaTime(bad), '');
    assert.equal(manilaDay(bad), '');
    assert.equal(manilaStamp(bad), '');
  }
});

test('no host screen formats a clock TIME without naming a zone — the browser’s zone is not the hosts’', () => {
  const files = walk('app/dashboard');
  assert.ok(files.length > 300, `expected to scan the hosts' screens, found ${files.length}`);
  const offenders: string[] = [];
  let seen = 0;
  for (const f of files) {
    for (const call of formatterCalls(code(f))) {
      if (!/hour|minute|timeStyle/.test(call) && !/^\.toLocaleTimeString/.test(call)) continue;
      seen += 1;
      if (!/timeZone/.test(call)) offenders.push(`${f} → ${call.replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.ok(seen > 10, `the scan matched only ${seen} time formatters — it is measuring nothing`);
  assert.deepEqual(offenders, [], `a time is said on the browser's (or the server's) clock again:\n  ${offenders.join('\n  ')}`);
});

test('the instants this round met go through the one Manila clock', () => {
  const uses: Array<[string, RegExp]> = [
    [`${EVENT}/_components/day-of-mode/coordinator-broadcast-card.tsx`, /return manilaTime\(iso\);/],
    [`${EVENT}/guests/checkin/_components/checkin-desk.tsx`, /return manilaTime\(iso\);/],
    [`${EVENT}/guests/souvenirs/_components/souvenir-desk.tsx`, /return manilaTime\(iso\);/],
    [`${EVENT}/vendors/[vendorId]/workspace/_components/handover-inbox.tsx`, /return manilaDay\(iso\);/],
    [`${EVENT}/seating/_components/seating-editor.tsx`, /setSavedAt\(manilaTime\(new Date\(\)\)\);/],
    [`${EVENT}/seating/_components/seating-editor.tsx`, /manilaDayKey\(kept\) === manilaDayKey\(\) \? manilaTime\(kept\) : manilaStamp\(kept\)/],
    [`${EVENT}/website/editor/_components/post-event-scene-panel.tsx`, /written \$\{manilaStamp\(writtenAt\)\}/],
    [`${EVENT}/website/editor/_components/editor-shell.tsx`, /manilaStamp\(navigator\.postEvent\.generatedAt\)/],
    [`${EVENT}/studio/mood-board/_components/mood-board-editor.tsx`, /Last saved \{manilaStamp\(event\.mood_board_updated_at\)\}/],
    [`${EVENT}/seating/lab/_components/accents-sheet.tsx`, /year: 'numeric', timeZone: MANILA_TZ \}/],
  ];
  for (const [f, re] of uses) assert.match(code(f), re, f);
  // A DATE read with `new Date(iso)` is UTC midnight — the day before, west of UTC. Naming Manila keeps the day.
  const authoring = code(`${EVENT}/website/editor/_components/authoring-panels.tsx`);
  assert.equal((authoring.match(/dateStyle: 'long', timeZone: MANILA_TZ/g) ?? []).length, 2);
  for (const f of [`${EVENT}/seating/caterer/route.ts`, `${EVENT}/seating/print/route.ts`]) {
    // The two seating files say the event's date with the guest list's own function, which reads the calendar day in UTC.
    assert.deepEqual(formatterCalls(code(f)).filter((c) => /month: 'long'/.test(c)), [], `${f} words the date by itself`);
    assert.equal((code(f).match(/registryDate\(event\.event_date as string \| null, event\.event_date_precision as string \| null\)/g) ?? []).length >= 2, true, f);
  }
});

test('"today" in a host’s form is Manila’s day — not the phone’s', () => {
  for (const f of [
    `${EVENT}/budget/_components/budget-sheets.tsx`,
    `${EVENT}/vendors/_components/fact-sheets.tsx`,
    `${EVENT}/schedule/_components/chapter-sheets.tsx`,
    `${EVENT}/schedule/_components/prep-item-controls.tsx`,
    `${EVENT}/_components/record-card-folds.tsx`,
    `${EVENT}/_components/home-parts.tsx`,
  ]) {
    const src = code(f);
    assert.match(src, /manilaDayKey\(\)/, f);
    assert.doesNotMatch(src, /String\(\w+\.getMonth\(\) \+ 1\)\.padStart/, `${f}: "today" is cut from the device's clock again`);
  }
});

test('Home: a real instant is Manila’s; a schedule block’s wall clock is read in UTC, never Manila', () => {
  const home = code(`${EVENT}/_components/event-dashboard.tsx`);
  assert.match(home, /const shortDate = new Intl\.DateTimeFormat\('en-GB', \{\s*day: 'numeric',\s*month: 'short',\s*timeZone: MANILA_TZ,\s*\}\);/);
  assert.match(home, /const shortWallDate = new Intl\.DateTimeFormat\('en-GB', \{\s*day: 'numeric',\s*month: 'short',\s*timeZone: 'UTC',\s*\}\);/);
  assert.equal((home.match(/shortWallDate\.format\(new Date\(block\.start_at\)\)/g) ?? []).length, 2);
  assert.doesNotMatch(home, /shortDate\.format\(new Date\(block\.start_at\)\)/, 'a schedule block is pushed eight hours on — its evening reads as tomorrow');
  // The sum: a 9 PM chapter stored as 21:00Z stays on its day in UTC, and would not in Manila.
  const block = new Date('2026-12-18T21:00:00Z');
  const fmt = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone }).format(block);
  assert.equal(fmt('UTC'), '18 Dec');
  assert.equal(fmt(MANILA_TZ), '19 Dec');
});

test('a calendar day built from its parts carries no zone — Manila there is yesterday in Sydney', () => {
  const faces = code(`${EVENT}/_components/home-control-faces.ts`);
  assert.match(faces, /new Date\(y, m - 1, d\)/);
  for (const call of formatterCalls(faces)) assert.doesNotMatch(call, /timeZone/, `home-control-faces: a parts-built day was given a zone → ${call}`);
});

test('the dead Wedding Essentials list stays deleted — it linked to a Settings page that does not exist', () => {
  assert.equal(existsSync(join(WEB, 'lib/wedding-essentials.ts')), false);
  assert.equal(existsSync(join(WEB, `${EVENT}/settings/page.tsx`)), false, 'a Settings page now exists — this line is stale, the dead list is still dead');
  for (const f of [...walk('app'), ...walk('lib'), ...walk('components')]) {
    assert.doesNotMatch(code(f), /WEDDING_ESSENTIALS|wedding-essentials/, f);
  }
});
