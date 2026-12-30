/**
 * 🧾 THE SUPPLIER SIDE SAYS "CLIENTS" (owner 30 Dec 2026: "Say Clients Everywhere", marketing included). A shop's
 * customers in general are "clients" — "Clients see this price as “from”", "when a client books you". A booking's own
 * people stay "the hosts" (#9682). Here: the supplier dashboard, the supplier sign-up and claim pages, For suppliers,
 * the supplier help, and the supplier-only cards and lines. Code names (`couple`, `couple_id`, a `data-` mark) and
 * comments are not read.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const ROOT = join(__dirname, '..');
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) && !/\.test\.|lab/.test(n) ? [p] : [];
  });
const FILES = [
  ...['app/vendor-dashboard', 'app/for-suppliers', 'app/vendor', 'app/vendor-invite', 'app/open-shop'].flatMap((d) => walk(join(ROOT, d))),
  ...['proposal-maker.tsx', 'chat-amendment-card.tsx', 'chat-appointment-card.tsx', 'chat/cards/negotiate-cards.tsx', 'not-received-form.tsx', 'quote-shop-gifts.tsx', 'card-portfolio-section.tsx', 'chat/cards/quote-receipt.tsx', 'home/vendor-benefits.ts'].map((p) => join(ROOT, 'app/_components', p)),
  ...['supplier-onboarding.ts', 'commission-promise.ts', 'booking-fee-disclosure.ts', 'lock-answer-notice.ts', 'feature-pages/suppliers-a.ts', 'feature-pages/suppliers-b.ts', 'help/supplier-1.ts', 'help/supplier-2.ts', 'help/supplier-cuts.ts', 'help/supplier-first-steps.ts'].map((p) => join(ROOT, 'lib', p)),
];
/** "couples", "Couples", "a couple" (not "a couple of") — said as words, in text. */
const WORD = /(?<![-_.$\w])(Couples|couples|[Aa] couple(?! of\b))(?![-_\w])/;

test('no supplier-side line calls a shop\'s customers "couples"', () => {
  const hits: string[] = [];
  for (const f of FILES) {
    stripComments(readFileSync(f, 'utf8')).split('\n').forEach((line, i) => {
      if (/console\.|data-[a-z-]*couples|^\s*import |\bcouples: /.test(line)) return;
      if (WORD.test(line)) hits.push(`${f.replace(ROOT + '/', '')}:${i + 1}: ${line.trim().slice(0, 120)}`);
    });
  }
  assert.deepEqual(hits, []);
});
