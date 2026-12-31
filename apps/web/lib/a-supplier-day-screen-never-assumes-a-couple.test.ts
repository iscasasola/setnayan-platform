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
/** Owner 30 Dec 2026, "Extend the hosts across the supplier dashboard": the whole dashboard, and the chat/quote cards a
 *  supplier works in. Event screens say "the hosts"; the shop's catalog (services, packages, offers, forms, shop) "the client". */
const DASHBOARD = join(ROOT, 'app/vendor-dashboard');
const SHARED = [
  'proposal-maker.tsx', 'chat-amendment-card.tsx', 'chat-appointment-card.tsx', 'chat/cards/negotiate-cards.tsx',
  'not-received-form.tsx', 'quote-shop-gifts.tsx', 'card-portfolio-section.tsx', 'chat-message-stream.tsx',
  'chat/cards/quote-receipt.tsx',
].map((p) => join(ROOT, 'app/_components', p)).concat(
  // The supplier's booking answers and booking-fee lines (walkthrough round 10, 30 Dec 2026).
  ['lib/lock-answer-notice.ts', 'lib/booking-fee-disclosure.ts'].map((p) => join(ROOT, p)),
);
/** A template slot token, not a sentence: the emcee script fills "the couple" with the event's names. */
const SLOT = /fillSlots\(/;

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

test('no supplier dashboard screen or supplier chat card says "the couple" or "this wedding"', () => {
  const said = [...tsxUnder(DASHBOARD), ...SHARED].flatMap((f) =>
    stripComments(readFileSync(f, 'utf8'))
      .split('\n')
      .filter((l) => /\b[Tt]he couple\b|\bthis wedding\b|\bon a wedding day\b/.test(l) && !SLOT.test(l))
      .map((l) => `${relative(ROOT, f)}: ${l.trim()}`),
  );
  assert.deepEqual(said, []);
});
