import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { giftPageAfterTheDay, type GiftPageContent } from './_lib/gift-cards';
import type { EventWords } from '../_lib/event-words';
import { stripComments } from '@/lib/strip-comments';

/**
 * NO "CHECK BACK SOON" AFTER THE DAY.
 *
 * Owner, 23 Dec 2026: *"yes to all"* — on `/[slug]/pabuya`, when a couple hasn't set up e-gifts, "Check back soon"
 * stays BEFORE the event; AFTER the event's day (Manila's calendar, `lib/manila-clock.ts`) the page says only that
 * they haven't set up e-gifts, with the link to visit their page. Nothing is coming after the day, so the page must
 * not promise it.
 *
 * MUTATION: drop the `afterTheDay` arm in `GiftPageBody`, or count the day on UTC's calendar → this fails.
 */

(globalThis as unknown as { React: unknown }).React = React;
const HERE = dirname(fileURLToPath(import.meta.url));

const text = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

function content(afterTheDay: boolean): GiftPageContent {
  return {
    eventId: 'e1',
    words: { twoPeople: true, theOrganizerPossessive: 'the couple’s', theOrganizer: 'the couple' } as unknown as EventWords,
    hostName: 'Maria & Jose',
    displayName: 'Maria & Jose',
    hostPossessive: 'Maria & Jose’s',
    message: null,
    registryHref: null,
    wishes: [],
    wishShape: 'rows',
    cards: [],
    identifiersWithheld: false,
    howToSend: null,
    reader: { eventId: 'e1', giverName: '', recognised: false } as unknown as GiftPageContent['reader'],
    afterTheDay,
  };
}

async function draw(afterTheDay: boolean, pageHref?: string): Promise<string> {
  const { GiftPageBody } = await import('./_components/gift-page-body');
  const { renderToStaticMarkup } = await import('react-dom/server');
  return renderToStaticMarkup(React.createElement(GiftPageBody, { content: content(afterTheDay), pageHref }));
}

test('before the day: "Check back soon", with the link to their page', async () => {
  const html = await draw(false, '/maria-and-jose');
  assert.match(text(html), /Maria & Jose haven[’']t set up e-gifts yet\. Check back soon — or visit their page in the meantime\./);
  assert.match(html, /data-gift-empty="before"/);
  assert.match(html, /<a [^>]*href="\/maria-and-jose"[^>]*>visit their page<\/a>/);
});

test('after the day: only that they haven\'t set up e-gifts, and the link — no "check back soon"', async () => {
  const html = await draw(true, '/maria-and-jose');
  const said = text(html);
  assert.match(said, /Maria & Jose haven[’']t set up e-gifts\. Visit their page\./);
  assert.doesNotMatch(said, /check back soon/i);
  assert.doesNotMatch(said, /set up e-gifts yet/);
  assert.match(html, /data-gift-empty="after"/);
  assert.match(html, /<a [^>]*href="\/maria-and-jose"[^>]*>Visit their page<\/a>/);
});

test('the Welcome page (no pageHref) says the same words without a link', async () => {
  const html = await draw(true);
  assert.match(text(html), /haven[’']t set up e-gifts\. Visit their page\./);
  assert.doesNotMatch(html, /<a [^>]*>Visit their page<\/a>/);
});

test('the day is counted on Manila\'s calendar', () => {
  // 23 Dec 16:30 UTC is already 24 Dec 00:30 in Manila: a 23 Dec event is over.
  assert.equal(giftPageAfterTheDay('2026-12-23', new Date('2026-12-23T16:30:00Z')), true);
  // 23 Dec 15:30 UTC is 23:30 in Manila: still the day itself — not after.
  assert.equal(giftPageAfterTheDay('2026-12-23', new Date('2026-12-23T15:30:00Z')), false);
  assert.equal(giftPageAfterTheDay('2026-12-24', new Date('2026-12-23T16:30:00Z')), false);
  // No date, or an unreadable one: the before-the-day words.
  assert.equal(giftPageAfterTheDay(null), false);
  assert.equal(giftPageAfterTheDay('soon'), false);
});

test('the page reads the event date and hands the loader it; the loader sets afterTheDay', () => {
  const page = stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8'));
  assert.match(page, /\.select\(\s*'[^']*\bevent_date\b[^']*'/);
  assert.match(page, /<GiftPageBody content=\{content\} pageHref=\{`\/\$\{slug\}`\} \/>/);
  const loader = stripComments(readFileSync(join(HERE, '_lib/gift-page.server.ts'), 'utf8'));
  assert.match(loader, /afterTheDay: giftPageAfterTheDay\(lastPossibleEventDay\(event\.event_date, event\.event_date_precision\)\)/);
});
