/**
 * 👑 THE HOST'S BAR IS NEVER SHORTER THAN THEIR GUEST'S (owner 15 Dec 2026). Asked "which one has the wrong Event Hub —
 * the host's or what the guest sees? The guest sees more bottom navigation options", and told the two bars are built by
 * two calls with different rules, the owner said: "fix it".
 *
 * So on every stage, with Papic open or closed and early shooting on or off, every tab an invited guest has, the couple
 * has too (their last tab says Manage, the same `me` key). Where the couple's page draws no Memories section of its own
 * (before the day, or a day with no wall drawn), their Memories leaves for their own album — never a mark to nowhere.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveSiteNav, type NavInput, type NavPhase, type NavSlot } from './site-nav';
import { STAGE_BAR } from './stage-bar';
import type { LifecyclePhase } from '@/lib/invitation-widgets';

/** Which moment each stage is (the same map the sibling guards use). */
const STAGE_PHASE: Record<LifecyclePhase, NavPhase> = {
  save_the_date: 'before',
  rsvp: 'before',
  event: 'day',
  editorial: 'after',
};

const STAGES = Object.keys(STAGE_PHASE) as LifecyclePhase[];
const ALBUM = '/dashboard/E/memories';

const bar = (stage: LifecyclePhase, over: Partial<NavInput>): NavSlot[] =>
  resolveSiteNav({
    viewer: { kind: 'guest' },
    phase: STAGE_PHASE[stage],
    hostAllowsCamera: true,
    anyChapterPublic: false,
    hasStory: true,
    hasDetails: true,
    liveBroadcast: false,
    postEvent: { film: true, suppliers: true },
    stageSlots: STAGE_BAR[stage].slots,
    ...over,
  });
const keys = (s: NavSlot[]) => s.map((x) => x.key);

test('on every stage and Papic state, the couple has every tab the guest has', () => {
  for (const stage of STAGES) {
    for (const hostAllowsCamera of [true, false]) {
      for (const earlyOwnShots of [true, false]) {
        for (const memoriesHasPhotos of [true, false, null]) {
          const guest = bar(stage, {
            hostAllowsCamera,
            earlyOwnShots: earlyOwnShots && hostAllowsCamera,
            memoriesHasPhotos,
            destinations: { camera: hostAllowsCamera ? '/papic/guest?from=e' : null },
          });
          const couple = bar(stage, {
            viewer: { kind: 'couple' },
            hostAllowsCamera,
            memoriesHasPhotos,
            galleryDrawn: STAGE_PHASE[stage] === 'day' ? false : undefined,
            destinations: { camera: hostAllowsCamera ? '/papic/guest?from=e' : null, memories: ALBUM },
          });
          const missing = keys(guest).filter((k) => !keys(couple).includes(k));
          assert.deepEqual(
            missing,
            [],
            `${stage} · camera ${hostAllowsCamera} · early ${earlyOwnShots} · photos ${String(memoriesHasPhotos)}: the guest has ${missing.join(', ')} and the host does not (guest ${keys(guest).join(' · ')} / host ${keys(couple).join(' · ')})`,
          );
          assert.equal(couple.at(-1)?.key, 'me', `${stage}: Manage was pushed off the end`);
        }
      }
    }
  }
});

test("the couple's Memories leaves for their own album where their page draws none", () => {
  const before = bar('save_the_date', { viewer: { kind: 'couple' }, destinations: { camera: '/papic/guest?from=e', memories: ALBUM } });
  assert.equal(before.find((s) => s.key === 'gallery')?.href, ALBUM, 'before the day: not the album');
  const dayNoWall = bar('event', { viewer: { kind: 'couple' }, galleryDrawn: false, destinations: { camera: '/papic/guest?from=e', memories: ALBUM } });
  assert.equal(dayNoWall.find((s) => s.key === 'gallery')?.href, ALBUM, 'a day with no wall drawn: not the album');
  const dayWall = bar('event', { viewer: { kind: 'couple' }, destinations: { camera: '/papic/guest?from=e', memories: ALBUM } });
  assert.notEqual(dayWall.find((s) => s.key === 'gallery')?.href, ALBUM, 'a day with the wall drawn: the tab must open the wall');
  // A stranger and the Maker's canvas guest never get the album.
  assert.ok(!keys(bar('event', { viewer: { kind: 'public' }, destinations: { memories: ALBUM } })).includes('gallery'));
});

test('the page hands the album to the couple only, and says on the day whether the wall is drawn', () => {
  const body = readFileSync(join(process.cwd(), 'app/[slug]/_components/site-body.tsx'), 'utf8');
  assert.match(body, /memories: ownerCapability && !isEditorCanvas \? routes\.dashboard\.memories\(event\.event_id\) : null,/);
  assert.match(
    body,
    /: ownerCapability && !isEditorCanvas && dayOfPhase === 'live'\s*\? Boolean\(insideAllowed && plan\.liveMediaVisible && \(liveWall \|\| liveWallUnreadable\)\)/,
    "the couple's day Memories no longer follows the wall's own three facts",
  );
});

/**
 * 👑 THE DAY'S DETAILS TAB (owner 26 Dec 2026, "yes fix the Details gap"). On The Day the guest's Details tab is drawn
 * when their Welcome has anything in it (`hasWelcome`, `welcomePartsOnTheDay`). The host's page used the stranger's
 * fence for it — public reminders only, no walking order, no venue — so a Day whose Details held a "guests only"
 * reminder, the walk or the venue gave the guest a Details tab and the host none. The host now reads them as a guest
 * does; only the guest's own look (a role to dress by) stays a guest's.
 */
test("on The Day the host's Welcome carries the guest's reminders, walking order and venue", () => {
  const body = readFileSync(join(process.cwd(), 'app/[slug]/_components/site-body.tsx'), 'utf8');
  const host = body.slice(body.indexOf('const hostReadsOwnDay'), body.indexOf('const anonBar = resolveSiteNav'));
  assert.ok(host.length > 0, 'the host tree no longer names hostReadsOwnDay before its bar');
  assert.match(host, /const hostReadsOwnDay = viewerIsHost && !isEditorCanvas;/);
  assert.match(host, /remindersOn: dayWelcomeFacts\.remindersOn && \(hostReadsOwnDay \|\| dayRemindersPublic\),/, 'the host is fenced like a stranger from their own reminders');
  assert.match(host, /march: hostReadsOwnDay && pageStage === 'event' && entourageShownOn\(pageStage\) && entourage\.length > 0,/, "the walking order left the host's Details");
  assert.match(host, /venue: hostReadsOwnDay && pageStage === 'event' && dayVenues\.length > 0 && !hostVenueSceneOnDetails,/, "the venue left the host's Details");
  // What makes the tab is drawn on it: the walk and the venue reach the host's Welcome, and the walk is drawn once.
  assert.match(body, /march=\{hostMarchOnWelcome \? <>\{blockMark\('entourage'\)\}\{parentsBlock\(\)\}\{entourageShownOn\(pageStage\) \? <EntourageSection groups=\{entourage\} id="site-entourage"/, "the host's Welcome no longer draws the walk it counts");
  assert.match(body, /\{hostMarchOnWelcome \? null : group\(at\('f:entourage', scenesTab\)/, 'the walk is drawn twice on the host page');
  const hostWelcome = body.slice(body.indexOf('march={hostMarchOnWelcome'), body.indexOf("{makerDayStandIns('before')}"));
  assert.match(hostWelcome, /venue=\{<DayDirections venues=\{dayVenues\} \/>\}/, "the host's Welcome no longer draws the venue it counts");
});
