/**
 * 🏆 THE SUPPLIER'S AWARDS — BADGES AND SEALS, ONE SIMPLE LOOK (owner 14 Dec 2026: *"Dark stage, build the awards
 * now"*; drawing `build-sessions/2026-12-14-awards/awards.html`, frames 0–5).
 *
 *   · an award the shop HAS is LIT (the approved v84 art, unchanged); one it does not have yet is the SAME shape UNLIT
 *     (one grey, embossed, quiet — the same file under one filter, drawn by the screen);
 *   · one grid for the five badges AND the five seals Setnayan Verified · Verified Partner · Top 10 Supplier ·
 *     Clients' Choice · Most In-Demand (No. 1 Supplier of the Year is not shown here: a rank claim);
 *   · "Next to earn" is the shelf's own closest goal (`shopBadgeShelf`'s `goal`), with its progress and its reward;
 *   · a tap opens ONE stage for a badge tier or a seal: what was achieved, the reward ("It gave you · <date>"), the
 *     row of tiers (or of the seals), and Share — ONLY for an award that is earned;
 *   · what Share sends is one 4:5 card: art, tier, family name, shop name, Setnayan, setnayan.com — NO count on it
 *     (docs/brand.md: no badge numbers as claims).
 *
 * Built ON the shipped readers, never beside them: the counts and the tiles are the shelf's (`ShelfInput`,
 * `shopBadgeShelf`, `badgeGoal`, `shelfCount`), the steps and tier names `lib/badge-tiers.ts`, the rewards
 * `TIER_REWARDS` / `BADGE_REWARDS` / `rewardWords`, the seals `lib/shop-seals.ts` (`SEAL_LABEL`, `SEAL_DAY`) and the
 * seal words `AWARD_COPY`. No number is typed here.
 *
 * 🔑 HONEST: a count or a seal that could not be read is "Couldn't load" — never unlit "Not yet", never 0, and the
 * "N of M earned" line says when it could not count everything.
 *
 * PURE — no I/O, no clock. 🔒 lib/shop-awards.test.ts
 */
import { formatCount } from './format-number';
import { BADGE_WORDS } from '@/app/vendor-dashboard/shop/_components/badges/badge-page-model';
import { AWARD_COPY } from '@/app/_components/award/award-copy';
import { BADGE_REWARDS, TIER_REWARDS, FALLBACK_REWARD_NAMES, rewardWords, tierRewardKey, type RewardNames } from './badge-rewards';
import { SHOP_BADGE_KEYS, SHOP_BADGE_STEPS, TIER_KEYS, tierName, type ShopBadgeKey } from './badge-tiers';
import { COULDNT_LOAD, NOT_COUNTED_YET, SHELF_FAMILY, VERIFIED_HOW, awardedOnWords, badgeArtSrc, badgeGoal, shelfCount, shelfVerified, shopBadgeShelf, type ShelfFamily, type ShelfInput } from './shop-badge-shelf';
import { SEAL_DAY, SEAL_LABEL, type StoredSeal } from './shop-seals';

const fmt = (n: number) => formatCount(n);

/** The seals this screen shows, in the drawing's order. No. 1 is never shown here (a rank claim). */
export const SHOWN_SEALS = ['verified', 'verified_partner', 'top10', 'clients_choice', 'most_in_demand'] as const;
export type ShownSeal = (typeof SHOWN_SEALS)[number];
type YearlySeal = 'top10' | 'clients_choice' | 'most_in_demand';
const YEARLY: readonly ShownSeal[] = ['top10', 'clients_choice', 'most_in_demand'];
/** The seal art each stored seal wears (`lib/print-seal-art.ts` `SEAL_ART_OF`, the AWARD_COPY kinds). */
const SEAL_KIND = { verified: 'verified', verified_partner: 'partner', top10: 'medal', clients_choice: 'heart', most_in_demand: 'crest' } as const;

export type AwardId = ShopBadgeKey | ShownSeal;

export function isAwardId(v: unknown): v is AwardId {
  return typeof v === 'string' && ((SHOP_BADGE_KEYS as readonly string[]).includes(v) || (SHOWN_SEALS as readonly string[]).includes(v));
}

/** What to draw: a v84 tier picture, the Verified blue check, or a seal's v84 art (with its award year when held). */
export type AwardArt =
  | { kind: 'tier'; family: ShelfFamily; tier: number; src: string }
  | { kind: 'verified' }
  | { kind: 'seal'; seal: Exclude<ShownSeal, 'verified'>; year: number | null };

/** Where a seal's v84 art is served (the badges door, own shop, `?view=seal-art`) — the art is server-only (~65 KB). */
export function sealArtHref(seal: Exclude<ShownSeal, 'verified'>, year: number | null): string {
  return `/api/vendor/badges?view=seal-art&seal=${seal}${year ? `&year=${year}` : ''}`;
}

/**
 * Where ONE award opens on Your awards — its dark stage (`?award=` · `&tier=`). Every way in uses it: Today's
 * "See it", the Toolkit's badge rows, the old Store item address, the badge emails' link.
 */
export function awardPageHref(id: AwardId, tier: number | null = null): string {
  return `/vendor-dashboard/shop/badges?award=${id}${tier ? `&tier=${tier}` : ''}`;
}

/** Where the one 4:5 share card of an earned award is drawn (the badges door, own shop, `?view=share`). */
export function awardShareHref(id: AwardId, tier: number | null): string {
  return `/api/vendor/badges?view=share&award=${id}${tier ? `&tier=${tier}` : ''}`;
}

/** One tier of a badge, as the stage's row draws it. */
export type AwardTier = {
  n: number;
  name: string;
  step: number;
  lit: boolean;
  /** The tier the shop works toward now (the first not reached). */
  next: boolean;
  /** "Papic 1000" — what this tier gives. */
  gives: string;
  /** "3 Oct 2026" — the day its reward was given; null when not earned or the date is not known. */
  givenOn: string | null;
};

/** One award in the grid. */
export type Award = {
  id: AwardId;
  kind: 'badge' | 'seal';
  name: string;
  lit: boolean;
  /** ok = read; unread = the read failed (said, never "Not yet"); not_counted = no counter exists yet. */
  read: 'ok' | 'unread' | 'not_counted';
  /** The small line under the name: "Silver" · "Not yet" · "4 of 10 rules met" · "Yearly · 18 Dec" · "Couldn't load". */
  caption: string;
  art: AwardArt;
  /** Badges: the seven tiers; seals: null. */
  tiers: AwardTier[] | null;
  /** Badges: the tier reached (0 = none). Seals: 0 or 1. */
  reached: number;
  /** Badges: the count as read (null = unread / not counted). */
  count: number | null;
  /** Seals: when it was given, in words; badges: the reached tier's. */
  givenOn: string | null;
  /** Verified Partner: the rules met, out of all of them (null elsewhere, or unread). */
  rules: { met: number; total: number; nextRule: string | null } | null;
  /** Seals: what it gives ("Papic 150" for Setnayan Verified); null = it gives nothing. Badges: per tier instead. */
  gives: string | null;
};

export type NextToEarn = {
  id: ShopBadgeKey;
  name: string;
  tier: number;
  tierName: string;
  have: number;
  need: number;
  toGo: number;
  gives: string;
  art: AwardArt;
  /** "12 more bookings to Gold · gives Papic 1000" — the Shop card's one line. */
  line: string;
};

export type AwardsModel = {
  badges: Award[];
  seals: Award[];
  earned: number;
  total: number;
  /** false = something could not be read, so "N of M" is not the whole truth (the screen says so). */
  complete: boolean;
  next: NextToEarn | null;
};

/** The seals as read: the stored rows (`readShopSeals().rows`); null = unread. */
export type SealRows = ReadonlyArray<{ seal: StoredSeal; award_year: number; awarded_at: string }> | null;
/** Verified Partner's ten rules, judged (`judgeVerifiedPartner`); null = unread. */
export type PartnerRules = ReadonlyArray<{ n: number; label: string; state: 'met' | 'unmet' | 'unread' }> | null;

export type AwardsInput = {
  shelf: ShelfInput;
  seals: SealRows;
  partner: PartnerRules;
};

function tierArt(badge: ShopBadgeKey, tier: number): AwardArt {
  const family = SHELF_FAMILY[badge];
  return { kind: 'tier', family, tier, src: badgeArtSrc(family, tier) };
}

function grantedOn(input: ShelfInput, key: string): string | null {
  const g = input.granted?.find((r) => r.key === key && !r.revokedAt);
  return g ? awardedOnWords(g.grantedAt) : null;
}

const names = (input: ShelfInput): RewardNames => input.names ?? FALLBACK_REWARD_NAMES;
/** Setnayan Verified's one gift — the reward table's own row. */
const VERIFIED_RULE = BADGE_REWARDS.verified;

function badgeAward(badge: ShopBadgeKey, input: ShelfInput): Award {
  const measured = BADGE_REWARDS[badge].measured;
  const count = measured ? shelfCount(badge, input.counts) : null;
  const read: Award['read'] = !measured ? 'not_counted' : count === null ? 'unread' : 'ok';
  // The tier reached is the ONE goal reader's (`badgeGoal`) — the shelf, the Shop header and the ring read it too.
  const at = count === null ? null : badgeGoal(badge, count).reached;
  const reached = at ? TIER_KEYS.indexOf(at) + 1 : 0;
  const tiers: AwardTier[] = TIER_KEYS.map((tk, i) => ({
    n: i + 1,
    name: tierName(tk),
    step: SHOP_BADGE_STEPS[badge][i]!,
    lit: i + 1 <= reached,
    next: read === 'ok' && i + 1 === reached + 1,
    gives: rewardWords(TIER_REWARDS[tk], names(input)),
    givenOn: i + 1 <= reached ? grantedOn(input, tierRewardKey(badge, tk)) : null,
  }));
  const caption = read === 'unread' ? COULDNT_LOAD : read === 'not_counted' ? NOT_COUNTED_YET : reached > 0 ? tierName(TIER_KEYS[reached - 1]!) : 'Not yet';
  return {
    id: badge,
    kind: 'badge',
    name: BADGE_WORDS[badge].name,
    lit: reached > 0,
    read,
    caption,
    art: tierArt(badge, Math.max(1, reached)),
    tiers,
    reached,
    count,
    givenOn: reached > 0 ? tiers[reached - 1]!.givenOn : null,
    rules: null,
    gives: null,
  };
}

/** "18 Dec" — the day the yearly seals are given (`SEAL_DAY`). */
export function sealDayWords(): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(Date.UTC(2000, SEAL_DAY.month - 1, SEAL_DAY.day));
}

function sealAward(seal: ShownSeal, a: AwardsInput): Award {
  const base = { id: seal, kind: 'seal' as const, name: SEAL_LABEL[seal], tiers: null, count: null, rules: null, gives: null };
  if (seal === 'verified') {
    // 🔑 The shelf's own Verified tile — live verification; it stays lit after Verified Partner (controller, 14 Dec).
    const t = shelfVerified(a.shelf);
    const lit = t.state === 'earned';
    return {
      ...base,
      lit,
      read: t.state === 'unread' ? 'unread' : 'ok',
      caption: t.state === 'unread' ? COULDNT_LOAD : lit ? 'Earned' : 'Not yet',
      art: { kind: 'verified' },
      reached: lit ? 1 : 0,
      givenOn: lit ? awardedOnWords(t.awardedAt) : null,
      gives: VERIFIED_RULE.shape === 'once' ? rewardWords(VERIFIED_RULE.reward, names(a.shelf)) : null,
    };
  }
  const rows = a.seals ? a.seals.filter((r) => r.seal === seal).sort((x, y) => y.award_year - x.award_year) : null;
  const held = rows?.[0] ?? null;
  const art: AwardArt = { kind: 'seal', seal, year: held && seal !== 'verified_partner' ? held.award_year : null };
  if (rows === null) return { ...base, lit: false, read: 'unread', caption: COULDNT_LOAD, art, reached: 0, givenOn: null };
  const givenOn = held ? awardedOnWords(held.awarded_at) : null;
  if (seal === 'verified_partner') {
    const rules = a.partner;
    const met = rules ? rules.filter((r) => r.state === 'met').length : 0;
    const nextRule = rules?.find((r) => r.state !== 'met')?.label ?? null;
    if (held) return { ...base, lit: true, read: 'ok', caption: 'For life', art, reached: 1, givenOn, rules: rules ? { met, total: rules.length, nextRule: null } : null };
    if (!rules) return { ...base, lit: false, read: 'unread', caption: COULDNT_LOAD, art, reached: 0, givenOn: null };
    return { ...base, lit: false, read: 'ok', caption: `${fmt(met)} of ${fmt(rules.length)} rules met`, art, reached: 0, givenOn: null, rules: { met, total: rules.length, nextRule } };
  }
  return {
    ...base,
    lit: Boolean(held),
    read: 'ok',
    caption: held ? `Given ${givenOn ?? held.award_year}` : `Yearly · ${sealDayWords()}`,
    art,
    reached: held ? 1 : 0,
    givenOn,
  };
}

/** The whole screen's model. */
export function awardsModel(a: AwardsInput): AwardsModel {
  const badges = SHOP_BADGE_KEYS.map((k) => badgeAward(k, a.shelf));
  const seals = SHOWN_SEALS.map((k) => sealAward(k, a));
  const all = [...badges, ...seals];
  return {
    badges,
    seals,
    earned: all.filter((x) => x.lit).length,
    total: all.length,
    complete: all.every((x) => x.read !== 'unread'),
    next: nextToEarn(a.shelf, badges),
  };
}

/** The shelf's closest goal (`shopBadgeShelf` marks it `goal`) — the one "Next to earn". Null when none climbs. */
function nextToEarn(input: ShelfInput, badges: readonly Award[]): NextToEarn | null {
  const goal = shopBadgeShelf(input).find((t) => t.goal);
  const b = goal ? badges.find((x) => x.id === goal.key) : undefined;
  if (!b || b.kind !== 'badge' || b.count === null || !b.tiers) return null;
  const t = b.tiers.find((x) => x.next);
  if (!t) return null;
  const badge = b.id as ShopBadgeKey;
  const toGo = Math.max(0, t.step - b.count);
  return {
    id: badge,
    name: b.name,
    tier: t.n,
    tierName: t.name,
    have: b.count,
    need: t.step,
    toGo,
    gives: t.gives,
    art: tierArt(badge, t.n),
    line: `${fmt(toGo)} more ${BADGE_WORDS[badge].unit(toGo)} to ${t.name} · gives ${t.gives}`,
  };
}

/* ── the stage: one award, opened ─────────────────────────────────────────────────────────────────────────────── */

export type StageRowItem = { id: AwardId; tier: number | null; art: AwardArt; lit: boolean; name: string; req: string; selected: boolean; next: boolean };

export type AwardStage = {
  id: AwardId;
  kind: 'badge' | 'seal';
  /** The badge tier shown (1–7); null for a seal. */
  tier: number | null;
  art: AwardArt;
  lit: boolean;
  /** "Silver badge" · "Gold badge · not yet" · "Seal" · "Seal · not yet". */
  eyebrow: string;
  title: string;
  /** What was achieved ("Reached 25 bookings") or what it takes ("Reach 50 bookings"). */
  line: string;
  sentence: string;
  progress: { have: number; need: number; toGo: string } | null;
  /** "It gave you · 3 Oct 2026" + "Papic 150", or "It gives you" + …; null when the award gives nothing. */
  reward: { label: string; value: string } | null;
  /** Share only an EARNED award. */
  share: boolean;
  row: { label: string; items: StageRowItem[] };
};

export const SHARE_LATER = 'You can share it once you earn it.';

function sealRow(model: AwardsModel, selected: AwardId): StageRowItem[] {
  return model.seals.map((s) => ({
    id: s.id,
    tier: null,
    art: s.art,
    lit: s.lit,
    name: s.name.replace(/^Setnayan /, ''),
    req:
      s.read === 'unread'
        ? COULDNT_LOAD
        : s.id === 'verified'
          ? s.lit
            ? 'Papers approved'
            : 'Send papers'
          : s.id === 'verified_partner'
            ? s.lit
              ? 'For life'
              : s.rules
                ? `${fmt(s.rules.met)} of ${fmt(s.rules.total)} rules`
                : COULDNT_LOAD
            : s.lit
              ? `Given ${s.givenOn ?? ''}`.trim()
              : `Given ${sealDayWords()}`,
    selected: s.id === selected,
    next: false,
  }));
}

/** One award's stage. `tier` picks a badge's tier (default: the one reached, else Bronze). Null for an unknown id. */
export function awardStage(model: AwardsModel, id: AwardId, tier?: number | null): AwardStage | null {
  const b = model.badges.find((x) => x.id === id);
  if (b && b.tiers) {
    const badge = b.id as ShopBadgeKey;
    const n = tier && tier >= 1 && tier <= b.tiers.length ? Math.trunc(tier) : Math.max(1, b.reached);
    const t = b.tiers[n - 1]!;
    const words = BADGE_WORDS[badge];
    const unit = words.unit(t.step);
    const known = b.read === 'ok';
    return {
      id,
      kind: 'badge',
      tier: n,
      art: tierArt(badge, n),
      lit: t.lit,
      eyebrow: t.lit ? `${t.name} badge` : `${t.name} badge · not yet`,
      title: b.name,
      line: b.read === 'unread' ? 'Couldn’t read this count just now.' : t.lit ? `Reached ${fmt(t.step)} ${unit}` : `Reach ${fmt(t.step)} ${unit}`,
      sentence: words.counts,
      progress: !t.lit && known && b.count !== null ? { have: b.count, need: t.step, toGo: `${fmt(Math.max(0, t.step - b.count))} to go` } : null,
      reward: t.lit ? { label: t.givenOn ? `It gave you · ${t.givenOn}` : 'It gave you', value: t.gives } : { label: 'It gives you', value: t.gives },
      share: t.lit && known,
      row: {
        label: `All ${b.tiers.length} tiers · by ${words.name.toLowerCase()}`,
        items: b.tiers.map((x) => ({ id, tier: x.n, art: tierArt(badge, x.n), lit: x.lit, name: x.name, req: fmt(x.step), selected: x.n === n, next: x.next })),
      },
    };
  }
  const s = model.seals.find((x) => x.id === id);
  if (!s) return null;
  const seal = s.id as ShownSeal;
  const copy = AWARD_COPY(s.art.kind === 'seal' && s.art.year ? s.art.year : '')[SEAL_KIND[seal]];
  const line =
    s.read === 'unread'
      ? 'Couldn’t read this seal just now.'
      : seal === 'verified'
        ? s.lit
          ? 'Your papers were approved'
          : 'Send your three business papers'
        : seal === 'verified_partner'
          ? s.lit
            ? 'Kept for life'
            : s.caption
          : s.lit
            ? `Given ${s.givenOn ?? ''}`.trim()
            : `Given each year on ${sealDayWords()}`;
  const sentence =
    seal === 'verified'
      ? s.lit
        ? copy.how[0]![0]
        : VERIFIED_HOW
      : seal === 'verified_partner'
        ? s.lit
          ? 'All ten rules met.'
          : s.rules?.nextRule
            ? `Next rule: ${s.rules.nextRule}.`
            : copy.how[0]![0]
        : copy.how[0]![0];
  return {
    id,
    kind: 'seal',
    tier: null,
    art: s.art,
    lit: s.lit,
    eyebrow: s.lit ? 'Seal' : 'Seal · not yet',
    title: s.name,
    line,
    sentence,
    progress: seal === 'verified_partner' && !s.lit && s.rules ? { have: s.rules.met, need: s.rules.total, toGo: `${fmt(s.rules.total - s.rules.met)} to go` } : null,
    reward: s.gives ? (s.lit ? { label: s.givenOn ? `It gave you · ${s.givenOn}` : 'It gave you', value: s.gives } : { label: 'It gives you', value: s.gives }) : null,
    share: s.lit && s.read === 'ok',
    row: { label: `All ${model.seals.length} seals`, items: sealRow(model, id) },
  };
}

/* ── what Share sends ─────────────────────────────────────────────────────────────────────────────────────────── */

export type AwardShareCard = {
  art: AwardArt;
  /** "Silver badge" · "Seal". */
  eyebrow: string;
  title: string;
  shop: string;
  brand: 'Setnayan';
  site: 'setnayan.com';
};

/**
 * The one 4:5 card Share sends — ONLY for an earned award (null otherwise). No count, no step, no rank on it: the
 * brand rule bans badge numbers as claims (docs/brand.md). The tier's name says the level; the art carries its own.
 */
export function awardShareCard(stage: AwardStage, shopName: string): AwardShareCard | null {
  if (!stage.share) return null;
  return {
    art: stage.art,
    eyebrow: stage.kind === 'badge' ? stage.eyebrow : 'Seal',
    title: stage.title,
    shop: shopName.trim() || 'Your shop',
    brand: 'Setnayan',
    site: 'setnayan.com',
  };
}

/**
 * 🏪 WHAT THE SHOP TAB'S BADGES CARD DRAWS (15 Dec 2026 — "Choose what shows on your Shop" now changes something): the
 * earned badges the shop picked, in its order, then every seal it holds. Never picked (`null`) = every earned badge, as
 * before; an empty pick = no badge, the seals alone. A seal is given, never picked, so it always shows. A picked badge
 * that is not earned yet draws nothing until it is.
 */
export function awardsOnShop(model: AwardsModel, picked: readonly string[] | null): Award[] {
  const badges = model.badges.filter((a) => a.lit);
  const seals = model.seals.filter((a) => a.lit);
  if (picked === null) return [...badges, ...seals];
  const chosen = picked.map((k) => badges.find((b) => b.id === k)).filter((b): b is Award => Boolean(b));
  return [...chosen.filter((b, i) => chosen.indexOf(b) === i), ...seals];
}
