/**
 * 👆 EVERY PRESS ON THE EVENT HUB'S BAR, AND ITS ×, ANSWERS AT THE PRESS (live, Admin › Problems, Dec 2026, the event's
 * public page: "Home / Story / Details button — tapped again and again", "Me button — tap did nothing", "Close — back to
 * … button — tapped again and again").
 *
 *  1 · a jump mark whose section is drawn is moved to in the press (not left to the browser's fragment navigation,
 *      which stays still when the address already ends in that mark), and a mark on a page not showing is left to the
 *      hub shell, which opens that page;
 *  2 · a press with nothing to move (already there) still answers — the icon's nod, `data-here` for the moment;
 *  3 · the hub shell leaves alone a press the bar already answered;
 *  4 · the × turns into a spinner at its press, a second press is the same load, and its server HTML is unchanged.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { stripComments } from '@/lib/strip-comments';

// The components are compiled with the classic JSX runtime here (tsx), as the guest-page render tests do.
(globalThis as unknown as { React: unknown }).React = React;

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const BAR = () => read('app/[slug]/_components/site-menu-bar.tsx');

test('1 · a drawn jump mark is moved to in the press; a mark on another page is the shell’s', () => {
  const bar = BAR();
  assert.match(
    bar,
    /const target = isJumpMarkHref\(slot\.href\) \? document\.getElementById\(slot\.href\.slice\(1\)\) : null;\s*if \(target && target\.getClientRects\(\)\.length > 0\) \{\s*e\.preventDefault\(\);\s*target\.scrollIntoView\(\{ block: 'start' \}\);\s*if \(window\.location\.hash !== slot\.href\) window\.history\.pushState\(null, '', slot\.href\);\s*\}/,
  );
  // Both forms of the bar press through it — the phone's bar and the desktop rail (the camera leaves the page).
  assert.equal((bar.match(/onClick=\{\(e\) => press\(e, slot\)\}/g) ?? []).length, 1);
  assert.equal((bar.match(/onClick=\{isCamera \? undefined : \(e\) => press\(e, slot\)\}/g) ?? []).length, 1);
  assert.doesNotMatch(bar, /onClick=\{\(\) => pinMark\(slot\.key\)\}/);
});

test('2 · a press with nothing to move still answers', () => {
  const bar = BAR();
  assert.match(
    bar,
    /const was = \{ y: window\.scrollY, href: window\.location\.href \};[\s\S]{0,700}requestAnimationFrame\(\(\) =>\s*requestAnimationFrame\(\(\) => \{\s*if \(Math\.abs\(window\.scrollY - was\.y\) < 1 && window\.location\.href === was\.href\) nodHere\(item\);/,
  );
  assert.match(bar, /function nodHere\(item: HTMLElement\) \{\s*item\.setAttribute\('data-here', ''\);/);
  assert.match(bar, /prefers-reduced-motion: reduce/);
});

test('3 · the hub shell leaves a press the bar answered alone', () => {
  assert.match(read('app/[slug]/_components/hub/hub-shell.tsx'), /const onClick = \(e: MouseEvent\) => \{\s*if \(e\.defaultPrevented/);
});

test('4 · the × answers at its press, and its server HTML is the link it always was', async () => {
  const src = read('app/[slug]/_components/hub-exit-link.tsx');
  assert.match(src, /if \(leaving\) \{\s*e\.preventDefault\(\);\s*return;\s*\}\s*setLeaving\(true\);/);
  assert.match(src, /\{leaving \? \(\s*<Loader2 aria-hidden className="h-5 w-5 animate-spin"/);
  assert.match(src, /if \(e\.persisted\) setLeaving\(false\);/);
  assert.match(read('app/[slug]/_components/invitation-shell.tsx'), /\{exitHref \? <HubExitLink href=\{exitHref\} \/> : null\}/);
  const { HubExitLink } = await import('./hub-exit-link');
  assert.equal(
    renderToStaticMarkup(h(HubExitLink, { href: '/' })),
    '<a data-hub-exit="" href="/" aria-label="Close — back to Setnayan" class="-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5 hover:text-ink">' +
      renderToStaticMarkup(h((await import('lucide-react')).X, { 'aria-hidden': true, className: 'h-5 w-5', strokeWidth: 2 })) +
      '</a>',
  );
});
