/**
 * the-floating-card-is-one-surface.test.ts — THE FLOATING NOTICE CARD IS ONE SURFACE, AND NEVER AN EMPTY ONE (owner
 * approved 3 Dec 2026, corpus `prototypes/floating_notice_card_2026-12-03/` § 1 and § 5).
 *
 * The update card was a white card with 18 px padding holding the live notice's own beige bordered panel — a box in a
 * box — and the white card was drawn even while the notice's code loaded and after Hide (an empty strip at the top).
 *
 *   1 · `NoticeLine flat` draws no panel: the live kind's border, tint and padding apply only when it is not flat;
 *   2 · both floating cards (the update card, the alerts question) wear the one card and draw their line flat;
 *   3 · the update card's surface is the notice's OWN wrapper (`InlineNotice className`), so nothing is drawn when the
 *       notice draws nothing; its floating place holds the notice and nothing else;
 *   4 · the card's own look: the frame's colour, radius and lift, padding 8 · 16, a hairline only in dark; no panel.
 *
 * SABOTAGE (each seen red, then restored): `flat ? '' :` dropped from NoticeLine (1 red) · `flat={!lift}` removed (2 red)
 * · the card put back as a `<div className={FLOATING_NOTICE_CARD}>` around `{notice}` (3 red).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const code = (rel: string) => stripComments(read(rel));
const NOTICES = code('app/_components/notices/notices.tsx');
const STALE = code('app/_components/stale-tab-notice.tsx');
const ASK = code('app/_components/notices/floating-ask.tsx');

test('1 · a flat NoticeLine draws no inner panel', () => {
  assert.match(NOTICES, /flat \? '' : live \? `rounded-md border px-4 py-2\.5 \$\{TONE\[entry\.tone \?\? 'info'\]\}` : 'py-2\.5',/, 'the live panel is drawn inside a floating card');
  assert.match(NOTICES, /!flat && !live && !last \? 'border-b border-ink\/10' : ''/, 'a flat line draws a rule under itself');
  assert.match(code('app/_components/notices/inline-notice.tsx'), /<NoticeLine entry=\{entry\} flat=\{flat\} \/>/);
});

test('2 · both floating cards wear the one card and draw their line flat', () => {
  assert.match(STALE, /const FLOATING_NOTICE_CARD = `\$\{card\.card\} \$\{motion\.drop\} pointer-events-auto w-full max-w-\[640px\]`;/);
  assert.doesNotMatch(STALE, /sn-frame/, 'the update card is the old 18 px frame again');
  assert.match(STALE, /className=\{lift \? undefined : FLOATING_NOTICE_CARD\}\s+flat=\{!lift\}/, 'the floating update card draws the live panel inside it');
  const ask = ASK.slice(ASK.indexOf('export default function FloatingAskCard('));
  assert.match(ask, /className=\{`\$\{card\.card\} \$\{card\.rise\} \$\{BY_ITS_OWN_WIDTH\}`\}/);
  assert.match(ask, /<NoticeLine[\s\S]{0,260}?\bflat\s*\/>/, 'the question draws a panel inside its card');
});

test('3 · never an empty card: the surface is the notice’s own wrapper; the place holds only the notice', () => {
  assert.doesNotMatch(STALE, /<div className=\{FLOATING_NOTICE_CARD\}>/, 'a card drawn around a notice that may draw nothing');
  assert.match(STALE, /className=\{FLOATING_NOTICE_PLACE\}[\s\S]{0,200}?>\s*\{notice\}\s*<\/div>/, 'the floating place holds more than the notice');
  const inline = code('app/_components/notices/inline-notice.tsx');
  assert.match(inline, /, rec, Date\.now\(\)\)\) return null;\s*const entry/, 'a closed notice still draws its wrapper');
  assert.match(inline, /<div className=\{className\} data-inline-notice="">/);
});

test('4 · the card: frame colour, radius and lift; 8 · 16; a hairline only in dark; tokens only', () => {
  const css = stripComments(read('app/_components/notices/floating-card.module.css'));
  const body = /\n\.card \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(body, /background: rgb\(var\(--sn-frame-bg\)\);/);
  assert.match(body, /border-radius: var\(--sn-frame-radius\);/);
  assert.match(body, /box-shadow: var\(--sn-frame-shadow\);/);
  assert.match(body, /padding: 8px 8px 8px 16px;/);
  assert.match(body, /border: 1px solid transparent;/);
  assert.match(css, /:global\(html\.dark\) \.card \{\s*background: rgb\(var\(--color-raised-2\)\);\s*border-color: rgb\(var\(--color-ink\) \/ 0\.14\);\s*\}/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/, 'a raw colour in the card');
});
