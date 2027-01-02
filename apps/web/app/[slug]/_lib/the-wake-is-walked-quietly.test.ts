import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GENERIC_PROFILE, WAKE_PROFILE } from '@/lib/event-type-profile';
import { guestGateWords, seatGateWords } from '@/lib/papic-guest-gate-words';
import { JoinShell } from '@/app/join/[eventId]/_components/join-shell';
import { RsvpChapterList } from '../_components/rsvp-chapters';
import { eventWordsFromProfile } from './event-words';

/**
 * 🕊 A WAKE WALKED AS A GUEST (2 Jan 2027). The event's name is the person who died, so "You're invited · Benigno Santos",
 * "Thanks for shooting at Benigno Santos", "everyone coming to Benigno Santos" and "See you soon." were all said at a wake.
 */
(globalThis as { React?: typeof React }).React = React;
const src = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const wake = eventWordsFromProfile(WAKE_PROFILE).solemn;
const other = eventWordsFromProfile(GENERIC_PROFILE).solemn;

test('the join door and the reply card invite nobody to a wake, and everybody else as before', () => {
  assert.ok(wake && !other);
  const door = (solemn: boolean) =>
    renderToStaticMarkup(React.createElement(JoinShell, { event: { display_name: 'Benigno Santos', event_date: null, event_date_precision: null, venue_name: null, solemn } } as unknown as React.ComponentProps<typeof JoinShell>));
  assert.doesNotMatch(door(wake), /invited/i);
  assert.match(door(other), /invited/i);
  const chapters = [{ block_id: 'm', label: 'Funeral mass' }] as unknown as React.ComponentProps<typeof RsvpChapterList>['chapters'];
  const list = (solemn: boolean) => renderToStaticMarkup(React.createElement(RsvpChapterList, { chapters, answers: new Map(), solemn }));
  assert.doesNotMatch(list(wake), /invited/i);
  assert.match(list(wake), /The Funeral mass/);
  assert.match(list(other), /You’re invited to the Funeral mass/);
});

test('a closed camera thanks the guest and never says "shooting at" a name', () => {
  for (const w of [guestGateWords('closed', '2027-01-01', 'Benigno Santos'), seatGateWords('closed', null, 'Benigno Santos'), seatGateWords('not_started', '2027-01-01', 'Benigno Santos')]) {
    assert.doesNotMatch(w.sub, /shoot/i);
  }
  assert.match(guestGateWords('closed', '2027-01-01', 'X').sub, /^Thank you for your photos/);
});

test('every page that says it asks whether this is a wake', () => {
  assert.equal(src('app/[slug]/invite/reply/page.tsx').match(/\.solemn \? null : 'You’re invited'/g)?.length, 2, 'the page and its loading door');
  assert.match(src('app/[slug]/page.tsx'), /words\.solemn \? '' : "You're invited — "/, 'the link preview');
  assert.match(src('app/join/[eventId]/_components/join-flow.tsx'), /solemn: w\.solemn,/);
  assert.equal(src('app/[slug]/find-seat/page.tsx').match(/dayOver=\{words\.solemn \|\| /g)?.length, 2);
  assert.match(src('app/[slug]/_components/private-landing.tsx'), /closingDayOver=\{words\.solemn\}/, 'the private page');
  assert.match(src('app/[slug]/everyone/page.tsx'), /'For invited guests: everyone who is coming\.'/);
  const camera = src('app/papic/guest/_components/papic-guest-capture.tsx');
  assert.match(camera, /solemn \? 'Your camera is all used up\.'/);
  assert.match(camera, /solemn \? 'Thank you for your photos\. The family will keep them\.'/);
  assert.match(src('app/papic/guest/page.tsx'), /solemn=\{storyWords\.solemn\}/);
});
