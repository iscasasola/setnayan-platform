/**
 * GUARD — THE SUPPLIER BAR GOES NAVY TOGETHER (C4, owner 1 Dec 2026: "Finish each area").
 *
 * Walkthrough 5 (s15): with Dark picked, Clients painted the supplier navy while Today, Shop and Chats stayed light,
 * so the console flipped light / navy / light from tab to tab. DARK_MODE_STANDARD_2026-11-20 §3 step 5: a screen joins
 * `DARK_READY` only after a sweep of every white surface on it. This holds that sweep:
 *
 *   1 · Today, Shop, Portfolio and the Chats inbox are on the ready-list EXACTLY (`$`); the rooms below them (a picked
 *       client, a chat thread, the Toolkit, a card's editor) stay Light until walked — nobody meets a half-dark screen;
 *   2 · the files those four screens draw type no light-only colour (a hex, `bg-white`/`text-white`/`bg-black`, or a
 *       numbered palette class with no `dark:` pair), except the reasoned lines in `ALLOWED` — each the same in both
 *       looks on purpose (words on a photo or the cover, white words on a filled pill, the photo viewer's black stage);
 *   3 · Today's 🔒 badge plate reads the frame token, not white;
 *   4 · SABOTAGE — each check can fail.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { DARK_READY, isDarkReady } from '@/lib/appearance';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const TABS = ['/vendor-dashboard$', '/vendor-dashboard/shop$', '/vendor-dashboard/collections$', '/vendor-dashboard/messages$'] as const;

/** The four screens' own folders (page, loading, layout, components) and Today's pieces in the shared folder. */
const FOLDERS = [
  'app/vendor-dashboard',
  'app/vendor-dashboard/shop',
  'app/vendor-dashboard/shop/_components',
  'app/vendor-dashboard/collections',
  'app/vendor-dashboard/collections/_components',
  'app/vendor-dashboard/messages',
  'app/vendor-dashboard/messages/_components',
];
const TODAY_PIECES = /^(?:today[-\w]*|supplier-hero)\.tsx$/;

/** Lines that are the same in both looks on purpose — file → fragments of the line. */
const ALLOWED: Record<string, string[]> = {
  // the map pin's white ring, drawn on the map tile
  'app/vendor-dashboard/shop/_components/editable-row.tsx': ['border:3px solid #fff'],
  // words and chips on the cover photo
  'app/vendor-dashboard/shop/_components/shop-cover.tsx': ['border-white/30', 'bg-white/15', 'text-white/80', 'text-white/75'],
  // white words on the filled accent button
  'app/vendor-dashboard/shop/_components/voice-match-card.tsx': ['font-medium text-white transition-opacity'],
  // a video's black letterbox
  'app/vendor-dashboard/collections/_components/portfolio-groups.tsx': ['rounded-xl bg-black'],
  // an album's name on its photo
  'app/vendor-dashboard/collections/_components/portfolio-sections.tsx': ['text-white [text-shadow'],
  // the full-screen photo viewer's black stage
  'app/vendor-dashboard/collections/_components/portfolio-show.tsx': ['bg-black text-white', 'text-white/75', 'bg-white/10'],
  // the field inside that black viewer
  'app/vendor-dashboard/collections/_components/send-photo-to-chat.tsx': ['bg-white/10 px-3'],
  // the "in 7 days" plate and the position chip on the event's photo
  'app/vendor-dashboard/_components/today-next-events.tsx': ['rounded-full bg-white px-3', 'bg-black/45'],
  // white icons on the filled red / amber row icon
  'app/vendor-dashboard/_components/today-v2-client.tsx': ['!text-white'],
  // white tick and star on their filled chips, over a photo
  'app/vendor-dashboard/_components/today-wrap-up.tsx': ["color: '#fff'"],
  // the hero's words and pills over its cover
  'app/vendor-dashboard/_components/supplier-hero.tsx': ['bg-white/[0.92]', 'rounded-b-3xl', 'bg-black/45', 'text-white/90'],
};

const PALETTE = /\b(?:bg|text|border|ring|from|to|fill|stroke|divide|outline|via|placeholder)-(?:gray|stone|neutral|zinc|slate|red|green|amber|yellow|blue|emerald|orange|rose|sky|indigo|purple|pink|lime|teal|cyan|violet|fuchsia|black)-\d{2,3}\b/;

/** The light-only colours a source types — each a line that would stay light on the navy page. */
export function lightOnlyColours(source: string): string[] {
  return stripComments(source)
    .split('\n')
    .filter(
      (line) =>
        /#[0-9a-fA-F]{3,8}\b(?![-\w])/.test(line) ||
        /\b(?:bg-white|text-white|bg-black)\b/.test(line) ||
        (PALETTE.test(line) && !/\bdark:/.test(line)),
    )
    .map((line) => line.trim());
}

export function assertTabsAreNavyReady(ready: readonly string[]): void {
  for (const tab of TABS) assert.ok(ready.includes(tab), `${tab} left the dark ready-list (lib/appearance.ts DARK_READY)`);
  for (const path of ['', '/shop', '/collections', '/messages', '/clients', '/customers']) {
    assert.equal(isDarkReady(`/vendor-dashboard${path}`, ready), true, `/vendor-dashboard${path} is not dark-ready`);
  }
  for (const path of ['/shop/store', '/messages/t1', '/clients/7f3a9c1e', '/services/new', '/collections/x', '/subscription', '/calendar']) {
    assert.equal(isDarkReady(`/vendor-dashboard${path}`, ready), false, `/vendor-dashboard${path} went dark unwalked`);
  }
}

function sweptFiles(): string[] {
  const own = FOLDERS.flatMap((dir) =>
    readdirSync(join(WEB, dir), { withFileTypes: true })
      .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !/\.(test|lab|harness)\.tsx?$/.test(d.name))
      .map((d) => `${dir}/${d.name}`),
  );
  const today = readdirSync(join(WEB, 'app/vendor-dashboard/_components'))
    .filter((n) => TODAY_PIECES.test(n))
    .map((n) => `app/vendor-dashboard/_components/${n}`);
  return [...own, ...today];
}

export function unexplained(rel: string, source: string): string[] {
  const allowed = ALLOWED[rel] ?? [];
  return lightOnlyColours(source).filter((line) => !allowed.some((frag) => line.includes(frag)));
}

test('1 · Today, Shop, Portfolio and Chats — exactly those — are on the dark ready-list', () => {
  assertTabsAreNavyReady(DARK_READY);
});

test('2 · the files those screens draw type no light-only colour', () => {
  const files = sweptFiles();
  assert.ok(files.length >= 60, `anti-vacuity: only ${files.length} files were read`);
  for (const rel of files) {
    assert.deepEqual(unexplained(rel, readFileSync(join(WEB, rel), 'utf8')), [], `${rel} types a colour that stays light on the navy page`);
  }
  for (const rel of Object.keys(ALLOWED)) assert.ok(files.includes(rel), `ALLOWED names a file the sweep no longer reads: ${rel}`);
});

test("3 · Today draws no 🔒 badge plate (it moved to Shop › Badges) and the list rows stay on the frame token", () => {
  // Five tabs (owner 1 Dec 2026): the Next badge card and its 🔒 plate left Today for Shop › Badges; Today's list rows read the frame token.
  const src = stripComments(readFileSync(join(WEB, 'app/vendor-dashboard/_components/today-v2.tsx'), 'utf8'));
  assert.ok(!src.includes('🔒'), 'the 🔒 plate is back on Today');
  assert.doesNotMatch(src, /bg-white\b/, 'a typed white plate is back on Today');
  const client = readFileSync(join(WEB, 'app/vendor-dashboard/_components/today-v2-client.tsx'), 'utf8');
  assert.match(client, /bg-frame px-2\.5 shadow-sn-frame/, 'the open row went back to a typed colour');
});

test('4 · SABOTAGE — each check can fail', () => {
  assert.throws(() => assertTabsAreNavyReady(DARK_READY.filter((e) => e !== '/vendor-dashboard/shop$')), /left the dark ready-list/);
  assert.throws(() => assertTabsAreNavyReady([...DARK_READY, '/vendor-dashboard/messages']), /went dark unwalked/);
  assert.equal(unexplained('x.tsx', `<i className="rounded-full bg-white text-[11px]" />`).length, 1);
  assert.equal(unexplained('x.tsx', `<p style={{ color: '#41603b' }} />`).length, 1);
  assert.equal(unexplained('x.tsx', `<p className="text-blue-700" />`).length, 1);
  assert.equal(unexplained('app/vendor-dashboard/_components/supplier-hero.tsx', `<span className="bg-black/45 px-2.5">`).length, 0);
});
