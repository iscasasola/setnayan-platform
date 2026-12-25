/**
 * GUARD — A PRESSED LINK TO A PAGE THAT OPENS ON TOP OPENS IT ON TOP, AND A DOOR WITH A STEP OF ITS OWN KEEPS IT
 * (`app/_components/panels/use-panel-doors.ts`). Panels open by query (Vercel's 2048-route cap, 6 Dec), so the existing
 * doors — `<Link>`s and `<a>`s to a page's address — are caught on the way: the press's default is stopped before any
 * handler (Next's `<Link>` skips a prevented click), and the panel opens after every handler only if none claimed the
 * press for itself (the Prints row's note: its first press opens the note, "Event Pro" then opens the panel).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { pressedDoor } from '@/app/_components/panels/use-panel-doors';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => stripComments(readFileSync(join(web, rel), 'utf8'));

const anchor = (attrs: Record<string, string>) => ({
  closest: () => ({ getAttribute: (n: string) => attrs[n] ?? null, hasAttribute: (n: string) => n in attrs, href: attrs.href }),
});

test('a plain press on a link is a door; a modified press, a new tab or a download is not', () => {
  const a = anchor({ href: 'https://x.test/dashboard/e/guests/invite' });
  assert.equal(pressedDoor(a, { button: 0 }), 'https://x.test/dashboard/e/guests/invite');
  for (const p of [{ button: 1 }, { button: 0, metaKey: true }, { button: 0, ctrlKey: true }, { button: 0, shiftKey: true }, { button: 0, altKey: true }]) {
    assert.equal(pressedDoor(a, p), null, JSON.stringify(p));
  }
  assert.equal(pressedDoor(anchor({ href: '/x', target: '_blank' }), { button: 0 }), null);
  assert.equal(pressedDoor(anchor({ href: '/x', download: '' }), { button: 0 }), null);
  assert.equal(pressedDoor({ closest: () => null }, { button: 0 }), null);
});

test('stopped before every handler, opened after every handler, and only when no handler claimed the press', () => {
  const hook = src('app/_components/panels/use-panel-doors.ts');
  assert.match(hook, /document\.addEventListener\('click', capture, true\);\s*document\.addEventListener\('click', bubble\);/);
  assert.match(hook, /if \(!raw \|\| e\.defaultPrevented\) return;/, 'a press another capture listener already stopped is taken');
  assert.match(hook, /e\.preventDefault\(\);\s*e\.preventDefault = \(\) => \{\s*mine\.claimed = true;\s*\};/);
  assert.match(hook, /if \(!p \|\| p\.claimed\) return;\s*openedHere\.add\(p\.href\);\s*notePress\(window\.scrollY, performance\.now\(\), locked\(\)\);\s*router\.push\(`\$\{p\.href\}\$\{p\.hash\}`, \{ scroll: false \}\);/);
  const link = readFileSync(join(web, 'node_modules/next/dist/client/app-dir/link.js'), 'utf8');
  assert.match(link, /onClick\(e\);[\s\S]{0,400}if \(e\.defaultPrevented\) \{\s*return;\s*\}\s*linkClicked\(/, "Next's <Link> no longer skips a prevented click: the doors would load the page AND open the panel");
  // The Prints row's door claims its first press for its note.
  assert.match(src('app/dashboard/[eventId]/launch/_components/studio-prints-six.tsx'), /e\.preventDefault\(\);\s*setOpen\(true\);/);
});

test('the tab under a panel keeps its place: held by lib/a-panel-keeps-the-tabs-place.test.ts', () => {
  // The place is noted at the press's pointer-down and taken by the frame by recency, never by the address
  // (`lib/panel-place.ts`, owner 8 Dec "fix the scroll fault"); the lock is handed it once it is on.
  const frame = src('app/_components/panels/panel-frame.tsx');
  assert.match(frame, /useKeepsTheTabsPlace\(\);/);
  assert.match(frame, /watch\.observe\(html, \{ attributes: true, attributeFilter: \['data-overlay-locked'\] \}\);/);
  const lock = src('lib/overlay-lock.ts');
  assert.match(lock, /export function holdPlaceAt\(y: number\): void \{\s*if \(!saved \|\| typeof document === 'undefined'\) return;\s*saved\.scrollY = y;\s*document\.body\.style\.top = `-\$\{y\}px`;/);
});

test('the part a link names goes along, and Promote already up opens it in place', () => {
  // Shop walk, 25 Dec 2026: "150 gift credits" points at Promote's Gifts; the part was dropped and Promote opened over Promote.
  assert.match(src('app/_components/panels/use-panel-doors.ts'), /const mine = \{ href, hash: url\.hash, claimed: false \};/);
  const rows = src('app/vendor-dashboard/shop/promote/_components/promote-rows.tsx');
  assert.match(rows, /const row = [^;]*promoteRowOfHash\(url\.hash\)[^;]*;\s*if \(!row\) return;\s*e\.preventDefault\(\);\s*setOpen\(row\);/);
  assert.match(rows, /window\.addEventListener\('click', press, true\);/);
});
