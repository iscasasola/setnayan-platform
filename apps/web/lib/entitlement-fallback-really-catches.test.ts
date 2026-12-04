/**
 * 🛡 A FALLBACK ON AN ENTITLEMENT READ MUST BE ABLE TO CATCH IT (live fault 4 Dec, SERVER_THROWN "Not a host of event …
 * an entitlement read is refused"; fixed on the guest list in #8750, on every other host surface in this PR).
 *
 *     const owned = await eventSkuActive(await eventEntitlementClient(eventId), eventId, SKU).catch(() => false);
 *
 * LOOKS fail-soft and is not. The inner `await eventEntitlementClient(…)` runs while the ARGUMENTS are being evaluated,
 * before `eventSkuActive` is called — so before there is any promise to hang `.catch` on. When it throws (a non-host
 * viewer gets `NotAnEventHostError`; a failed read throws too), the throw escapes the line and the page crashes.
 * `settle(f(await eventEntitlementClient(…)))` is the same trap: `settle` never sees the rejection.
 *
 * The shape that works chains the read so the fallback covers it:
 *
 *     eventEntitlementClient(eventId).then((ent) => eventSkuActive(ent, eventId, SKU)).catch(() => false)
 *
 * THE CLAIM: no `await eventEntitlementClient(` sits inside a call whose result is `.catch(`-ed or that is wrapped in
 * `settle(` — walking outward through the enclosing calls and stopping at a function boundary (`=>`, `function`, a
 * `{` block), because inside an async function an await's throw DOES become that function's rejection, which an
 * outer `.catch` then catches (`(async () => f(await eventEntitlementClient(id)))().catch(…)` is honest).
 * A plain `const ent = await eventEntitlementClient(eventId)` is not this bug — nothing there promises a fallback.
 *
 * SABOTAGE: restore `.catch(() => false)` after `eventSkuActive(await eventEntitlementClient(eventId), …)` in
 * `story/page.tsx` → red (the file is named) · the fixtures below prove each bad shape is seen and each good one is not.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const WEB = join(import.meta.dirname, '..');
const NEEDLE = 'await eventEntitlementClient(';

/** Index of the `)` closing the `(` at `open`, or -1. */
function matchingClose(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Each `await eventEntitlementClient(` whose throw a `.catch(` / `settle(` around it was meant to absorb but cannot. */
function fallbacksThatCannotCatch(src: string): number[] {
  const bad: number[] = [];
  for (let at = src.indexOf(NEEDLE); at !== -1; at = src.indexOf(NEEDLE, at + 1)) {
    let depth = 0;
    let inner = at; // the start of the innermost enclosing span seen so far
    for (let i = at - 1; i >= 0; i--) {
      const c = src[i];
      if (c === ')' || c === ']' || c === '}') {
        depth++;
        continue;
      }
      if (c === '(' || c === '[' || c === '{') {
        if (depth > 0) {
          depth--;
          continue;
        }
        if (c === '{') break; // a block or object: a statement/function boundary
        if (c === '[') {
          inner = i;
          continue;
        }
        // An enclosing call's `(`. If an arrow or `function` sits between it and the inner span, the await is inside
        // that function's body — its throw becomes the function's rejection; stop.
        if (/=>|\bfunction\b/.test(src.slice(i, inner))) break;
        const callee = src.slice(0, i).match(/([A-Za-z_$][\w$]*)\s*$/)?.[1];
        const close = matchingClose(src, i);
        if (callee === 'settle' || (close !== -1 && /^\s*\.catch\(/.test(src.slice(close + 1)))) {
          bad.push(at);
          break;
        }
        inner = i;
        continue;
      }
      if (depth === 0 && c === ';') break;
    }
  }
  return bad;
}

test('fixtures: every fail-soft-looking shape that cannot catch is seen', () => {
  const bad = [
    `const a = await eventSkuActive(await eventEntitlementClient(id), id, 'X').catch(() => false);`,
    `const a = await eventSkuActive(\n  await eventEntitlementClient(id),\n  id,\n  'X',\n)\n  .catch(() => false);`,
    `await Promise.all([settle(eventHubOwnership(await eventEntitlementClient(id), id)), other()]);`,
    `await Promise.all([f(await eventEntitlementClient(id), id).catch(() => null), g()]);`,
    `const m = ok ? await eventCoupleMediaPlan(await eventEntitlementClient(id), id).catch(() => 'free') : 'free';`,
  ];
  for (const src of bad) assert.equal(fallbacksThatCannotCatch(src).length, 1, `not seen:\n${src}`);
});

test('fixtures: shapes whose fallback really catches, or that promise none, are not flagged', () => {
  const good = [
    `const a = await eventEntitlementClient(id).then((ent) => eventSkuActive(ent, id, 'X')).catch(() => false);`,
    `try { a = await eventSkuActive(await eventEntitlementClient(id), id, 'X'); } catch { a = false; }`,
    `const ent = await eventEntitlementClient(id);`,
    `const owns = await eventSkuActive(await eventEntitlementClient(id), id, 'X');`,
    `asViewed((async () => eventProPlanActive(await eventEntitlementClient(id), id))().catch(() => false));`,
    `const r = (async () => { return f(await eventEntitlementClient(id), id); })().catch(() => null);`,
    `const ent = await eventEntitlementClient(id).catch(() => null);`,
  ];
  for (const src of good) assert.deepEqual(fallbacksThatCannotCatch(src), [], `flagged:\n${src}`);
});

function* sourceFiles(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* sourceFiles(p);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) yield p;
  }
}

test('no host surface hangs a fallback on an entitlement read it cannot catch', () => {
  const offenders: string[] = [];
  let scanned = 0;
  for (const root of ['app', 'lib', 'components']) {
    let dir: string;
    try {
      dir = join(WEB, root);
      statSync(dir);
    } catch {
      continue;
    }
    for (const file of sourceFiles(dir)) {
      const raw = readFileSync(file, 'utf8');
      if (!raw.includes('eventEntitlementClient')) continue;
      const src = stripComments(raw);
      scanned += src.split(NEEDLE).length - 1;
      for (const at of fallbacksThatCannotCatch(src)) {
        const line = src.slice(0, at).split('\n').length;
        offenders.push(`${relative(WEB, file)}:${line}`);
      }
    }
  }
  console.log(`scanned ${scanned} \`await eventEntitlementClient(\` sites`);
  assert.ok(scanned > 20, `only ${scanned} sites scanned — the walk is no longer reaching the host pages`);
  assert.deepEqual(
    offenders,
    [],
    'chain the read so the fallback covers it: eventEntitlementClient(id).then((ent) => f(ent, id)).catch(…)',
  );
});
