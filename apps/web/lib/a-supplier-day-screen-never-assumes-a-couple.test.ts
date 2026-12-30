/**
 * a-supplier-day-screen-never-assumes-a-couple.test.ts — walkthrough round 2, 30 Dec 2026 (the owner's loop: "continuously
 * build do walkthroughs and fix"). A supplier's event-day screens said "the couple" ~40 times — to a caterer at a debut,
 * a DJ at a birthday, an emcee at a company party. Every client has hosts, a wedding's included, so the day screens say
 * "the hosts" (the word the supplier dashboard already used ~120 times). Same rule as the venue screens
 * (`screens-and-words-say-what-happened.test.ts`, A4-08: never "the couple").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const ROOT = join(__dirname, '..');
const DAY = join(ROOT, 'app/vendor-dashboard/on-the-day');

function tsxUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return tsxUnder(p);
    return /\.tsx$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}

test('no supplier event-day screen says "the couple"', () => {
  const said = tsxUnder(DAY).flatMap((f) =>
    stripComments(readFileSync(f, 'utf8'))
      .split('\n')
      .filter((l) => /\b[Tt]he couple\b/.test(l))
      .map((l) => `${relative(ROOT, f)}: ${l.trim()}`),
  );
  assert.deepEqual(said, []);
});
