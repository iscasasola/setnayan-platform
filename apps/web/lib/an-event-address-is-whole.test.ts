/**
 * AN ADDRESS IS COMPARED WHOLE (`lib/whole-slug.ts`): capitals still open it, a sign never stands for a letter, and no
 * lookup by address goes round the helper.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { stripComments } from './strip-comments';
import { wholeSlug } from './whole-slug';

/** What the database would open for a pattern: `*` becomes `%` at the web door, then `ilike` with its backslash. */
function opens(stored: string, pattern: string): boolean {
  let source = '';
  const asked = pattern.replace(/\*/g, '%');
  for (let i = 0; i < asked.length; i += 1) {
    const c = asked[i]!;
    if (c === '\\') source += (asked[(i += 1)] ?? '').replace(/[^\w]/g, '\\$&');
    else source += c === '%' ? '.*' : c === '_' ? '.' : c.replace(/[^\w]/g, '\\$&');
  }
  return new RegExp(`^${source}$`, 'i').test(stored);
}

test('1 · an address opens in any capitals, as typed', () => {
  for (const typed of ['maria-and-juan', 'Maria-And-Juan', 'MARIA-AND-JUAN']) {
    assert.equal(wholeSlug(typed), typed);
    assert.ok(opens('maria-and-juan', wholeSlug(typed)));
  }
});

test('2 · a sign opens nothing but itself', () => {
  for (const typed of ['maria-and-jua_', 'maria%', 'maria*', '*', '%', '______________', 'maria-and-juan*', 'maria-and-juan\\']) {
    assert.equal(opens('maria-and-juan', wholeSlug(typed)), false, typed);
  }
  // A shop's address has no check on its letters, so one that was stored with a sign still opens.
  assert.ok(opens('lab_shop', wholeSlug('Lab_Shop')));
  assert.equal(opens('lab-shop', wholeSlug('lab_shop')), false);
});

test('3 · no lookup by address goes round the helper', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
    );
  const round = /\.i?like\(\s*['"`](?:\w+_)?slug['"`]\s*,(?!\s*wholeSlug\()|\bp_slug:(?!\s*wholeSlug\()/;
  const found = ['app', 'lib', 'scripts'].flatMap(files).filter((f) => round.test(stripComments(readFileSync(f, 'utf8'))));
  assert.deepEqual(found, [], 'pass the address through wholeSlug (lib/whole-slug.ts)');
});
