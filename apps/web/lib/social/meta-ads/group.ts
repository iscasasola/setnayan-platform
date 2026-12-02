/**
 * META ADS · AN AD GROUP — several ads under ONE campaign and ONE ad set — pure, no I/O.
 *
 * Why (owner 2026-12-01): five sign-up ads were made by hand in Ads Manager because
 * this tool built one campaign + one ad set PER AD. Meta's learning phase wants about
 * 50 results per AD SET per 7 days; five ad sets at ₱100/day each never get there.
 * One ad set per audience (Suppliers · Hosts) with several ads inside pools the
 * results, and Meta itself shows the better ads more — so a group never builds the
 * 2-day A/B ad set either (a second ad set would restart learning).
 *
 * One group = ONE meta_ads row: one reservation against the monthly cap, one place in
 * "at most N running", one Meta campaign, one ad set with a LIFETIME budget of
 * (per day × days). The ads live in `creative.ads` of that row.
 *
 * Formats:
 *   image     one photo, up to 5 primary texts and 5 headlines (Meta's text options)
 *   carousel  3–5 cards (photo + link + headline each); each primary text becomes its
 *             own ad in the same ad set (the Marketing API has no text options for
 *             carousels we can rely on)
 *   video     an uploaded 4:5 and/or 9:16 file, up to 5 texts and headlines; each
 *             file is its own ad in the same ad set
 *
 * Media is uploaded to Setnayan's storage first (admin-only `ad-media/` folder), so
 * a group stores storage KEYS; the server turns a key into the public URL Meta fetches
 * and never trusts a URL typed into the form.
 */
import type { AdGoal } from './plan';
import type { GroupUnit } from './graph';
import { tagLink } from './money';
import { formatCount } from '@/lib/format-number';

export const AD_MEDIA_ROOT = 'ad-media';

export type GroupFormat = 'image' | 'carousel' | 'video';
export const GROUP_FORMATS: readonly GroupFormat[] = ['image', 'carousel', 'video'];
export const GROUP_FORMAT_LABEL: Readonly<Record<GroupFormat, string>> = {
  image: 'Photo',
  carousel: 'Carousel',
  video: 'Video',
};

export type VideoRatio = '4x5' | '9x16';
export const VIDEO_RATIO_LABEL: Readonly<Record<VideoRatio, string>> = { '4x5': '4:5', '9x16': '9:16' };

/** Meta's limits for text options, and our own sane bounds. */
export const MAX_TEXTS = 5;
export const MAX_HEADLINES = 5;
export const MAX_GROUP_ADS = 6;
export const CAROUSEL_MIN = 3;
export const CAROUSEL_MAX = 5;
/** Ads actually created on Meta for one group (carousel texts × cards and video ratios multiply). */
export const MAX_META_ADS_PER_GROUP = 20;
const TEXT_MAX = 2000;
const HEADLINE_MAX = 255;

/** Only these goals make sense for ads made from photos, cards and videos (the other two need an existing post or the Page). */
export const GROUP_GOALS: readonly AdGoal[] = ['traffic', 'awareness'];

export type GroupCard = { media_key: string; link: string; headline: string };
export type GroupVideo = { ratio: VideoRatio; media_key: string };

export type GroupAd = {
  /** Stable within the group: g1, g2 … */
  key: string;
  name: string;
  format: GroupFormat;
  texts: string[];
  headlines: string[];
  link: string;
  /** image only */
  media_key?: string;
  /** carousel only */
  cards?: GroupCard[];
  /** video only */
  videos?: GroupVideo[];
};

const SETNAYAN_LINK = /^https:\/\/(www\.)?setnayan\.com(\/|$)/i;

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function strings(v: unknown, max: number, limit: number): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((s) => str(s, max)).filter(Boolean).slice(0, limit);
}

/** A storage key the admin's upload produced: inside `ad-media/`, no tricks. */
export function isAdMediaKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    key.startsWith(`${AD_MEDIA_ROOT}/`) &&
    !key.includes('..') &&
    !key.includes('//') &&
    key.length <= 300
  );
}

/** Parse the group's ads from JSON (the form or the row), dropping anything malformed. Never throws. */
export function parseGroupAds(raw: unknown): GroupAd[] {
  if (!Array.isArray(raw)) return [];
  const out: GroupAd[] = [];
  for (const item of raw.slice(0, MAX_GROUP_ADS)) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const format = GROUP_FORMATS.includes(o.format as GroupFormat) ? (o.format as GroupFormat) : null;
    if (!format) continue;
    const ad: GroupAd = {
      key: `g${out.length + 1}`,
      name: str(o.name, 80),
      format,
      texts: strings(o.texts, TEXT_MAX, MAX_TEXTS),
      headlines: strings(o.headlines, HEADLINE_MAX, MAX_HEADLINES),
      link: str(o.link, 500),
    };
    if (format === 'image') ad.media_key = str(o.media_key, 300);
    if (format === 'carousel') {
      ad.cards = (Array.isArray(o.cards) ? (o.cards as unknown[]) : []).slice(0, CAROUSEL_MAX).flatMap((c): GroupCard[] => {
        if (!c || typeof c !== 'object') return [];
        const r = c as Record<string, unknown>;
        return [{ media_key: str(r.media_key, 300), link: str(r.link, 500), headline: str(r.headline, HEADLINE_MAX) }];
      });
    }
    if (format === 'video') {
      const seen = new Set<VideoRatio>();
      ad.videos = (Array.isArray(o.videos) ? (o.videos as unknown[]) : []).flatMap((v): GroupVideo[] => {
        if (!v || typeof v !== 'object') return [];
        const r = v as Record<string, unknown>;
        const ratio = r.ratio === '4x5' || r.ratio === '9x16' ? r.ratio : null;
        if (!ratio || seen.has(ratio)) return [];
        seen.add(ratio);
        return [{ ratio, media_key: str(r.media_key, 300) }];
      });
    }
    out.push(ad);
  }
  return out;
}

/** One ad's problem in plain English, or null when it can be sent. */
export function groupAdProblem(ad: GroupAd): string | null {
  const who = ad.name || 'An ad';
  if (ad.texts.length === 0) return `${who} needs at least one text.`;
  if (!SETNAYAN_LINK.test(ad.link)) return `${who}: the link must go to setnayan.com.`;
  if (ad.format === 'image') {
    if (!isAdMediaKey(ad.media_key)) return `${who} needs a photo.`;
  } else if (ad.format === 'carousel') {
    const cards = ad.cards ?? [];
    if (cards.length < CAROUSEL_MIN || cards.length > CAROUSEL_MAX) return `${who}: a carousel has ${CAROUSEL_MIN} to ${CAROUSEL_MAX} cards.`;
    for (const [i, c] of cards.entries()) {
      if (!isAdMediaKey(c.media_key)) return `${who}: card ${i + 1} needs a photo.`;
      if (!SETNAYAN_LINK.test(c.link)) return `${who}: card ${i + 1}'s link must go to setnayan.com.`;
    }
  } else {
    const videos = ad.videos ?? [];
    if (videos.length === 0) return `${who} needs a 4:5 or 9:16 video.`;
    if (videos.some((v) => !isAdMediaKey(v.media_key))) return `${who}: a video did not finish uploading.`;
  }
  return null;
}

/** How many ads one group ad becomes on Meta. */
export function metaAdsFor(ad: GroupAd): number {
  if (ad.format === 'carousel') return Math.max(1, ad.texts.length);
  if (ad.format === 'video') return Math.max(1, (ad.videos ?? []).length);
  return 1;
}

/** The whole group's problem in plain English, or null when it can be sent. */
export function groupProblem(ads: readonly GroupAd[]): string | null {
  if (ads.length === 0) return 'Add at least one ad.';
  if (ads.length > MAX_GROUP_ADS) return `A group holds up to ${MAX_GROUP_ADS} ads.`;
  for (const ad of ads) {
    const p = groupAdProblem(ad);
    if (p) return p;
  }
  const total = ads.reduce((n, a) => n + metaAdsFor(a), 0);
  if (total > MAX_META_ADS_PER_GROUP) return `That makes ${formatCount(total)} ads on Meta; keep it to ${formatCount(MAX_META_ADS_PER_GROUP)}.`;
  return null;
}

/** Is this meta_ads row a group (several ads in one ad set)? */
export function isGroupCreative(creative: unknown): boolean {
  return Boolean(creative && typeof creative === 'object' && Array.isArray((creative as { ads?: unknown }).ads));
}

/** Read a 4:5 or 9:16 ratio from a video's pixel size; null for anything else (2% slack for odd encodes). */
export function videoRatioOf(width: number, height: number): VideoRatio | null {
  if (!(width > 0) || !(height > 0)) return null;
  const r = width / height;
  if (Math.abs(r - 4 / 5) / (4 / 5) <= 0.02) return '4x5';
  if (Math.abs(r - 9 / 16) / (9 / 16) <= 0.02) return '9x16';
  return null;
}

/**
 * The ads Meta builds for a group. Links carry the group's code (our own visit
 * counts, no pixel). Returns a problem instead when a file cannot be reached.
 */
export function groupUnits(
  ads: readonly GroupAd[],
  code: string,
  videos: Readonly<Record<string, { videoId?: string; thumbnailUrl?: string } | undefined>>,
  resolve: (key: string | undefined) => string | null,
): { ok: true; units: GroupUnit[] } | { ok: false; error: string } {
  const units: GroupUnit[] = [];
  for (const ad of ads) {
    const name = ad.name || ad.key;
    const link = tagLink(ad.link, code);
    if (ad.format === 'image') {
      const imageUrl = resolve(ad.media_key);
      if (!imageUrl) return { ok: false, error: `${name}: the photo cannot be reached.` };
      units.push({ kind: 'image', unitKey: ad.key, name, texts: ad.texts, headlines: ad.headlines, link, imageUrl });
    } else if (ad.format === 'carousel') {
      const cards: Array<{ link: string; imageUrl: string; headline: string }> = [];
      for (const c of ad.cards ?? []) {
        const imageUrl = resolve(c.media_key);
        if (!imageUrl) return { ok: false, error: `${name}: a card's photo cannot be reached.` };
        cards.push({ link: tagLink(c.link, code), imageUrl, headline: c.headline });
      }
      ad.texts.forEach((text, i) =>
        units.push({ kind: 'carousel', unitKey: `${ad.key}-t${i + 1}`, name: ad.texts.length > 1 ? `${name} · text ${i + 1}` : name, text, link, cards }),
      );
    } else {
      for (const v of ad.videos ?? []) {
        const unitKey = `${ad.key}-${v.ratio}`;
        const meta = videos[unitKey];
        if (!meta?.videoId || !meta.thumbnailUrl) return { ok: false, error: `${name}: the video is not ready on Facebook yet.` };
        units.push({
          kind: 'video',
          unitKey,
          name: `${name} · ${VIDEO_RATIO_LABEL[v.ratio]}`,
          texts: ad.texts,
          headlines: ad.headlines,
          link,
          videoId: meta.videoId,
          thumbnailUrl: meta.thumbnailUrl,
        });
      }
    }
  }
  return { ok: true, units };
}
