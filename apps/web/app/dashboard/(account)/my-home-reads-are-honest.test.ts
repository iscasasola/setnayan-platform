/**
 * my-home-reads-are-honest.test.ts — My Home may not state what it did not read (walk of 8 Dec 2026, faults F1–F7;
 * report `build-sessions/walk-my-home-2026-12-08/REPORT.md`, PR #8902; controller brief 2 of 10 Dec 2026).
 *
 * ── The defect, in one sentence ────────────────────────────────────────────
 * A refused or failed read was drawn like real data or like emptiness: "No loved ones yet.", "No chapters yet", a face
 * switch drawn Off (and posting `enabled=true`), a shop owner given the guest's billing, a group's events gone, a group
 * that "does not exist", an account menu that offers Sign out to a draft plan, the marketing landing inside the app.
 *
 * ── The rule (the shape of `app/vendor-dashboard/reads-are-honest.test.ts` and `lib/guests-read-is-honest.test.ts`) ──
 *   1. the read says ok / empty / FAILED — a failure is its own value, never `[]`, `null`-as-none or `false`;
 *   2. the failure reaches the RENDER as one plain sentence plus the shared Try again (`ReadFailedLine`,
 *      `app/_components/states/read-failed-line.tsx`, which draws `TryAgain` from the same folder);
 *   3. a control never acts on a value that failed to load (F4: the switch is disabled, and says why).
 *
 * ⚠ `actions.ts` files are out of scope, as in the supplier guard: there an absence DENIES, and failing closed is right.
 *
 * 🛡 Seen RED first: every test below was run against `origin/main` at 0741c4148 (before this fix) and failed, then
 * passed after it. Behaviour is tested where the piece is a function (F1, F3, F6, F7); the render-only branches are held
 * by source shape, comments stripped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  // Server-only modules load inert under the test (the shape of samahan/[communityId]/group-is-a-chatroom.test.ts).
  const Mod = require('node:module');
  Mod._extensions['.css'] = (m: { exports: unknown }) => {
    m.exports = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : String(k)) });
  };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const src = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** A thenable PostgREST stand-in: every filter returns itself, and the chain resolves to `result`. */
function stubClient(result: { data: unknown; error: unknown; count?: number | null }): SupabaseClient {
  const b: Record<string, unknown> = {};
  for (const m of ['from', 'select', 'eq', 'neq', 'is', 'in', 'not', 'order', 'limit', 'maybeSingle', 'single']) {
    b[m] = () => b;
  }
  b.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => Promise.resolve(result).then(resolve, reject);
  return b as unknown as SupabaseClient;
}
const REFUSED = { data: null, error: { message: 'permission denied for table', code: '42501' } };

// ── The one piece ────────────────────────────────────────────────────────────────────────────────────────────────────

test('0 · ReadFailedLine is the one failed line: one plain sentence plus the shared Try again, never a second button', () => {
  const s = src('app/_components/states/read-failed-line.tsx');
  assert.match(s, /export function ReadFailedLine\(/);
  assert.match(s, /from '\.\/try-again'/, 'it must press the ONE Try again (app/_components/states/try-again.tsx)');
  assert.match(s, /<TryAgain\s*\/>/);
  assert.match(s, /role="alert"/, 'a failure is announced');
  assert.match(s, /We couldn’t load \{what\}/);
  assert.doesNotMatch(s, /<button\b|function TryAgain/, 'no hand-made retry beside the shared one');
});

// ── F1 · the account menu ────────────────────────────────────────────────────────────────────────────────────────────

test('F1 · a thrown switcher read is built from the VERIFIED user and says so — never a hard-coded "not anonymous"', async () => {
  const { switcherReadFailed } = require('@/app/_components/account-switcher/switcher-read-failed') as typeof import('@/app/_components/account-switcher/switcher-read-failed');
  const draft = { id: 'u1', email: '', is_anonymous: true } as unknown as User;
  const real = { id: 'u2', email: 'ana@example.com', is_anonymous: false } as unknown as User;

  const a = switcherReadFailed('u1', draft);
  assert.equal(a.isAnonymous, true, 'a draft plan must keep "Secure your plan" — Sign out would lose the plan');
  assert.equal(a.accountMeasured, false, 'the fallback measured nothing and must say so');
  assert.equal(a.eventsMeasured, false);
  assert.equal(a.shopsMeasured, false);

  const b = switcherReadFailed('u2', real);
  assert.equal(b.isAnonymous, false);
  assert.equal(b.email, 'ana@example.com', 'a real account keeps its own address, not a blank and "Guest — draft plan"');

  // No verified user to go by: the safe side is the one that cannot lose a plan.
  assert.equal(switcherReadFailed('u3', null).isAnonymous, true);
  // Somebody else's session is never borrowed.
  assert.equal(switcherReadFailed('u3', real).email, '');

  const g = src('app/_components/account-switcher/get-switcher-data.ts');
  const tail = g.slice(g.indexOf('getSwitcherData threw unexpectedly'));
  assert.ok(tail.length > 0, 'anti-vacuity: the catch moved');
  assert.match(tail, /switcherReadFailed\(userId,/, 'the catch must build its answer from the verified user');
  assert.doesNotMatch(tail.slice(0, 400), /isAnonymous:\s*false/, 'the catch hard-codes "not anonymous" again');

  const sheet = src('app/_components/account-switcher/account-switcher.tsx');
  assert.match(sheet, /accountMeasured === false \? \(\s*(?:<div[^>]*>\s*)?<ReadFailedLine\b[^>]*what="your account"/, 'the menu does not say it could not read the account');
});

// ── F2 · People › Loved ones ─────────────────────────────────────────────────────────────────────────────────────────

test('F2 · a refused loved-ones read says so — it never reaches "No loved ones yet."', () => {
  const s = src('app/dashboard/(account)/people/_components/dependents-section.tsx');
  assert.match(
    s,
    /if \(dataError\) \{[\s\S]{0,300}?return \([\s\S]{0,200}?<ReadFailedLine\b[^>]*what="your loved ones"/,
    'a refused dependents read must stop at the failed line, before any list or empty sentence',
  );
  // The godparents: a refused read is not "No godparents added."
  assert.match(s, /gpUnread \? \(\s*(?:<div[^>]*>\s*)?<ReadFailedLine\b/, 'a refused godparents read must say so');
  assert.match(s, /!gpUnread && gps\.length === 0/, '"No godparents added." must need a godparents read that answered');
});

// ── F3 · Your chapters ───────────────────────────────────────────────────────────────────────────────────────────────

test('F3 · a failed chapters read says so — never "No chapters yet"', () => {
  const s = src('app/dashboard/(account)/creator/page.tsx');
  assert.match(s, /!chaptersMeasured \? \(\s*<ReadFailedLine\b[^>]*what="your chapters"/, 'the body must branch on chaptersMeasured');
  assert.match(s, /!inbox\.measured \? \(\s*(?:<section[^>]*>\s*)?<ReadFailedLine\b/, 'a refused offers read must say so, not vanish');
});

test('F3 · the offers inbox reports a refusal instead of an empty inbox', async () => {
  const { fetchCreatorInbox } = require('@/lib/creator-offers') as typeof import('@/lib/creator-offers');
  const refused = await fetchCreatorInbox(stubClient(REFUSED), 'u1');
  assert.deepEqual(refused, { measured: false, offers: [] });
  const empty = await fetchCreatorInbox(stubClient({ data: [], error: null }), 'u1');
  assert.deepEqual(empty, { measured: true, offers: [] });
});

// ── F4 · Profile › face profile ──────────────────────────────────────────────────────────────────────────────────────

test('F4 · an unread face profile disables its switch, says why, and posts nothing', () => {
  const s = src('app/dashboard/(account)/profile/page.tsx');
  assert.match(s, /let faceProfileMeasured = /, 'the face-profile read must keep its own measured flag');
  assert.match(s, /faceProfileMeasured = !faceProfileProbeError/);
  const face = s.slice(s.indexOf('id="face-profile"') - 400, s.indexOf('id="face-profile"') + 900);
  assert.match(face, /disabled=\{!faceProfileMeasured\}/, 'a switch drawn on an unread value can be pressed');
  assert.match(face, /faceProfileMeasured \? <input type="hidden" name="enabled"/, 'an unread switch still carries enabled=…');
  assert.match(s, /!faceProfileMeasured \? <ReadFailedLine\b[^>]*what="whether your face profile is on"/);
  // The switch row itself honours `disabled` on its one button.
  assert.match(s, /function SwitchRow\([\s\S]*?disabled = false[\s\S]*?<button[\s\S]*?disabled=\{disabled\}/);
});

// ── F5 · Billing & receipts ──────────────────────────────────────────────────────────────────────────────────────────

test('F5 · a failed shop read is not "no shop": the shop owner is told, not handed the guest view', () => {
  const s = src('app/dashboard/(account)/billing/page.tsx');
  assert.doesNotMatch(s, /resolveActiveShop\([^)]*\)\s*\.catch\(\(\)\s*=>\s*null\)/, 'a thrown shop read becomes "no shop" again');
  assert.match(s, /shopUnread \? \(\s*<div[^>]*>\s*<ReadFailedLine\b[^>]*what="your shop’s billing"/);
});

// ── F6 · a group ─────────────────────────────────────────────────────────────────────────────────────────────────────

test('F6 · a refused group read is "couldn’t read", not "this group does not exist"', async () => {
  const { fetchCommunityMeasured } = require('@/lib/communities') as typeof import('@/lib/communities');
  assert.deepEqual(await fetchCommunityMeasured(stubClient(REFUSED), 'c1', 'u1'), { measured: false });
  assert.deepEqual(
    await fetchCommunityMeasured(stubClient({ data: null, error: null }), 'c1', 'u1'),
    { measured: true, community: null },
    'a read that answered "no such row" is a real not-found',
  );
  const page = src('app/dashboard/(account)/samahan/[communityId]/page.tsx');
  assert.match(page, /if \(!read\.measured\)[\s\S]{0,400}?<ReadFailedLine\b[^>]*what="this group"/);
  assert.match(page, /eventsUnreadable=\{eventsRead === null\}/, 'the chat home must be told its events were refused');
});

test('F6 · the chat home says its events were refused — the pinned event does not silently vanish', () => {
  const HomeMod = require('./samahan/[communityId]/_components/group-home') as typeof import('./samahan/[communityId]/_components/group-home');
  const { AppRouterContext } = require('next/dist/shared/lib/app-router-context.shared-runtime') as typeof import('next/dist/shared/lib/app-router-context.shared-runtime');
  const noop = () => {};
  const ROUTER = { push: noop, replace: noop, refresh: noop, prefetch: noop, back: noop, forward: noop };
  const html = renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: ROUTER as never },
      React.createElement(HomeMod.GroupHome, {
        base: '/dashboard/samahan/c1',
        backHref: '/dashboard/people?view=groups',
        communityId: 'c1',
        name: 'Barkada',
        photoDisplayUrl: null,
        initial: 'B',
        isOrganizer: false,
        memberCount: 4,
        events: [],
        eventsUnreadable: true,
        viewerMemberships: new Map(),
        stories: [],
        storiesUnreadable: false,
        messages: [],
        messagesUnreadable: false,
        nowMs: Date.UTC(2026, 11, 10, 2),
      } as never),
    ),
  );
  assert.match(html, /data-read-failed="group-events"/, 'a refused events read rendered like a group with no events');
  assert.match(html, /data-try-again/, 'the failed line carries the shared Try again');
});

// ── F7 · Discover signed in ──────────────────────────────────────────────────────────────────────────────────────────

test('F7 · a failed rail read never makes a verified person "signed out" — the shell and the content ask one question', () => {
  const { railAccountUnread, RAIL_SIGNED_OUT } = require('@/app/_components/frontdoor/rail-account-read') as typeof import('@/app/_components/frontdoor/rail-account-read');
  const got = railAccountUnread({ email: 'ana@example.com', user_metadata: { full_name: 'Ana Reyes' } });
  assert.equal(got.signedIn, true, 'the landing would be drawn inside the app chrome');
  assert.equal(got.initials, 'AR');
  assert.equal(got.eventCount, null, 'the counts were not read: null ("couldn’t load"), never 0');
  assert.equal(got.storyChapterCount, null);
  assert.equal(got.isAdmin, false, 'a failed read never grants a door');
  assert.equal(RAIL_SIGNED_OUT.signedIn, false);

  // Both halves ask the same verified user: the shell (`hubDrawsTheShell`) and the rail the content reads.
  assert.match(src('lib/hub-shell.ts'), /return getCurrentUser\(\)/);
  const rail = src('app/_components/frontdoor/rail-data.ts');
  const render = rail.slice(rail.indexOf('const railAccountThisRender'), rail.indexOf('async function loadRailAccount'));
  assert.match(render, /if \(!user\) return RAIL_SIGNED_OUT;/, 'only nobody-verified is signed out');
  assert.match(render, /catch \{[^}]*return railAccountUnread\(user\);/, 'a verified user whose rail snapshot threw is drawn signed out');
  const load = rail.slice(rail.indexOf('async function loadRailAccount'));
  const loadCatch = load.slice(load.lastIndexOf('} catch'));
  assert.doesNotMatch(loadCatch, /return signedOut/, 'a verified user whose rail read threw is drawn signed out');
  assert.match(loadCatch, /return railAccountUnread\(user\);/);
  // The content keys on that rail answer (front-door.tsx `const signedOut = !account.signedIn`).
  assert.match(src('app/_components/frontdoor/front-door.tsx'), /const accountRead = startAhead\(resolveRailAccount\(\)\);/);
});
