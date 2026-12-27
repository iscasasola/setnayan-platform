/** ▾ A dropdown without the browser's arrow draws its own (27 Dec 2026: the meal choice on the reply looked like typed words). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : []));

test('every select that hides the browser\'s arrow has one drawn beside it', () => {
  const bare = files('app').filter((f) => {
    const code = readFileSync(join(process.cwd(), f), 'utf8');
    return [...code.matchAll(/<select\b[\s\S]*?<\/select>([\s\S]{0,120})/g)].some((m) => /appearance-none|className=\{className\}/.test(m[0].split('</select>')[0]!) && !/<ChevronDown|<SelectArrow/.test(m[1]!));
  });
  assert.deepEqual(bare, []);
  assert.match(readFileSync(join(process.cwd(), 'app/[slug]/_components/rsvp-widget.tsx'), 'utf8'), /<SelectArrow/);
});

test('the day\'s pill on the front page is as wide as its words', () => {
  const code = readFileSync(join(process.cwd(), 'app/[slug]/_components/site-body.tsx'), 'utf8');
  const badge = code.slice(code.indexOf('const dayOfBadge ='), code.indexOf('const dayOfBadge =') + 900);
  assert.equal(badge.match(/inline-flex w-fit self-center justify-self-center/g)?.length, 2);
});
