/**
 * A SERVER STEP IS NOT AN ACTION (26 Dec 2026).
 *
 * Every export of a `'use server'` module can be called by a browser with values of its own. A step that is handed the
 * person, the shop or the event by code that already checked them belongs in a server-only module instead.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isAppleMediaUrl } from './songs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');

function* sources(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.next')) continue;
    const at = join(dir, e.name);
    if (e.isDirectory()) yield* sources(at);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield at;
  }
}

const actionModules = ['app', 'lib']
  .flatMap((d) => [...sources(join(WEB, d))])
  .map((file) => ({ file: relative(WEB, file), text: readFileSync(file, 'utf8') }))
  .filter(({ text }) => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*['"]use server['"]/.test(text));

test('no action is told WHO is acting', () => {
  assert.ok(actionModules.length > 100, 're-point: the action modules were not found');
  const told: string[] = [];
  for (const { file, text } of actionModules) {
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    for (const st of sf.statements) {
      if (!ts.isFunctionDeclaration(st) || !st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
      const params = st.parameters.map((p) => p.getText(sf)).join(' ');
      if (/\b(?:sender|claimedBy|referred|actor|acting|author)(?:User)?Id\b/.test(params)) told.push(`${file} ${st.name?.text}`);
    }
  }
  assert.deepEqual(told, [], 'an action takes the acting person from its caller — read the session, or move the step to a server-only module');
});

test('the steps that are handed checked values live in server-only modules', () => {
  for (const [file, name] of [
    ['lib/chat-notify.server.ts', 'notifyOtherParty'],
    ['lib/vendor-claim-link.server.ts', 'applyClaimAutoLink'],
    ['lib/vendor-claim-link.server.ts', 'resolveClaimContextForService'],
    ['lib/referral-signup.server.ts', 'applyReferralAtSignup'],
    ['app/vendor-dashboard/clients/[eventId]/own-booking.server.ts', 'resolveOwnBookingId'],
  ] as const) {
    const text = readFileSync(join(WEB, file), 'utf8');
    assert.match(text, /^import 'server-only';/, file);
    assert.ok(text.includes(`export async function ${name}(`), `re-point: ${name} left ${file}`);
    for (const m of actionModules) assert.ok(!new RegExp(`export (?:async function ${name}\\b|\\{[^}]*\\b${name}\\b)`).test(m.text), `${name} is an action again in ${m.file}`);
  }
});

test('a view says which event was looking only when the server read it', () => {
  const view = readFileSync(join(WEB, 'lib/record-vendor-view.ts'), 'utf8');
  assert.match(view, /recordShopViewWith\(createAdminClient\(\), \{ \.\.\.input, eventId: null \}/);
});

test('only the look-up’s own media addresses are kept for a song', () => {
  assert.equal(isAppleMediaUrl('https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a'), true);
  assert.equal(isAppleMediaUrl('https://is1-ssl.mzstatic.com/image/thumb/a.jpg'), true);
  for (const no of ['', null, 'http://audio.apple.com/x', 'https://apple.com.example.test/x', 'https://notapple.com/x', 'javascript:1']) {
    assert.equal(isAppleMediaUrl(no), false, String(no));
  }
});
