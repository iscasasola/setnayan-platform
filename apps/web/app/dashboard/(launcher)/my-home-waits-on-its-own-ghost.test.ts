/**
 * 👻 MY HOME WAITS ON ITS OWN GHOST, AND ITS "N COMING" IS THE NAMED HEADCOUNT (Phase 8 · Host 3, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html`).
 *
 *   1. "My Home · Loading": "a Ghost. Today the page draws nothing while it loads." Note: "the name line, “Yours”, a
 *      grey photo block and two grey rows." `(hub)/dashboard/loading.tsx` draws `UnihomeGhost`, which is built from
 *      `Unihome`'s own CSS module (so the page lands on top of it) and from the skeleton system only.
 *   2. Board note: "“coming” on My Home and on Today reads rosterStats().yes. The wiring rules name countsTowardEvent
 *      and headcountForBasis as the one headcount reader. The build confirms these are the same count, or moves the two
 *      screens onto the named reader." This CONFIRMS it: over every kind of row that changes a count (requests, the
 *      passed-away, a represented role holder, +1 seat rows, maybe, declined, pending), `rosterStats().yes` is exactly
 *      `headcountForBasis(computeGuestStats(rows), 'attending')`. The screens stay on the Guests list's own counter, so
 *      Home, Today and the Guests summary can never disagree with each other, and this test holds that counter to the
 *      named reader.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { computeGuestStats, headcountForBasis, REQUEST_ENTRY_SOURCE, type GuestRow } from '@/lib/guests';
import { rosterStats } from '@/lib/guest-roster-view';

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const LOADING = 'app/(hub)/dashboard/loading.tsx';
const GHOST = 'app/dashboard/(launcher)/_components/unihome-ghost.tsx';

test('1 · Home’s loading file draws Unihome’s own Ghost, and nothing else', () => {
  const loading = read(LOADING);
  assert.match(loading, /import \{ UnihomeGhost \} from '@\/app\/dashboard\/\(launcher\)\/_components\/unihome-ghost';/);
  assert.match(loading, /return <UnihomeGhost \/>;/, 'Home’s loading renders nothing (or something else) again');
  assert.doesNotMatch(loading, /return null;/);
  // A loading file forces streaming; it is safe only while the page never calls notFound().
  assert.doesNotMatch(read('app/(hub)/dashboard/page.tsx'), /notFound\(/, 'Home now calls notFound(): its loading file would soft-404');
});

test('2 · the Ghost is the page’s own frame: name line grey, “Yours” known, photo, two rows', () => {
  const g = read(GHOST);
  assert.match(g, /import u from '\.\/unihome\.module\.css';/, 'the Ghost must wear Unihome’s own module');
  assert.match(g, /from '@\/components\/skeletons';/);
  for (const cls of ['u.page', 'u.col', 'u.yhead', 'u.r1', 'u.yt', 'u.heroWrap', 'u.ghostPhoto', 'u.ylist', 'u.yr', 'u.th', 'u.tx', 'u.create']) {
    assert.ok(g.includes(cls), `the Ghost lost ${cls}`);
  }
  assert.match(g, /<Ghost known="Yours"/, '“Yours” is fixed words: it shows at once');
  assert.match(g, /\[0, 1\]\.map/, 'two grey rows');
  assert.match(g, /<Screen label=/, 'one aria-busy screen announces the wait');
  // Nothing to press, no pulse, no spinner, no hand-typed shape.
  assert.doesNotMatch(g, /<(a|button|Link|ActionButton)\b|onClick|href=/);
  assert.doesNotMatch(g, /animate-pulse|animate-spin|Loader2/);
  assert.doesNotMatch(g, /\[[0-9.]+px\]|rounded-\[/);
  const css = readFileSync(join(WEB, 'app/dashboard/(launcher)/_components/unihome.module.css'), 'utf8');
  assert.match(css, /\.ghostPhoto \{\s*height: 210px;\s*border-radius: var\(--m-r-md\);/, 'the grey photo is the photo’s own size');
  assert.match(css, /\.hero \{[^}]*height: 210px;[^}]*border-radius: var\(--m-r-md\);/, 'the photo changed size: move the Ghost with it');
});

test('3 · “N coming” (rosterStats().yes) IS the named headcount on the attending basis', () => {
  let n = 0;
  const row = (over: Partial<GuestRow> & { rsvp_status: GuestRow['rsvp_status'] }) =>
    ({ guest_id: `g${++n}`, role: 'guest', entry_source: 'host_seeded', plus_one_count: 0, plus_one_allowed: false, ...over }) as unknown as GuestRow;
  const rows: GuestRow[] = [
    row({ rsvp_status: 'attending' }),
    row({ rsvp_status: 'attending', role: 'bride' } as never),
    row({ rsvp_status: 'attending', plus_one_allowed: true, plus_one_count: 2 } as never),
    row({ rsvp_status: 'attending', plus_one_of_guest_id: 'g3' } as never),
    row({ rsvp_status: 'pending' }),
    row({ rsvp_status: 'declined' }),
    row({ rsvp_status: 'maybe' }),
    row({ rsvp_status: 'attending', entry_source: REQUEST_ENTRY_SOURCE }),
    row({ rsvp_status: 'attending', passed_away: true } as never),
    row({ rsvp_status: 'attending', represented_by_guest_id: 'g1' } as never),
  ];
  const named = headcountForBasis(computeGuestStats(rows), 'attending');
  assert.equal(named, 4, 'the fixture: four attending rows count (a request, the passed-away and a represented holder do not)');
  assert.equal(rosterStats(rows).yes, named, '“coming” drifted from the named headcount reader');
  // Every prefix too, so no single kind of row can make them part.
  for (let i = 0; i <= rows.length; i++) {
    const part = rows.slice(0, i);
    assert.equal(rosterStats(part).yes, headcountForBasis(computeGuestStats(part), 'attending'), `apart after ${i} rows`);
  }
});

test('4 · Home and Today read “coming” from that counter over a MEASURED list (never 0 for unread)', () => {
  const home = read('app/(hub)/dashboard/page.tsx');
  assert.match(home, /\(r\.measured \? rosterStats\(r\.rows\)\.yes : \('unread' as const\)\)/);
  const today = read('lib/event-today-read.server.ts');
  assert.match(today, /const homeRoster = rosterStats\(guests\);/);
});
