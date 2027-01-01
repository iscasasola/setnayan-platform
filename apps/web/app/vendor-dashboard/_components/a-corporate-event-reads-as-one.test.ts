/**
 * 🏢 THE CORPORATE WALK (31 Dec 2026): a new host from "Corporate" to the first booking. Each test is one thing that
 * read wrong there.
 *
 * Run (from apps/web): npx tsx --test app/vendor-dashboard/_components/a-corporate-event-reads-as-one.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { withArticle } from '@/lib/a-sample-says-what-it-is';
import { typeInASentence } from '@/lib/onboarding/asked-once';
import { stripComments } from '@/lib/strip-comments';
import { feeOrderDescriptionNow } from '@/lib/vendor-booking-fees';
import { typeNamesNobody, type EventLines } from '@/lib/supplier-event-lines';

(globalThis as { React?: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    // The guest count is drawn here, never saved: its server actions are not loaded.
    if (/^(\.\.\/)+(vendors\/)?actions$/.test(request)) return {};
    return load.call(this, request, ...rest);
  };
}
const { EventLinesBody } = require('./event-lines') as typeof import('./event-lines');
const { readChapterBook } = require('@/lib/schedule-chapters.server') as typeof import('@/lib/schedule-chapters.server');
const src = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('a type that is not a noun is said as one', () => {
  assert.deepEqual([typeInASentence('corporate', 'Corporate'), typeInASentence('travel', 'Travel'), typeInASentence('debut', 'Debut')], ['corporate event', 'trip', 'debut']);
  const flow = src('app/onboarding/[type]/_components/generic-onboarding.tsx');
  assert.match(flow, /const noun = typeInASentence\(eventType, label\);/);
  assert.doesNotMatch(flow, /label\.toLowerCase\(\)/, 'every sentence of the flow uses it');
});

const lines = (over: Partial<EventLines>): EventLines => ({
  eventId: 'e', threadId: null, stage: 'asking', read: true, type: 'Corporate', celebrant: null, location: null, date: null, pax: null,
  hosts: [], requested: [], alsoOffer: [], forYou: [], alsoBooked: [], firstEvent: null, ...over,
});
const drawn = (over: Partial<EventLines>) => renderToStaticMarkup(React.createElement(EventLinesBody, { lines: lines(over) }));

test('a shop is not told to wait for a celebrant nobody will name', () => {
  assert.doesNotMatch(drawn({ namesNobody: true }), /Celebrant/);
  assert.match(drawn({ namesNobody: true, celebrant: 'Ana Lab' }), /Celebrant[\s\S]*Ana Lab/, 'a name that was given is still shown');
  assert.match(drawn({ namesNobody: false }), /Celebrant[\s\S]*Not named yet/);
  assert.match(drawn({ namesNobody: true, read: false }), /Celebrant/, 'an unread event says it was not read');
  assert.deepEqual(['corporate', 'tournament', 'birthday', 'wake', 'anniversary', 'celebration', null].map(typeNamesNobody), [true, true, false, false, false, false, false]);
});

test('the first open of a Schedule shows the chapters it just made', async () => {
  const asked: boolean[] = [];
  const q: Record<string, unknown> = {};
  let signal = false;
  for (const k of ['select', 'eq', 'order']) q[k] = () => q;
  q.abortSignal = (s: unknown) => ((signal = s instanceof AbortSignal), q);
  q.then = (ok: (v: unknown) => unknown) => (asked.push(signal), ok({ data: [], error: null }));
  const db = { from: () => ((signal = false), q) } as never;
  await readChapterBook(db, 'e');
  await readChapterBook(db, 'e', { fresh: true });
  assert.deepEqual(asked, [false, true], 'only a request with its own signal is sent a second time in one render');
  assert.match(src('app/dashboard/[eventId]/schedule/page.tsx'), /scheduleBlocks !== blocks\s*\? await readChapterBook\(supabase, eventId, \{ fresh: true \}\)/);
});

test('a guest count nobody gave can be typed once a supplier is booked; one that was given stays', () => {
  const { GovernedFields } = require('../../dashboard/[eventId]/details/_components/governed-fields') as typeof import('../../dashboard/[eventId]/details/_components/governed-fields');
  const draw = (pax: number | null, only: ReadonlyArray<'venue' | 'pax'>, booked = 1) =>
    renderToStaticMarkup(
      React.createElement(GovernedFields, {
        eventId: 'e', confirmedVendorCount: booked, ceremony: null, secondaryCeremony: null, venue: 'garden', ceremonyVenue: null, pax, dateDisplay: null, dateValue: null, only,
      }),
    );
  const first = draw(null, ['pax']);
  assert.match(first, /data-field="pax"/, 'it can be opened');
  assert.doesNotMatch(first, /guest count (is|are) set/);
  assert.match(first, /A supplier is booked, so after you save it, a change goes through support\./);
  const given = draw(120, ['pax']);
  assert.match(given, /120 guests/);
  assert.match(given, /guest count is set, because a supplier is booked on it/);
  assert.doesNotMatch(given, /data-field=/);
  const both = draw(null, ['venue', 'pax']);
  assert.doesNotMatch(both, /data-field="venue"/, 'the other rows stay as they were');
  assert.doesNotMatch(both, /venue and guest count/);
  // The first one changes nothing for anybody: it is saved as typed, never through "Remove them now" over a booking.
  const code = src('app/dashboard/[eventId]/details/_components/governed-fields.tsx');
  assert.match(code, /only=\{\['pax'\]\} proposal=\{null\} embedded=\{false\} firstCount \/>/);
  assert.match(code, /if \(savesAsTyped \|\| !hasConflictPreview\(field\)\) \{/);
});

test('a type that starts with a vowel is "an"', () => {
  assert.deepEqual([withArticle('open house'), withArticle('anniversary'), withArticle(typeInASentence('corporate', 'Corporate'))], ['an open house', 'an anniversary', 'a corporate event']);
  const flow = src('app/onboarding/[type]/_components/generic-onboarding.tsx');
  assert.equal(flow.split('You already have {withArticle(noun)} in planning').length - 1, 3);
  assert.doesNotMatch(flow, /\ba \{noun\}/);
  assert.match(src('app/dashboard/(account)/create-event/_components/event-type-picker.tsx'), /Planning for \{withArticle\(typeInASentence\(selected\.key, selected\.label\)\)\} usually/);
});

test('the list of fees says "up for verification" only where a payment was sent', () => {
  const stored = 'Setnayan booking fee (5%) — up for verification, confirmation within 24 hrs';
  assert.equal(feeOrderDescriptionNow(stored, 'submitted', { nothingSent: true }), 'Setnayan booking fee (5%)');
  assert.equal(feeOrderDescriptionNow(stored, 'submitted', { nothingSent: false }), stored);
  const list = src('app/vendor-dashboard/booking-fees/booking-fees-body.tsx');
  assert.match(list, /title="Due" tone="warn" orders=\{toPay\} sent=\{sent\} unpaid \/>/);
  assert.equal(list.match(/ unpaid \/>/g)?.length, 1, 'only "Due": a bill being checked keeps the line');
});
