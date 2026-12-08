/**
 * 🔗 EVERY EMAIL AND NOTIFICATION LINK IS BUILT BY lib/routes.ts (controller A3, 6 Dec 2026).
 *
 * A hand-typed app path in a notification (`relatedUrl: '/vendor-dashboard/clients'`) or an email
 * (`${APP_URL}/vendor-dashboard/…`) does not move when the page moves: it lands on a stub, or nowhere. The
 * supplier's "open the chat" email landed on the client list for exactly that reason. So every such link is a
 * `routes.*` builder call (with its own `?query` / `#anchor` after it), and this fails on a new hand-typed one.
 *
 * Scanned: every non-test `.ts` under `lib/` and `app/` (labs excepted) — a notification is emitted from actions,
 * services and jobs alike. Caught: a `relatedUrl` / `ctaHref` / `…Url` / `…Href` / `link` whose value is a string
 * literal starting with an app path, and any `${APP_URL}` / `${appUrl}` glued to an app path.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WEB = join(__dirname, '..');
const APP_PATH = String.raw`/(?:dashboard|vendor-dashboard|admin)(?:[/?#'\`]|\$)`;
const KEYED = new RegExp(String.raw`\b(?:relatedUrl|related_url|ctaHref|[A-Za-z]*Url|[A-Za-z]*Href|link)\s*[:=]\s*[\`']` + APP_PATH);
const GLUED = new RegExp(String.raw`\$\{(?:APP_URL|appUrl)\}` + APP_PATH);

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (relative(WEB, p) === join('app', 'dev')) continue;
      yield* walk(p);
    } else if (name.endsWith('.ts') && !name.endsWith('.test.ts') && !name.endsWith('.d.ts')) yield p;
  }
}

test('no email or notification link types an app path by hand', () => {
  const hits: string[] = [];
  for (const root of ['lib', 'app']) {
    for (const file of walk(join(WEB, root))) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        const t = line.trim();
        if (t.startsWith('//') || t.startsWith('*')) return;
        if (KEYED.test(line) || GLUED.test(line)) hits.push(`${relative(WEB, file)}:${i + 1}  ${t.slice(0, 120)}`);
      });
    }
  }
  assert.deepEqual(hits, [], `build these with a lib/routes.ts builder (add one if none exists):\n  ${hits.join('\n  ')}`);
});

test('the guard sees what it guards', () => {
  assert.ok(KEYED.test(`relatedUrl: '/vendor-dashboard/clients',`));
  assert.ok(KEYED.test('relatedUrl: `/dashboard/${eventId}/vendors`,'));
  assert.ok(GLUED.test('const threadUrl = `${APP_URL}/vendor-dashboard/clients`;'));
  assert.ok(!KEYED.test('relatedUrl: routes.vendorDashboard.clients.chat(eventId),'));
  assert.ok(!GLUED.test('`${APP_URL}${routes.vendorDashboard.profile()}#notifications`'));
});
