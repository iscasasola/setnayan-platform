/**
 * one-set-of-guest-words.test.ts — Guests says ONE set of words, and every count of them comes from ONE reader
 * (seat plan part 2a, items 6–7, controller 10 Dec 2026).
 *
 *   · the words are coming · can’t come · to invite · no reply — never "going", "not replied" or "invited";
 *   · the headline's counts, the bar, the Show filter's options and the "All parts ▾" picker read `rosterStats` (the
 *     same rows each Show door leaves, `replyFilterMatches`) and say the words of `GUEST_STATUS_WORDS`;
 *   · the bar's parts and the words are drawn from ONE list, so a status has one colour and one place in the order;
 *     "can't come" is a quiet neutral, never red; a count of none is left out;
 *   · every status colour is readable on the page in both themes, and the three golds stay apart (12 Dec 2026).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUEST_STATUS_WORDS, guestStatusOption, guestStatusWords, type GuestRow } from './guests';
import { GUESTS_SHOW, NO_GUESTS_FILTER, guestsFilterOptions } from './guests-filter';
import { replyFilterMatches, rosterSections, rosterStats } from './guest-roster-view';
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

test('1b · after the day the one word that changes changes everywhere: headline, Show, heading, pill', () => {
  assert.deepEqual(guestStatusWords(), GUEST_STATUS_WORDS);
  assert.deepEqual(guestStatusWords(true), { ...GUEST_STATUS_WORDS, toinvite: 'not invited' });
  for (const finished of [false, true]) {
    for (const view of ['list', 'map'] as const) {
      for (const o of guestsFilterOptions(view, NO_GUESTS_FILTER, { hasSides: true, seats: true, finished })) {
        const key = o.key.replace(/^show:/, '');
        if (o.group !== 'Show' || key === 'all' || key === 'noseat') continue;
        assert.equal(o.label, guestStatusOption(key as keyof typeof GUEST_STATUS_WORDS, finished), `${view} · ${key}`);
      }
    }
    const never = { guest_id: 'g1', event_id: 'e1', first_name: 'Ana', last_name: 'Cruz', role: 'guest', rsvp_status: 'pending', invitation_sent_at: null } as unknown as GuestRow;
    const heads = rosterSections([never], 'rsvp', { hasSides: false, finished, groupsOf: () => [], tableOf: () => null }).map((x) => x.label);
    assert.deepEqual(heads, [guestStatusOption('toinvite', finished)]);
  }
  // No screen spells it: the row's pill, the headline and the two filters pass the event's own state on.
  const ROW = read(`${G}guest-row-line.tsx`);
  assert.match(ROW, /finished \? \{ \.\.\.PILL\.toinvite, word: guestStatusOption\('toinvite', true\) \}/);
  for (const src of [ROW, SCREEN]) assert.doesNotMatch(src, /['"`]not invited['"`]/i);
});

test('2 · ONE reader: the headline, the Show options and the part picker count with rosterStats', () => {
  // The headline's statuses — the counts are the summary's own `rosterStats`, the words GUEST_STATUS_WORDS.
  assert.match(SCREEN, /const stats = rosterStats\(roster\);/);
  const head = SCREEN.slice(SCREEN.indexOf('const headline = ('), SCREEN.indexOf('const partChoices'));
  for (const [f, v] of [['attending', 'shownStats.yes'], ['toinvite', 'shownToInvite'], ['none', 'shownStats.none'], ['declined', 'shownStats.no']] as const) {
    assert.match(head, new RegExp(`\\{ f: '${f}', value: ${v.replace('.', '\\.')}, id: '`), `the headline's ${f} is not rosterStats'`);
  }
  assert.match(head, /\.filter\(\(h\) => h\.value > 0\)/, 'a count of none is drawn');
  assert.match(head, /word: guestStatusWords\(finished\)\[h\.f\]/, 'the headline says other words');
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
  assert.match(CSS, /--gs-c-declined: color-mix\(in srgb, var\(--gs-mute\) 80%, var\(--gs-ink\)\);/, 'can’t come is not a quiet neutral');
  assert.doesNotMatch(CSS.slice(CSS.indexOf('.sumBar {'), CSS.indexOf('.sumWords {')), /color-danger/, 'red is back in the headline');
});

/* ── The colours, worked out from the real tokens (globals.css) and the real `.sum` variables ── */
type Rgba = [number, number, number, number];
const GLOBALS = read('app/globals.css');
const CSS_CODE = stripComments(CSS);
/** The custom properties set by every block whose selector list names `selector` itself (the last one wins, as in CSS). */
const varsOf = (css: string, selector: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.split(';').pop()!.split(',').some((one) => one.trim() === selector))
    .flatMap((m) => [...m[2]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)])
    .reduce<Record<string, string>>((all, m) => ({ ...all, [m[1]!]: m[2]!.trim() }), {});
const THEMES = { light: varsOf(GLOBALS, ':root'), dark: { ...varsOf(GLOBALS, ':root'), ...varsOf(GLOBALS, 'html.dark') } };
// Anti-vacuity: dark really is dark's own set, not the light one again.
assert.notEqual(THEMES.dark['--color-page'], THEMES.light['--color-page'], 'the dark tokens were not read');
/** Just the forms these variables use: var(), rgb(<channels> / a), #hex and a two-colour srgb color-mix. */
const colour = (expr: string, vars: Record<string, string>): Rgba => {
  let e = expr;
  for (let i = 0; /var\(/.test(e); i += 1) {
    assert.ok(i < 40, `cannot resolve ${expr}`);
    e = e.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/, (_, name: string, fallback?: string) => {
      const v = vars[name] ?? fallback;
      assert.ok(v, `${name} is not set`);
      return v;
    });
  }
  const read1 = (c: string): Rgba => {
    const hex = /^#([0-9a-f]{6})$/i.exec(c);
    if (hex) return [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16)).concat(1) as Rgba;
    const rgb = /^rgb\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    assert.ok(rgb, `cannot read the colour ${c}`);
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4] ?? 1)];
  };
  // The innermost mix first, until only one colour is left.
  const one = '(rgb\\([^()]*\\)|#[0-9a-fA-F]{6})';
  const MIX = new RegExp(`color-mix\\(in srgb, ${one} (\\d+)%, ${one}\\)`);
  while (MIX.test(e)) {
    e = e.replace(MIX, (_, x: string, pct: string, y: string) => {
      const [a, b, t] = [read1(x), read1(y), Number(pct) / 100];
      const alpha = a[3] * t + b[3] * (1 - t);
      const [r, g, bl] = [0, 1, 2].map((i) => ((a[i]! * a[3] * t + b[i]! * b[3] * (1 - t)) / alpha).toFixed(4));
      return `rgb(${r} ${g} ${bl} / ${alpha.toFixed(4)})`;
    });
  }
  return read1(e);
};
const over = (c: Rgba, page: Rgba, opacity = 1): Rgba => [0, 1, 2].map((i) => c[i]! * c[3] * opacity + page[i]! * (1 - c[3] * opacity)).concat(1) as Rgba;
const linear = (c: Rgba) => c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
const contrast = (a: Rgba, b: Rgba) => {
  const [x, y] = [a, b].map((c) => linear(c)).map(([r, g, bl]) => 0.2126 * r + 0.7152 * g + 0.0722 * bl).sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** How far apart two colours look (OKLab distance × 100). */
const apart = (a: Rgba, b: Rgba) => {
  const lab = (c: Rgba) => {
    const [r, g, bl] = linear(c);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * bl);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  return 100 * Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]!));
};

test('5 · every status colour is readable in light and dark, the golds stay apart, and the greyed line can be read', () => {
  const grey = /\.sumPax \{[^}]*\bcolor: ([^;]+);/.exec(CSS_CODE)?.[1];
  const greyed = Number(/\.sumPax\[aria-disabled='true'\] \{\s*opacity: ([\d.]+);/.exec(CSS_CODE)?.[1]);
  assert.ok(grey && greyed > 0 && greyed < 1, 'the per-guest line is not greyed');
  const own = Object.fromEntries([...CSS_CODE.matchAll(/(--gs-(?:ink|mute|gild|ok|warn|c-[a-z]+)):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]));
  for (const [theme, floor] of [['light', 4.6], ['dark', 4.5]] as const) {
    const vars = { ...THEMES[theme], ...own };
    const page = colour('rgb(var(--color-page))', vars);
    const on = (f: string) => over(colour(`var(--gs-c-${f})`, vars), page);
    for (const f of ['attending', 'toinvite', 'none', 'maybe', 'declined']) {
      const r = contrast(on(f), page);
      assert.ok(r >= floor, `${theme}: "${f}" is ${r.toFixed(2)}:1 on the page, under ${floor}`);
    }
    for (const [a, b] of [['toinvite', 'none'], ['none', 'maybe'], ['toinvite', 'maybe']] as const) {
      assert.ok(apart(on(a), on(b)) >= 3, `${theme}: "${a}" and "${b}" look the same (${apart(on(a), on(b)).toFixed(1)})`);
    }
    const line = colour(grey, vars);
    assert.ok(contrast(over(line, page), page) >= floor, `${theme}: the per-guest line is under ${floor}`);
    assert.ok(contrast(over(line, page, greyed), page) >= 3, `${theme}: the greyed per-guest line is under 3:1`);
  }
});
