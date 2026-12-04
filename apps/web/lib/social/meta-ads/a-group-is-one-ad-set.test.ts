/**
 * A GROUP IS ONE AD SET — owner 2026-12-01: five sign-up ads had to be made by hand
 * in Ads Manager because this tool built a campaign + ad set PER AD, and at ₱100/day
 * each an ad set never leaves Meta's learning phase (~50 results / ad set / 7 days).
 *
 * Done = an admin can make a Suppliers group with 3 ads (a carousel, a video, a photo),
 * each with 2+ text versions, under ONE ad set and ONE daily amount, refused by the
 * monthly cap when over. Every Meta call here goes to a recorder: nothing real, nothing
 * spends, and everything is asserted PAUSED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GraphCall } from '@/lib/social/facebook-multi-photo';
import { buildGroup, createUnitCreative, readVideo, uploadVideo } from './graph';
import { AD_MEDIA_ROOT, groupProblem, groupUnits, isAdMediaKey, metaAdsFor, parseGroupAds, videoRatioOf, type GroupAd } from './group';
import { budgetFor, capVerdict, committed, type AdMoneyRow } from './money';
import { ADMIN_ONLY_UPLOAD_ROOTS, isAdminOnlyUploadPrefix } from '@/lib/upload-prefix-tenancy';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => fs.readFileSync(path.resolve(here, rel), 'utf8');

function recorder(reply: (method: string, p: string) => Record<string, unknown> = () => ({})) {
  const calls: Array<{ method: string; path: string; params: Record<string, string> }> = [];
  let n = 0;
  const call: GraphCall = async (method, p, params) => {
    calls.push({ method, path: p, params });
    n += 1;
    return { ok: true, body: { id: `id${n}`, ...reply(method, p) } };
  };
  return { calls, call };
}

const audience = { locations: [{ key: 'R1', name: 'Metro Manila', type: 'region' as const }], age_min: 21, age_max: 55, interests: [] };
const key = (n: string) => `ad-media/00000000-0000-4000-8000-000000000000/${n}.jpg`;

/** The owner's done case: a Suppliers group of a carousel, a video and a photo, two texts each. */
const SUPPLIERS: unknown[] = [
  {
    name: 'Open your shop',
    format: 'carousel',
    texts: ['List your services free.', 'Couples are looking for you.'],
    headlines: [],
    link: 'https://setnayan.com/open-shop',
    cards: [
      { media_key: key('c1'), link: 'https://setnayan.com/open-shop', headline: 'Free to list' },
      { media_key: key('c2'), link: 'https://setnayan.com/open-shop', headline: 'Get booked' },
      { media_key: key('c3'), link: 'https://setnayan.com/open-shop', headline: 'Get paid direct' },
    ],
  },
  {
    name: 'Supplier story',
    format: 'video',
    texts: ['Watch how it works.', 'One minute to your first booking.'],
    headlines: ['Sell on Setnayan', 'Your shop, free'],
    link: 'https://setnayan.com/for-suppliers',
    videos: [{ ratio: '4x5', media_key: 'ad-media/00000000-0000-4000-8000-000000000000/v.mp4' }],
  },
  {
    name: 'Photo',
    format: 'image',
    texts: ['Text A', 'Text B'],
    headlines: ['Headline A', 'Headline B'],
    link: 'https://setnayan.com/open-shop',
    media_key: key('p'),
  },
];

const resolve = (k: string | undefined) => (k ? `https://media.example/${k}` : null);
const readyVideos = { 'g2-4x5': { videoId: 'v1', thumbnailUrl: 'https://thumb.example/v1.jpg' } };

test('the owner’s Suppliers group is valid: 3 ads, a carousel, a video and a photo, 2+ texts each', () => {
  const ads = parseGroupAds(SUPPLIERS);
  assert.equal(ads.length, 3);
  assert.deepEqual(ads.map((a) => a.format), ['carousel', 'video', 'image']);
  assert.ok(ads.every((a) => a.texts.length >= 2));
  assert.equal(groupProblem(ads), null);
});

test('the whole group is built as ONE ad set — every ad points at it, everything PAUSED, a lifetime budget', async () => {
  const ads = parseGroupAds(SUPPLIERS);
  const plan = groupUnits(ads, 'ad-abc12345', readyVideos, resolve);
  assert.ok(plan.ok);
  const { calls, call } = recorder();
  const built = await buildGroup(call, 'act_123456', {
    name: 'Setnayan ad-abc12345',
    campaignId: 'c1',
    goal: 'traffic',
    audience,
    pageId: 'p1',
    netPhp: 700,
    startsAt: new Date('2026-12-02T00:00:00Z'),
    endsAt: new Date('2026-12-09T00:00:00Z'),
    units: plan.units,
  });
  assert.ok(built.ok);
  const adSets = calls.filter((c) => c.path.endsWith('/adsets'));
  const adsMade = calls.filter((c) => c.path.endsWith('/ads'));
  assert.equal(adSets.length, 1, 'exactly one ad set for the group');
  assert.equal(adSets[0]!.params.campaign_id, 'c1');
  assert.equal(adSets[0]!.params.lifetime_budget, '70000');
  assert.equal(adSets[0]!.params.daily_budget, undefined, 'never a daily budget: Meta may overspend those');
  // carousel × 2 texts + video × 1 file + photo × 1 = 4 ads, all in the one ad set.
  assert.equal(adsMade.length, 4);
  assert.ok(adsMade.every((a) => a.params.adset_id === built.adSetId));
  for (const c of [...adSets, ...adsMade]) assert.equal(c.params.status, 'PAUSED');
  assert.equal(calls.filter((c) => c.params.status === 'ACTIVE').length, 0);
});

test('two or more texts go out as Meta’s text options on one ad (photo and video)', async () => {
  const ads = parseGroupAds(SUPPLIERS);
  const plan = groupUnits(ads, 'ad-abc12345', readyVideos, resolve);
  assert.ok(plan.ok);
  const { calls, call } = recorder();
  for (const u of plan.units.filter((x) => x.kind !== 'carousel')) await createUnitCreative(call, 'act_1', { name: u.name, pageId: 'p1', unit: u });
  assert.equal(calls.length, 2);
  for (const c of calls) {
    const feed = JSON.parse(c.params.asset_feed_spec!);
    assert.equal(feed.optimization_type, 'DEGREES_OF_FREEDOM');
    assert.equal(feed.bodies.length, 2);
    assert.equal(feed.titles.length, 2);
    assert.match(feed.link_urls[0].website_url, /utm_campaign=ad-abc12345/);
    assert.equal(JSON.parse(c.params.object_story_spec!).page_id, 'p1');
  }
  const [video, photo] = calls.map((c) => JSON.parse(c.params.asset_feed_spec!));
  assert.deepEqual(video.ad_formats, ['SINGLE_VIDEO']);
  assert.equal(video.videos[0].video_id, 'v1');
  assert.deepEqual(photo.ad_formats, ['SINGLE_IMAGE']);
  assert.equal(photo.images[0].url, resolve(key('p')));
});

test('one text and one headline stay a plain post (no text options needed)', async () => {
  const [ad] = parseGroupAds([{ name: 'x', format: 'image', texts: ['Only'], headlines: ['One'], link: 'https://setnayan.com/', media_key: key('p') }]);
  const plan = groupUnits([ad!], 'ad-x', {}, resolve);
  assert.ok(plan.ok);
  const { calls, call } = recorder();
  await createUnitCreative(call, 'act_1', { name: 'x', pageId: 'p1', unit: plan.units[0]! });
  assert.equal(calls[0]!.params.asset_feed_spec, undefined);
  const story = JSON.parse(calls[0]!.params.object_story_spec!);
  assert.equal(story.link_data.message, 'Only');
  assert.equal(story.link_data.name, 'One');
});

test('a carousel carries its 3–5 cards, and each of its texts is its own ad in the same ad set', async () => {
  const ads = parseGroupAds(SUPPLIERS);
  const plan = groupUnits(ads, 'ad-abc12345', readyVideos, resolve);
  assert.ok(plan.ok);
  const carousels = plan.units.filter((u) => u.kind === 'carousel');
  assert.equal(carousels.length, 2);
  const { calls, call } = recorder();
  await createUnitCreative(call, 'act_1', { name: 'c', pageId: 'p1', unit: carousels[0]! });
  const linkData = JSON.parse(calls[0]!.params.object_story_spec!).link_data;
  assert.equal(linkData.child_attachments.length, 3);
  assert.equal(linkData.child_attachments[0].name, 'Free to list');
  assert.match(linkData.child_attachments[0].link, /utm_campaign=ad-abc12345/);
  assert.equal(linkData.message, 'List your services free.');
});

test('a video with both a 4:5 and a 9:16 file is two ads; a video not ready on Facebook builds nothing', () => {
  const [ad] = parseGroupAds([
    {
      name: 'v',
      format: 'video',
      texts: ['t'],
      headlines: [],
      link: 'https://setnayan.com/',
      videos: [
        { ratio: '4x5', media_key: 'ad-media/x/a.mp4' },
        { ratio: '9x16', media_key: 'ad-media/x/b.mp4' },
      ],
    },
  ]);
  assert.equal(metaAdsFor(ad!), 2);
  const both = groupUnits([ad!], 'ad-x', { 'g1-4x5': { videoId: '1', thumbnailUrl: 'https://t/1' }, 'g1-9x16': { videoId: '2', thumbnailUrl: 'https://t/2' } }, resolve);
  assert.ok(both.ok);
  assert.equal(both.units.length, 2);
  const waiting = groupUnits([ad!], 'ad-x', { 'g1-4x5': { videoId: '1', thumbnailUrl: 'https://t/1' } }, resolve);
  assert.equal(waiting.ok, false);
});

test('a video is handed to Meta by URL and its readiness is read back', async () => {
  const { calls, call } = recorder((m) => (m === 'GET' ? { status: { video_status: 'processing' } } : {}));
  const up = await uploadVideo(call, 'act_1', { name: 'v', fileUrl: 'https://media.example/v.mp4' });
  assert.ok(up.ok);
  assert.equal(calls[0]!.path, '/act_1/advideos');
  assert.equal(calls[0]!.params.file_url, 'https://media.example/v.mp4');
  const r = await readVideo(call, up.id);
  assert.ok(r.ok);
  assert.equal(r.state, 'processing');
});

test('the group rules refuse what Meta would refuse, in plain words', () => {
  const base = parseGroupAds(SUPPLIERS);
  const tweak = (i: number, patch: Partial<GroupAd>) => base.map((a, j) => (j === i ? { ...a, ...patch } : a));
  assert.equal(groupProblem([]), 'Add at least one ad.');
  assert.match(groupProblem(tweak(2, { texts: [] }))!, /needs at least one text/);
  assert.match(groupProblem(tweak(2, { link: 'https://example.com/' }))!, /setnayan\.com/);
  assert.match(groupProblem(tweak(2, { media_key: 'events/x/p.jpg' }))!, /needs a photo/);
  assert.match(groupProblem(tweak(0, { cards: base[0]!.cards!.slice(0, 2) }))!, /3 to 5 cards/);
  assert.match(groupProblem(tweak(1, { videos: [] }))!, /4:5 or 9:16/);
  // Up to 5 texts and headlines are kept; a sixth is dropped, never sent.
  const many = parseGroupAds([{ ...(SUPPLIERS[2] as object), texts: ['1', '2', '3', '4', '5', '6'], headlines: ['1', '2', '3', '4', '5', '6'] }]);
  assert.equal(many[0]!.texts.length, 5);
  assert.equal(many[0]!.headlines.length, 5);
});

test('only an admin upload in ad-media/ counts as a file; a typed URL or a climb-out does not', () => {
  assert.equal(isAdMediaKey(key('p')), true);
  assert.equal(isAdMediaKey('https://evil.example/p.jpg'), false);
  assert.equal(isAdMediaKey('ad-media/../events/x.jpg'), false);
  assert.equal(isAdMediaKey('social-posts/x.jpg'), false);
});

test('4:5 and 9:16 are read from the pixels; anything else is refused', () => {
  assert.equal(videoRatioOf(1080, 1350), '4x5');
  assert.equal(videoRatioOf(1080, 1920), '9x16');
  assert.equal(videoRatioOf(720, 1280), '9x16');
  assert.equal(videoRatioOf(1920, 1080), null);
  assert.equal(videoRatioOf(1080, 1080), null);
});

test('the cap holds a group as ONE reservation: per day × days × (1 + VAT), no test days', () => {
  // ₱500/day for 7 days for the whole group.
  const { netPhp, reservedPhp } = budgetFor({ perDayPhp: 500, testDays: 0, runDays: 7, vatRate: 0.12 });
  assert.equal(netPhp, 3500);
  assert.equal(reservedPhp, 3920);
  const month: AdMoneyRow[] = [{ bucket: 'host', status: 'running', month_key: '2026-12', reserved_php: 27000, spend_php: 0 }];
  const used = committed(month, '2026-12', 0.12).total;
  const verdict = capVerdict(30000, used, reservedPhp);
  assert.equal(verdict.ok, false, 'a group that would pass ₱30,000 is refused');
  if (!verdict.ok) assert.equal(verdict.over, 920);
  assert.equal(capVerdict(30000, 26000, reservedPhp).ok, true);
});

test('createAdGroupAction holds the money through the cap before anything reaches Meta, and never runs the A/B test', () => {
  const src = read('../../../app/admin/social-queue/ads-actions.ts');
  const body = src.slice(src.indexOf('export async function createAdGroupAction'));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  const cap = fn.indexOf('insertAdWithinCap(');
  const launch = fn.indexOf('startIfRoom(');
  assert.ok(cap > 0, 'the group goes through insertAdWithinCap');
  assert.ok(launch > cap, 'Meta is reached only after the cap check');
  assert.ok(!/\bcreateCampaign\(|\blaunchAd\(|\badsGraph\(/.test(fn.slice(0, cap)), 'nothing calls Meta before the cap');
  assert.match(fn, /testDays: 0,/);
  assert.match(fn, /mayCallMeta\(s\)/, 'on hold, a group is refused like any ad');
});

test('a group is launched as one campaign + one ad set, never the 2-day test ad set', () => {
  const src = read('./engine.ts');
  const body = src.slice(src.indexOf('export async function launchGroup'));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  assert.equal((fn.match(/\bcreateCampaign\(/g) ?? []).length, 1);
  assert.equal((fn.match(/\bbuildGroup\(/g) ?? []).length, 1);
  assert.ok(!/\bbuildPhase\(/.test(fn), 'no A/B phase for a group');
  assert.match(fn, /mayActivate\(s\)/, 'a group starts spending only where mayActivate allows');
  // launchAd hands every group row to launchGroup before any single-ad logic runs.
  const launch = src.slice(src.indexOf('export async function launchAd'));
  assert.ok(launch.indexOf('launchGroup(') < launch.indexOf('creativeFor(ad'), 'groups are dispatched first');
});

test('the ad screen uploads into ad-media/, which only an admin may write and which the server checks', () => {
  const screen = read('../../../app/admin/studio/_surfaces/facebook-ads-group.tsx');
  const head = /pathPrefix: `([a-z-]+)\//.exec(screen)?.[1];
  assert.equal(head, AD_MEDIA_ROOT, 'the screen writes where the server reads');
  assert.ok(ADMIN_ONLY_UPLOAD_ROOTS.has(AD_MEDIA_ROOT));
  assert.equal(isAdminOnlyUploadPrefix(`${AD_MEDIA_ROOT}/00000000-0000-4000-8000-000000000000`), true);
});
