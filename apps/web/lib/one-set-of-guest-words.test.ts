/**
 * one-set-of-guest-words.test.ts — Guests says ONE set of words, and every count of them comes from ONE reader
 * (seat plan part 2a, items 6–7, controller 10 Dec 2026).
 *
 *   · the words are coming · can’t come · to invite · no reply — never "going", "not replied" or "invited";
 *   · the headline's counts, the bar, the Show filter's options and the "All parts ▾" picker read `rosterStats` (the
 *     same rows each Show door leaves, `replyFilterMatches`) and say the words of `GUEST_STATUS_WORDS`;
 *   · the bar's parts and the words are drawn from ONE list, so a status has one colour and one place in the order;
 *     "can't come" is a quiet neutral, never red; a count of none is left out.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUEST_STATUS_WORDS, guestStatusOption } from './guests';
import { GUESTS_SHOW } from './guests-filter';
import { replyFilterMatches, rosterStats } from './guest-roster-view';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));
const G = 'app/dashboard/[eventId]/guests/_components/';
const SCREEN = read(`${G}guests-screen.tsx`);
const PANEL = read(`${G}guests-filter-panel.tsx`);
const CSS = readFileSync(join(WEB, `${G}guests-screen.module.css`), 'utf8');

test('1 · the words: coming · can’t come · to invite · no reply — never going, not replied, invited', () => {
  assert.deepEqual(
    { attending: GUEST_STATUS_WORDS.attending, declined: GUEST_STATUS_WORDS.declined, toinvite: GUEST_STATUS_WORDS.toinvite, none: GUEST_STATUS_WORDS.none },
    { attending: 'coming', declined: 'can’t come', toinvite: 'to invite', none: 'no reply' },
  );
  for (const w of Object.values(GUEST_STATUS_WORDS)) assert.doesNotMatch(w, /\bgoing\b|not replied|^invited$/i, `"${w}" is not the list's word`);
  // The Show filter's options are the same words, with a capital.
  for (const s of GUESTS_SHOW) {
    if (s.key === 'all' || s.key === 'noseat') continue;
    assert.equal(s.label, guestStatusOption(s.key), `Show › ${s.key} says "${s.label}"`);
  }
  // Guests never reaches for the filters' older words for a reply.
  assert.doesNotMatch(SCREEN, /RSVP_ROW_WORDS\.(attending|declined|pending)\b/, 'the Guests screen says a reply in the older words');
});

test('2 · ONE reader: the headline, the Show options and the part picker count with rosterStats', () => {
  // The headline's statuses — the counts are the summary's own `rosterStats`, the words GUEST_STATUS_WORDS.
  assert.match(SCREEN, /const stats = rosterStats\(roster\);/);
  const head = SCREEN.slice(SCREEN.indexOf('const headline = ('), SCREEN.indexOf('const partChoices'));
  for (const [f, v] of [['attending', 'shownStats.yes'], ['toinvite', 'shownToInvite'], ['none', 'shownStats.none'], ['declined', 'shownStats.no']] as const) {
    assert.match(head, new RegExp(`\\{ f: '${f}', value: ${v.replace('.', '\\.')}, id: '`), `the headline's ${f} is not rosterStats'`);
  }
  assert.match(head, /\.filter\(\(h\) => h\.value > 0\)/, 'a count of none is drawn');
  assert.match(head, /word: GUEST_STATUS_WORDS\[h\.f\]/, 'the headline says other words');
  // The Show options say the SAME numbers.
  const show = SCREEN.slice(SCREEN.indexOf('const showCounts'), SCREEN.indexOf('const partChoices'));
  for (const [k, v] of [['all', 'shownStats.total'], ['attending', 'shownStats.yes'], ['declined', 'shownStats.no'], ['none', 'shownStats.none'], ['toinvite', 'shownToInvite']] as const) {
    assert.match(show, new RegExp(`${k}: ${v.replace('.', '\\.')},`), `Show › ${k} counts its own way`);
  }
  assert.match(show, /noseat: partRoster\.filter\(\(g\) => replyFilterMatches\(g, 'noseat', seatLook\)\)\.length/);
  assert.match(SCREEN, /showCounts=\{showCounts\}/, 'the sheet is not handed the counts');
  assert.match(PANEL, /of\('Show'\)\.map\(withCount\)/, 'the Show options do not say their counts');
  // Each part says how many it holds, counted by the same reader.
  assert.match(SCREEN, /label: `All parts · \$\{formatCount\(stats\.total\)\}`/);
  assert.match(SCREEN, /rosterStats\(roster\.filter\(\(g\) => invitedKeyMatches\(g, o\.key, invitedModel\)\)\)\.total/);
});

test('3 · a count is exactly the rows its door shows (behaviour)', () => {
  const g = (id: string, rsvp: string, extra: Record<string, unknown> = {}) =>
    ({ guest_id: id, role: 'guest', rsvp_status: rsvp, entry_source: 'host', passed_away: false, invitation_sent_at: '2026-12-01T00:00:00Z', ...extra }) as never;
  const roster = [g('a', 'attending'), g('b', 'attending'), g('c', 'declined'), g('d', 'pending'), g('e', 'pending', { invitation_sent_at: null })];
  const s = rosterStats(roster);
  const rows = (f: 'attending' | 'declined' | 'none' | 'toinvite') => roster.filter((x) => replyFilterMatches(x, f)).length;
  assert.equal(s.yes, rows('attending'));
  assert.equal(s.no, rows('declined'));
  assert.equal(s.none, rows('none'));
  assert.equal(s.toInvite, rows('toinvite'));
  assert.ok(s.yes > 0 && s.no > 0 && s.none > 0 && s.toInvite > 0, 'anti-vacuity: a status counted nobody');
});

test('4 · one list draws the bar and the words; one colour per status; can’t come is neutral', () => {
  const bar = SCREEN.slice(SCREEN.indexOf('data-replied-bar=""'), SCREEN.indexOf('data-roster-replies=""'));
  assert.match(bar, /\{headline\.map\(\(h\) => \(\s*<i key=\{h\.f\} data-arc=\{h\.f\}/, 'the bar is not drawn from the headline list');
  const words = SCREEN.slice(SCREEN.indexOf('data-roster-replies=""'));
  assert.match(words, /\{headline\.map\(\(h, i\) => \(/, 'the words are not drawn from the headline list');
  assert.match(SCREEN, /data-tone=\{f\}/, 'a word does not carry its status');
  for (const f of ['attending', 'toinvite', 'none', 'maybe', 'declined']) {
    assert.match(CSS, new RegExp(`\\.sumBar > i\\[data-arc='${f}'\\] \\{ background: var\\(--gs-c-${f}\\); \\}`), `the bar's ${f} wears another colour`);
    assert.match(CSS, new RegExp(`\\.sumDoor\\[data-tone='${f}'\\] b \\{ color: var\\(--gs-c-${f}\\); \\}`), `the word ${f} wears another colour`);
  }
  assert.match(CSS, /--gs-c-declined: var\(--gs-mute\);/, 'can’t come is not a quiet neutral');
  assert.doesNotMatch(CSS.slice(CSS.indexOf('.sumBar {'), CSS.indexOf('.sumWords {')), /color-danger/, 'red is back in the headline');
});
