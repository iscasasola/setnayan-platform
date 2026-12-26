/** The directive check answers right and stays linear. Why it is not a regex: see `opens-with-directive.ts`. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isClientModule, opensWithDirective } from './opens-with-directive';

test('the directive must be the first statement; whitespace and comments may precede it', () => {
  assert.equal(isClientModule(`/* x */\n'use client';\nexport const a = 1;`), true);
  assert.equal(isClientModule(`// a\n// b\n  /* c */\n"use client";`), true);
  assert.equal(isClientModule(`import x from 'y';\nconst s = 'use client';`), false);
  assert.equal(isClientModule(`/* never closed 'use client'`), false);
  assert.equal(isClientModule(`// 'use client'`), false);
  assert.equal(isClientModule(''), false);
});

test('client and server are told apart', () => {
  assert.equal(opensWithDirective(`'use server';`, 'use server'), true);
  assert.equal(opensWithDirective(`'use server';`, 'use client'), false);
  assert.equal(opensWithDirective(`'use client';`, 'use server'), false);
});

test('the directive check stays linear (the old regex backtracked on this shape)', () => {
  // Block comments, then code, then more block comments, and no directive. The old regex grew ~4× per comment on
  // this shape: 9 ms at 10 comments each side, ~2.5 s at 15, ~10 s at 16. Sized at 15 so the old regex comes back
  // RED here instead of hanging the run; the scan answers in well under a millisecond.
  const each = (tag: string) => Array.from({ length: 15 }, (_, i) => `/* ${tag}${i} */\n`).join('');
  const src = `${each('c')}export const x = 1;\n${each('d')}`;
  const t = performance.now();
  assert.equal(isClientModule(src), false);
  assert.equal(isClientModule(`${each('c')}'use client';\n${each('d')}`), true);
  const ms = performance.now() - t;
  assert.ok(ms < 100, `isClientModule took ${ms.toFixed(0)} ms on 30 comments: it is backtracking again`);
});
