/**
 * apps/web/lib/social/usage-facts.ts — real usage facts → one Claude-drafted Facebook post a week. Pure: no I/O, no env.
 *
 * Owner, 30 Nov 2026: "our app must be collecting data that can be used in the future as possible posts … posts that
 * boosts true facts of the effectiveness of the platform" · "use our anthropic to execute the same caliber of making
 * posts" · "post can repeat but executed differently, so we will always have something to share" · review rule
 * "Scheduled 7 days ahead". The I/O half is `lib/social/usage-facts.server.ts`.
 *
 *   • Facts come from ONE reader, `social_usage_real_facts()` (test, sample and internal data left out). A fact that
 *     could not be read is null and is never offered.
 *   • A count is shown only as a round total of the milestone ladder (10, 25, 50 …), as the 2 PM composer does
 *     (`roundTotal`). A median waits for a base of `USAGE_MEDIAN_MIN_BASE`. No percentages, no per-event numbers.
 *   • Claude writes; CODE checks (`checkUsageDraft`): every number in the draft must be a shown value it was given, no
 *     price or "free", no banned word or claim (docs/brand.md), no link off the known pages, and not a near-copy of an
 *     earlier post about the same fact. A draft that fails is never queued.
 *   • A fact may come back in a later week, told from a new angle (`USAGE_ANGLES`), with its earlier posts shown to
 *     Claude as what NOT to repeat.
 */
import { roundTotal } from '@/lib/social/live-update';
import { addPhDays, phDayKey, slotInstant } from '@/lib/social/governor';

/** The model that drafts (owner 22 Nov: Opus 5.5 builds; the point here is the library's caliber). */
export const USAGE_DRAFT_MODEL = 'claude-opus-5-5';

/** The owner's review window: a draft never posts sooner than this after it is made. */
export const USAGE_REVIEW_WINDOW_DAYS = 7;

/** A median is stated only over at least this many cases. */
export const USAGE_MEDIAN_MIN_BASE = 50;

/** One draft per ISO week. */
export const USAGE_DRAFTS_PER_WEEK = 1;

/** How far ahead the slot search looks before giving up for this flush. */
const SLOT_SEARCH_DAYS = 60;

export type UsageAudience = 'host' | 'supplier';

type FactDef = {
  /** What the number counts, for the prompt. */
  meaning: string;
  /** What the feature does, in plain words, for the prompt. Only shipped, live features. */
  feature: string;
  /** The page a post links to (setnayan.com + this path). */
  path: string;
  audience: UsageAudience;
};

/** Every count fact a post may state, in rotation order. */
export const USAGE_COUNT_FACTS = {
  events_created: {
    meaning: 'events being planned on Setnayan (all kinds)',
    feature: 'A host starts an event with no account; planning is in one place: guests, budget, suppliers, schedule, photos.',
    path: '/',
    audience: 'host',
  },
  guests_invited: {
    meaning: 'guests invited through Setnayan',
    feature: 'Each guest gets their own Event Hub link and QR pass. No app, no account, no password for guests.',
    path: '/guest-list',
    audience: 'host',
  },
  checklist_items: {
    meaning: 'checklist tasks hosts have written into their events',
    feature: 'Today shows the one next step and the checklist behind it, inside the event, next to guests and budget.',
    path: '/',
    audience: 'host',
  },
  checklist_done: {
    meaning: 'checklist tasks hosts have ticked off as done',
    feature: 'Today shows the one next step and the checklist behind it, inside the event, next to guests and budget.',
    path: '/',
    audience: 'host',
  },
  schedule_moments: {
    meaning: 'moments of the day mapped on shared day-of schedules',
    feature: 'One shared timeline in chapters; suppliers confirm their times and request changes on it.',
    path: '/features/schedule',
    audience: 'host',
  },
  supplier_chat_events: {
    meaning: 'events where the host talks to suppliers inside Setnayan',
    feature: 'Supplier chat: quotes, a clear Lock to book, and the date checked before a yes.',
    path: '/features/supplier-chat',
    audience: 'supplier',
  },
  papic_photos: {
    meaning: 'photos guests have taken into event albums with Papic',
    feature: 'Papic: every guest phone shoots into one event album, kept in Memories.',
    path: '/features/papic',
    audience: 'host',
  },
  seated_guests: {
    meaning: 'guests given a seat on a seat plan',
    feature: 'The seat plan: tables in 2D and 3D, and each guest finds their own seat from their link.',
    path: '/features/seat-plan',
    audience: 'host',
  },
  guests_checked_in: {
    meaning: 'guests checked in at the door with their QR pass',
    feature: 'Door check-in from each guest’s own QR pass.',
    path: '/features/guest-list',
    audience: 'host',
  },
  users_joined: {
    meaning: 'people who have joined Setnayan',
    feature: 'Hosts, guests and suppliers share one event, from the first idea to the memories.',
    path: '/',
    audience: 'host',
  },
  vendors_verified: {
    meaning: 'Verified suppliers listed on Setnayan',
    feature: 'Verified suppliers show their price and inclusions on every service card.',
    path: '/features/supplier-verified',
    audience: 'supplier',
  },
} as const satisfies Record<string, FactDef>;

export type UsageCountKey = keyof typeof USAGE_COUNT_FACTS;
export const USAGE_COUNT_KEYS = Object.keys(USAGE_COUNT_FACTS) as UsageCountKey[];

const MEDIAN_REPLY: FactDef = {
  meaning: 'the median minutes before a supplier’s first reply to a host in Setnayan chat',
  feature: 'Supplier chat: quotes, a clear Lock to book, and the date checked before a yes.',
  path: '/features/supplier-chat',
  audience: 'supplier',
};

const KINDS: FactDef = {
  meaning: 'the kinds of events being planned on Setnayan (named only, never counted)',
  feature: 'One home for every Filipino event: one guest list, one Event Hub link, one place for the photos after.',
  path: '/',
  audience: 'host',
};

/** The event types a post may name, in the words a person reads. Others are left out, never guessed. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  wedding: 'weddings',
  birthday: 'birthdays',
  debut: 'debuts',
  anniversary: 'anniversaries',
  christening: 'christenings',
  baptism: 'baptisms',
  reunion: 'reunions',
  graduation: 'graduations',
};

/** The parsed read. Every number that could not be read is null. */
export type UsageFacts = {
  counts: Record<UsageCountKey, number | null>;
  replyMedianMinutes: number | null;
  replyThreads: number | null;
  kinds: string[] | null;
};

function num(v: unknown): number | null {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseUsageFacts(raw: unknown): UsageFacts {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const counts = {} as Record<UsageCountKey, number | null>;
  for (const key of USAGE_COUNT_KEYS) {
    const v = num(r[key]);
    counts[key] = v !== null && Number.isInteger(v) ? v : null;
  }
  return {
    counts,
    replyMedianMinutes: num(r.supplier_reply_median_minutes),
    replyThreads: num(r.supplier_reply_threads),
    kinds: Array.isArray(r.event_kinds) ? r.event_kinds.filter((k): k is string => typeof k === 'string') : null,
  };
}

/** One fact a post may state, already rounded to what may be shown. */
export type PostableFact = {
  id: string;
  /** Exactly what the post may print, e.g. "250+", "under 5 minutes", "weddings, birthdays and debuts". */
  shown: string;
  meaning: string;
  feature: string;
  path: string;
  audience: UsageAudience;
};

const fmt = (n: number) => n.toLocaleString('en-PH');

function listWords(words: string[]): string {
  if (words.length <= 2) return words.join(' and ');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * Every fact that may be posted today. `monthAgo` is the snapshot from about 30 days ago (null when there is none):
 * it adds "in the last 30 days" facts, rounded the same way.
 */
export function postableUsageFacts(facts: UsageFacts, monthAgo: Partial<Record<UsageCountKey, number>> | null): PostableFact[] {
  const out: PostableFact[] = [];
  for (const key of USAGE_COUNT_KEYS) {
    const def = USAGE_COUNT_FACTS[key];
    const rung = roundTotal(facts.counts[key]);
    if (rung !== null) out.push({ id: key, shown: `${fmt(rung)}+`, ...def });
    const then = monthAgo?.[key];
    const now = facts.counts[key];
    if (typeof then === 'number' && typeof now === 'number' && now > then) {
      const grew = roundTotal(now - then);
      if (grew !== null) {
        out.push({ id: `${key}_30d`, shown: `${fmt(grew)}+`, ...def, meaning: `${def.meaning}, added in the last 30 days` });
      }
    }
  }
  if (
    facts.replyMedianMinutes !== null &&
    facts.replyThreads !== null &&
    facts.replyThreads >= USAGE_MEDIAN_MIN_BASE
  ) {
    const minutes = Math.max(1, Math.ceil(facts.replyMedianMinutes));
    out.push({ id: 'supplier_reply_median', shown: `${fmt(minutes)} minute${minutes === 1 ? '' : 's'}`, ...MEDIAN_REPLY });
  }
  const words = (facts.kinds ?? []).map((k) => KIND_WORDS[k]).filter((w): w is string => Boolean(w));
  const unique = Array.from(new Set(words));
  if (unique.length >= 3) out.push({ id: 'event_kinds', shown: listWords(unique), ...KINDS });
  return out;
}

/** The ISO week key (e.g. "2026-W49") of a PH day. */
export function isoWeekKey(dayKey: string): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** One draft per (week, fact), held by the (source_type, source_ref) partial-unique index. */
export function usageSourceRef(weekKey: string, factId: string): string {
  return `usage:${weekKey}:${factId}`;
}

/** The fact id inside a usage source_ref, or null. */
export function factIdOfRef(ref: string): string | null {
  const m = /^usage:\d{4}-W\d{2}:([a-z0-9_]+)$/.exec(ref);
  return m ? m[1]! : null;
}

/** The week key inside a usage source_ref, or null. */
export function weekOfRef(ref: string): string | null {
  const m = /^usage:(\d{4}-W\d{2}):/.exec(ref);
  return m ? m[1]! : null;
}

/**
 * The fact to post this week: one never posted first, else the one posted longest ago (rotation, so there is always
 * something to share). Ties keep catalogue order. `history` = every earlier usage post, any status.
 */
export function pickUsageFact(
  postable: readonly PostableFact[],
  history: ReadonlyArray<{ factId: string; createdAt: string }>,
): PostableFact | null {
  if (postable.length === 0) return null;
  const last = new Map<string, number>();
  for (const h of history) {
    const t = new Date(h.createdAt).getTime();
    if (Number.isFinite(t) && t > (last.get(h.factId) ?? -Infinity)) last.set(h.factId, t);
  }
  let best: PostableFact | null = null;
  let bestAt = Infinity;
  for (const f of postable) {
    const at = last.get(f.id) ?? -Infinity;
    if (at < bestAt) {
      best = f;
      bestAt = at;
    }
  }
  return best;
}

/** The ways one fact can be told. A repeat takes the next angle, so the same fact never reads the same twice. */
export const USAGE_ANGLES: readonly string[] = [
  'Open on a familiar planning moment that goes wrong, then show how Setnayan handles it, with the number as proof that people already use it.',
  'Lead with the number as the hook, then one short story of what it means for a real host on the day.',
  'Tell it from a guest’s side of the event: what they no longer have to do.',
  'Tell it from a supplier’s side: what the shared event saves them.',
  'A Taglish, playful “kilala mo ‘to?” moment the reader will recognise from family events, then the number.',
  'A before-and-after: how it used to be done (notebook, group chat, printout), then how hosts on Setnayan do it now.',
];

/** The angle for a fact's next post: the next one after however many times it has been told. */
export function angleFor(timesTold: number): string {
  const i = ((timesTold % USAGE_ANGLES.length) + USAGE_ANGLES.length) % USAGE_ANGLES.length;
  return USAGE_ANGLES[i]!;
}

/**
 * The first 14:00 slot on a weekday (Monday–Friday) at or after `floor`, not in `taken`. Weekends are left free:
 * Sunday 14:00 carries the weekly totals and Saturday 14:00 the planned wedding series (12 Dec – 27 Feb).
 */
export function pickUsageSlot(taken: readonly Date[], floor: Date, skip: ReadonlySet<number> = new Set()): Date | null {
  const takenMs = new Set(taken.map((d) => d.getTime()));
  const first = phDayKey(floor);
  for (let i = 0; i <= SLOT_SEARCH_DAYS; i += 1) {
    const day = addPhDays(first, i);
    const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const at = slotInstant(day, 'afternoon');
    if (at.getTime() < floor.getTime() || takenMs.has(at.getTime()) || skip.has(at.getTime())) continue;
    return at;
  }
  return null;
}

// ── the prompt ───────────────────────────────────────────────────────────────

export type LibraryExample = { title: string; body: string };

export function buildUsagePrompt(input: {
  fact: PostableFact;
  supporting: readonly PostableFact[];
  examples: readonly LibraryExample[];
  earlier: readonly string[];
  angle: string;
  site: string;
}): { system: string; user: string } {
  const link = `${input.site.replace(/^https?:\/\//, '').replace(/\/$/, '')}${input.fact.path === '/' ? '' : input.fact.path}`;
  const factLines = [input.fact, ...input.supporting].map(
    (f) => `- ${f.id}: print it exactly as "${f.shown}". It is ${f.meaning}.`,
  );
  const system = [
    'You write one Facebook post for Setnayan, the home of every Filipino celebration (plan it, live it, keep it).',
    'Match the voice of the example posts exactly: short lines, a hook line ending in " ⤵", a real moment from Filipino event planning, how Setnayan handles it, ONE question to the reader, then a "Try it:" line with the link. Taglish is welcome. Lines of about 12 words or fewer.',
    'HARD RULES. Breaking any one means the post is thrown away:',
    '1. The ONLY numbers you may write are the facts given, printed exactly as given. No other digit anywhere: no years, times, prices, percentages, counts, ages or list numbers.',
    '2. Never mention money, prices, pesos, discounts, "free", plans or fees.',
    '3. Say "supplier", never "vendor". Say "Event Hub", never "website" or "site". Say "Articles", never "blog". Say "reservation fee", never "down payment". Write "Setnayan" in full.',
    '4. Never claim: safe, scam-free, guaranteed, trusted, best, first, #1, the only, "iPhone app", "Data Privacy Act compliant". Never name a competitor. Never promise anything that is coming.',
    '5. No pain-point openers: no "Tired of", "Stop", "No more", "Why choose us", "Join now", "Save".',
    '6. Never invent a person, a quote attributed to a real customer, a testimonial or a story presented as real. A familiar moment in quotes ("Anong oras ang first dance?") is fine.',
    '7. The only link is the one given. No hashtags except #Setnayan.',
    '8. Do not reuse the hook, the question or the structure of the earlier posts about this fact.',
    'Answer with JSON only: {"title": "<a short title, 3 to 8 words, no digits unless a given fact>", "body": "<the post>"}',
  ].join('\n');
  const user = [
    'Example posts from the library (match this caliber and voice):',
    ...input.examples.map((e, i) => `--- Example ${i + 1}: ${e.title}\n${e.body}`),
    '',
    'The fact this post is about:',
    factLines[0],
    ...(factLines.length > 1 ? ['Facts you MAY also use (optional):', ...factLines.slice(1)] : []),
    `What the feature does: ${input.fact.feature}`,
    `The link for the "Try it:" line: ${link}`,
    `Angle for this post: ${input.angle}`,
    '',
    input.earlier.length > 0
      ? `Earlier posts about this fact. Tell it differently:\n${input.earlier.map((b, i) => `--- Earlier ${i + 1}\n${b}`).join('\n')}`
      : 'This fact has not been posted before.',
  ].join('\n');
  return { system, user };
}

/** The JSON Claude answered with, or null. Tolerates text around the object. */
export function parseUsageDraft(text: string): { title: string; body: string } | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1)) as { title?: unknown; body?: unknown };
    if (typeof obj.title !== 'string' || typeof obj.body !== 'string') return null;
    const title = obj.title.trim();
    const body = obj.body.trim();
    return title && body ? { title, body } : null;
  } catch {
    return null;
  }
}

// ── the fact check (code, never a model) ──────────────────────────────────────

/** Banned words and claims (docs/brand.md § Word rules · Claims never made · Tone). Lower-case, matched as words. */
const BANNED: ReadonlyArray<[RegExp, string]> = [
  [/\bvendors?\b/i, 'says "vendor" (say supplier)'],
  [/\bwebsites?\b/i, 'says "website" (say Event Hub)'],
  [/\bsites?\b/i, 'says "site" (say Event Hub)'],
  [/\bpabuya\b/i, 'says "Pabuya" (say E-Gifts)'],
  [/\bmonogram\b/i, 'says "Monogram" (say Logo Maker)'],
  [/\b(blog|journal)\b/i, 'says "blog/journal" (say Articles)'],
  [/\bdown ?payments?\b/i, 'says "down payment" (say reservation fee)'],
  [/₱|\bphp\b|\bpesos?\b|\bprices?\b|\bpriced\b|\bfees?\b|\bdiscounts?\b|\bpromo\b/i, 'mentions money or prices'],
  [/\bfree\b/i, 'says "free"'],
  [/%|\bpercent\b/i, 'states a percentage'],
  [/\b(safe|safer|scam[- ]?free|guarantee[ds]?|trusted)\b/i, 'makes a safety or trust promise'],
  [/#1\b|\bnumber one\b|\bthe only\b|\bfirst[- ]ever\b|\bthe best\b|\bbest\b/i, 'makes a rank claim'],
  [/\biphone app\b/i, 'claims an iPhone app'],
  [/data privacy act/i, 'uses the Data Privacy Act as a claim'],
  [/\bcoming soon\b|\bsoon\b/i, 'promises something coming'],
];

const PAIN_OPENERS = /^\s*(tired of|stop\b|no more\b|why choose us|join now|save\b)/i;

/** "the home of every Filipino celebration" is the brand line; otherwise say "event". */
const CELEBRATION = /\bcelebrations?\b/i;
const BRAND_LINE = /the home of every filipino celebration/gi;

function wordTrigrams(text: string): Set<string> {
  const words = text.toLowerCase().replace(/[^a-z0-9ñ\s]/g, ' ').split(/\s+/).filter(Boolean);
  const out = new Set<string>();
  for (let i = 0; i + 2 < words.length; i += 1) out.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  return out;
}

/** Word-trigram overlap (0…1) of two posts. */
export function postSimilarity(a: string, b: string): number {
  const x = wordTrigrams(a);
  const y = wordTrigrams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const t of x) if (y.has(t)) shared += 1;
  return shared / (x.size + y.size - shared);
}

/** Above this overlap with an earlier post about the same fact, a draft is a near-copy. */
export const USAGE_MAX_SIMILARITY = 0.35;

/** The digit runs a set of facts allows (commas dropped: "1,000+" allows "1000"). */
export function allowedNumbers(facts: readonly PostableFact[]): Set<string> {
  const out = new Set<string>();
  for (const f of facts) for (const m of f.shown.matchAll(/\d[\d,]*/g)) out.add(m[0].replace(/,/g, ''));
  return out;
}

function firstLine(body: string): string {
  return (body.split('\n').find((l) => l.trim()) ?? '').trim().toLowerCase();
}

/**
 * Why a draft may not be queued, or [] when it passes. Every rule is code: the model is never trusted to have kept it.
 */
export function checkUsageDraft(
  draft: { title: string; body: string },
  input: { fact: PostableFact; given: readonly PostableFact[]; allowedPaths: ReadonlySet<string>; earlier: readonly string[] },
): string[] {
  const reasons: string[] = [];
  const text = `${draft.title}\n${draft.body}`;
  const allowed = allowedNumbers(input.given);

  // Links first, so a path's characters are not read as words or numbers below.
  const linkRe = /\b(?:https?:\/\/)?(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[^\s)]*)?/gi;
  let scrubbed = text;
  for (const m of text.matchAll(linkRe)) {
    const host = m[1]!.toLowerCase();
    if (!/\.(com|ph|net|org|io|app|co|me|dev)$/.test(host)) continue;
    if (host !== 'setnayan.com') {
      reasons.push(`links outside setnayan.com (${host})`);
    } else {
      const path = (m[2] ?? '/').replace(/[.,!?)]+$/, '') || '/';
      if (!input.allowedPaths.has(path)) reasons.push(`links to an unknown page (${path})`);
    }
    scrubbed = scrubbed.replace(m[0], ' ');
  }

  for (const m of scrubbed.matchAll(/\d[\d,]*/g)) {
    const n = m[0].replace(/,/g, '');
    if (!allowed.has(n)) reasons.push(`states a number it was not given (${m[0]})`);
  }
  if (!draft.body.includes(input.fact.shown)) reasons.push(`does not state the fact as given ("${input.fact.shown}")`);

  for (const [re, why] of BANNED) if (re.test(scrubbed)) reasons.push(why);
  if (CELEBRATION.test(scrubbed.replace(BRAND_LINE, ''))) reasons.push('says "celebration" outside the brand line (say event)');
  if (PAIN_OPENERS.test(draft.body)) reasons.push('opens with a pain-point line');
  if (/#(?!setnayan\b)[a-z]/i.test(scrubbed)) reasons.push('uses a hashtag other than #Setnayan');

  if (draft.body.length < 200) reasons.push('is too short');
  if (draft.body.length > 1200) reasons.push('is too long');
  if (draft.title.length > 80) reasons.push('has a title over 80 characters');

  const head = firstLine(draft.body);
  for (const prev of input.earlier) {
    if (head && head === firstLine(prev)) {
      reasons.push('repeats the hook of an earlier post about this fact');
      break;
    }
    if (postSimilarity(draft.body, prev) > USAGE_MAX_SIMILARITY) {
      reasons.push('reads too much like an earlier post about this fact');
      break;
    }
  }
  return Array.from(new Set(reasons));
}

/** The pages a usage post may link to: the home page and every fact's page. */
export function usageAllowedPaths(): Set<string> {
  const paths = new Set<string>(['/']);
  for (const key of USAGE_COUNT_KEYS) paths.add(USAGE_COUNT_FACTS[key].path);
  paths.add(MEDIAN_REPLY.path);
  paths.add(KINDS.path);
  return paths;
}

/** The queue title: the series name, then the draft's own title. */
export function usageTitle(draftTitle: string): string {
  return `Setnayan in numbers · ${draftTitle.trim()}`;
}
