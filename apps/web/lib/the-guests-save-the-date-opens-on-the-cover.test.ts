/**
 * 🏛 THE GUEST'S SAVE THE DATE OPENS ON THE COVER — owner 1 Dec 2026, "Build all" on the walkthrough 5 drawing
 * (specs `prototypes/walkthrough5_two_drawings_2026-12-01.html`, section 1). Live on /ana-miguel an invited guest met
 * their own fourteen selfies first, an "Account" button, and no names, cover or date; a stranger with the same link got
 * the cover. The drawing, in order: the cover (monogram, names, date, the stage "Save the date") → the countdown with
 * "Your invitation and RSVP come here" → the guest's shots as ONE row with "See all 14".
 *
 * Drawn on THE REAL PAGE (`SiteBody`, through `lib/site-body-fixture-render.ts`) for the fixture invitation on its Save
 * the Date, as a guest whose early shooting is on and who has taken 14 shots:
 *   (1) the cover's names come first, then the countdown, then "Your shots" — in that order in the HTML;
 *   (2) the cover says the stage ("Save the date") and the countdown says what comes next;
 *   (3) the shots are one row of four with "See all 14" — not a grid of fourteen;
 *   (4) a stranger's Save the Date is not told about an invitation it does not hold, and the Invitation stage's cover
 *       keeps its RSVP button and gets no stage pill (nothing else moved);
 *   (5) the guest's corner draws no "Account" button (source: `guest-hub-bar.tsx`);
 *   (6) ONE countdown on the guest's Save the Date (controller review of #8614): the plain Save the Date view under the
 *       scenes drew its own "Until we say" a second time — the one kept is the scene under the cover, with its line.
 *
 * SABOTAGE (each seen RED, then restored): `guestCoverDrawn` back to `plan.body === 'normal'` (1 fails: no names) ·
 * the before-the-day `galleryPart()` mount moved back above the scenes (1 fails: shots before the countdown) · `strip`
 * dropped from the early mount (3 fails: fourteen tiles) · the Account link restored (5 fails) · the guest's
 * `phasedBody(…)` no longer told its Countdown scene is drawn (6 fails: two countdowns).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderSiteBodyFixture } from '@/lib/site-body-fixture-render';
import { fixtureStranger, siteBodyFixtureProps, FIXTURE_WORDS } from '@/lib/site-body-fixture';
import { stripComments } from '@/lib/strip-comments';

const SHOTS = 14;

function earlyGuest() {
  const base = siteBodyFixtureProps();
  if (base.identity.kind !== 'guest') throw new Error('the fixture identity is no longer a guest');
  const shots = Array.from({ length: SHOTS }, (_, i) => ({ id: `shot-${i}`, url: `https://cdn.test/shot-${i}.jpg`, capturedAt: null, sourceTable: 'papic_guest_captures' as const, wall: 'off' as const }));
  return { ...base.identity, earlyOwnShots: true, guestOwnShots: { shots, total: SHOTS } };
}

const text = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&rsquo;|&lsquo;/g, "'")
    .replace(/\s+/g, ' ');

test('(1)(2)(3) the guest’s Save the Date: cover → countdown with what comes next → one row of shots', async () => {
  const html = await renderSiteBodyFixture({ identity: earlyGuest(), lifecyclePhase: 'save_the_date' });
  const words = text(html);

  const names = words.indexOf(FIXTURE_WORDS.dateWords);
  const countdown = words.indexOf('Until we say');
  const shots = words.indexOf('Your shots');
  assert.ok(names >= 0, 'the guest’s Save the Date draws no cover (no date under the names)');
  assert.ok(countdown > names, 'the countdown is not after the cover');
  assert.ok(shots > countdown, 'the guest’s shots come before the countdown again');

  assert.match(html, /data-cover-stage=""[^>]*>\s*Save the date\s*</, 'the cover does not say the stage');
  assert.match(html, /data-countdown-foot=""[^>]*>Your invitation and RSVP come here</, 'the countdown does not say what comes next');

  const section = html.slice(html.indexOf('data-your-shots=""'));
  const row = section.slice(0, section.indexOf('</ul>'));
  assert.match(row, /data-your-shots-row=""/, 'the shots are not the one-row strip');
  assert.equal((row.match(/<li /g) ?? []).length, 4, 'the row is not four shots');
  assert.match(section, /data-your-shots-all=""[^>]*>See all 14</, 'no "See all 14"');
});

test('(4) nothing else moved: the stranger is told of no invitation; the Invitation keeps its RSVP button and no stage pill', async () => {
  const stranger = await renderSiteBodyFixture({ identity: fixtureStranger(), lifecyclePhase: 'save_the_date' });
  assert.doesNotMatch(stranger, /data-countdown-foot/, 'a stranger is told an invitation comes to them');
  assert.doesNotMatch(stranger, /data-cover-stage/, 'the stranger’s cover changed');

  const invitation = await renderSiteBodyFixture({ identity: earlyGuest(), lifecyclePhase: 'rsvp' });
  assert.match(invitation, /data-cover-rsvp/, 'the Invitation’s cover lost its RSVP button');
  assert.doesNotMatch(invitation, /data-cover-stage/, 'the Invitation’s cover carries the Save the Date pill');
  assert.doesNotMatch(invitation, /data-countdown-foot/, 'the Invitation says its RSVP is still to come');
});

test('(5) a guest’s corner draws no Account button', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app', '[slug]', '_components', 'guest-hub-bar.tsx'), 'utf8'));
  assert.doesNotMatch(src, /\/dashboard\/profile/, 'the guest bar links to an account profile again');
  assert.doesNotMatch(src, />\s*Account\s*</, 'the guest bar draws an "Account" button again');
  assert.doesNotMatch(src, /\bhasAccount\b/, 'the guest bar takes an account prop again');
});

test('(6) the guest’s Save the Date draws ONE countdown — the scene under the cover, with what comes next', async () => {
  const words = text(await renderSiteBodyFixture({ identity: earlyGuest(), lifecyclePhase: 'save_the_date' }));
  assert.equal(words.split('Until we say').length - 1, 1, 'the guest sees the same countdown twice on one scroll');
  const html = await renderSiteBodyFixture({ identity: earlyGuest(), lifecyclePhase: 'save_the_date' });
  const kept = html.indexOf('Until we say');
  assert.ok(kept >= 0 && html.indexOf('data-countdown-foot', kept) > kept, 'the countdown kept is not the one with "Your invitation and RSVP come here"');
});
