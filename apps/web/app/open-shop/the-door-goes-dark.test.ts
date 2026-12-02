/**
 * GUARD — THE SUPPLIER SIGN-UP GOES DARK (owner 2 Dec 2026: "fix dark mode on the shop sign-up").
 *
 * `/open-shop` wore light whatever the phone said: it was not on `DARK_READY`, and its visitors are signed out, so the
 * signed-out rule (call 4) kept it light. It now follows the phone signed out, like the two sign-in cards
 * (`SIGNED_OUT_FOLLOWS_PHONE`), and is on the ready-list EXACTLY. Before listing it, both steps were walked at 390 px in
 * the supplier navy (`.dark` forced on the live page) and three light-only colours were found and fixed here:
 *
 *   1 · the white Google / Apple buttons wore `text-ink-on-light`, which falls back to `--color-ink` — near-white in the
 *       navy — so their words vanished. The navy now pins `--color-ink-on-light` to the light mode's navy ink;
 *   2 · "Open my shop" (and the taken-email sign-in, the claim door's, the map's "Yes", the plan sheet's) wore the legacy `.button-primary`, labelled `text-cream` — the
 *       page's navy in dark, so dark words on the blue. Both are the house pill now (`actionButtonClass('brand')`), the
 *       twin of Continue, which already read right (the navy file takes tokens only, so the fix is the button);
 *   3 · the service picker's lists drew `divide-y` in the default line colour — near-white in dark. `dark:divide-ink/10`.
 *
 * And the files the door draws type no light-only colour beyond the reasoned `ALLOWED` lines (same rule and scanner
 * as `app/vendor-dashboard/the-supplier-tabs-go-navy.test.ts`). `/open-shop/logo` was NOT walked and stays Light.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { DARK_READY, SIGNED_OUT_FOLLOWS_PHONE, isDarkReady } from '@/lib/appearance';
import { lightOnlyColours } from '../vendor-dashboard/the-supplier-tabs-go-navy.test';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

/** Lines that are the same in both looks on purpose — file → fragments of the line. */
const ALLOWED: Record<string, string[]> = {
  // the map pin's marker, drawn on the map tile
  'app/open-shop/_components/city-pin.tsx': ['background:#C24E25', 'border:3px solid #fff'],
  // a recorded QR is shown on white so it still scans
  'app/open-shop/_components/claim-door.tsx': ['rounded-lg bg-white object-contain'],
  // a category tile's name on its photo (not drawn in the door's plain list)
  'app/_components/service-picker.tsx': ["b.photoUrl ? 'text-white'"],
  // Google's and Apple's own button: white, with their marks in their own colours (each brand's sanctioned style)
  'app/_components/oauth-button-row.tsx': ["appleFill = '#000000'"],
  'app/_components/oauth-icons.tsx': ['bg-white px-4 py-2.5', 'fill="#', "fill = '#000000'"],
};

function doorFiles(): string[] {
  const own = readdirSync(join(WEB, 'app/open-shop/_components'))
    .filter((n) => /\.tsx?$/.test(n) && !/\.(test|lab|harness)\.tsx?$/.test(n))
    .map((n) => `app/open-shop/_components/${n}`);
  return [
    ...own,
    'app/open-shop/page.tsx',
    'app/open-shop/layout.tsx',
    'app/_components/service-picker.tsx',
    'app/_components/oauth-button-row.tsx',
    'app/_components/oauth-icons.tsx',
    'app/_components/password-field.tsx',
  ];
}

export function unexplained(rel: string, source: string): string[] {
  const allowed = ALLOWED[rel] ?? [];
  return lightOnlyColours(source).filter((line) => !allowed.some((frag) => line.includes(frag)));
}

export function assertDoorIsDarkReady(ready: readonly string[], followsPhone: readonly string[]): void {
  assert.ok(ready.includes('/open-shop$'), '/open-shop left the dark ready-list (lib/appearance.ts DARK_READY)');
  assert.ok(followsPhone.includes('/open-shop$'), '/open-shop no longer follows the phone signed out');
  assert.equal(isDarkReady('/open-shop', ready), true);
  assert.equal(isDarkReady('/open-shop/logo', ready), false, '/open-shop/logo went dark unwalked');
  assert.equal(isDarkReady('/open-shop/invite', ready), false, '/open-shop/invite went dark unwalked');
}

test('1 · /open-shop — exactly — is dark-ready and follows the phone signed out', () => {
  assertDoorIsDarkReady(DARK_READY, SIGNED_OUT_FOLLOWS_PHONE);
});

test('2 · the three light-only colours the walk found stay fixed', () => {
  const look = stripComments(read('app/vendor-dashboard/_components/supplier-look.css'));
  const navy = look.slice(look.indexOf('html.dark:has([data-supplier-look]) {'));
  assert.match(navy.slice(0, navy.indexOf('}')), /--color-ink-on-light:\s*16 27 48;/, 'the white Google / Apple buttons lost their dark words');
  for (const rel of ['open-shop-wizard', 'taken-sign-in', 'claim-door', 'city-pin', 'plan-sheet'].map((n) => `app/open-shop/_components/${n}.tsx`)) {
    const src = stripComments(read(rel));
    assert.doesNotMatch(src, /\bbutton-primary\b/, `${rel}: the legacy .button-primary is back (navy words on the blue in dark)`);
    assert.match(src, /actionButtonClass\('brand', \{ main: true/, `${rel}: its submit is not the house pill`);
  }
  const picker = stripComments(read('app/_components/service-picker.tsx'));
  const lists = picker.match(/<ul className="[^"]*divide-y[^"]*"/g) ?? [];
  assert.ok(lists.length >= 5, `anti-vacuity: only ${lists.length} picker lists found`);
  for (const ul of lists) assert.match(ul, /dark:divide-ink\/10/, `a picker list draws its dividers near-white in dark: ${ul}`);
});

test('3 · the files the door draws type no light-only colour', () => {
  const files = doorFiles();
  assert.ok(files.length >= 15, `anti-vacuity: only ${files.length} files were read`);
  for (const rel of files) assert.deepEqual(unexplained(rel, read(rel)), [], `${rel} types a colour that stays light in dark`);
  for (const rel of Object.keys(ALLOWED)) assert.ok(files.includes(rel), `ALLOWED names a file the sweep no longer reads: ${rel}`);
});

test('4 · SABOTAGE — each check can fail', () => {
  assert.throws(() => assertDoorIsDarkReady(DARK_READY.filter((e) => e !== '/open-shop$'), SIGNED_OUT_FOLLOWS_PHONE), /left the dark ready-list/);
  assert.throws(() => assertDoorIsDarkReady(DARK_READY, SIGNED_OUT_FOLLOWS_PHONE.filter((e) => e !== '/open-shop$')), /follows the phone/);
  assert.throws(() => assertDoorIsDarkReady([...DARK_READY, '/open-shop'], SIGNED_OUT_FOLLOWS_PHONE), /went dark unwalked/);
  assert.equal(unexplained('x.tsx', `<i className="rounded-full bg-white text-sn-11" />`).length, 1);
  assert.equal(unexplained('app/open-shop/_components/claim-door.tsx', `<img className="h-40 w-40 rounded-lg bg-white object-contain" />`).length, 0);
});
