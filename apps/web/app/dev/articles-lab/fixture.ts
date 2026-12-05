/**
 * The articles lab's sample content — the approved drawing's own rows (drawing v15 "Articles" · "An article"),
 * shaped exactly as `lib/articles.server.ts` returns them. No database, nothing written.
 */
import type { Article, ArticleCard, WriterState } from '@/lib/articles.server';
import { ALL_BLOG_ARTICLES } from '@/lib/blog';
import { journalBodyFromBlocks, journalTags, JOURNAL_BYLINE } from '@/lib/journal-move';
import { chapterExcerpt } from '@/lib/creator-chapters';

const H = 3_600_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const months = ALL_BLOG_ARTICLES.find((a) => a.slug === 'best-months-to-get-married-philippines')!;
const guests = ALL_BLOG_ARTICLES.find((a) => a.slug === 'how-to-make-a-wedding-guest-list-philippines')!;

function journalCard(a: typeof months, replies: number): ArticleCard {
  const body = journalBodyFromBlocks(a.blocks);
  return {
    slug: a.slug,
    publicId: `S89C-LAB${a.slug.length}`,
    title: a.title,
    excerpt: chapterExcerpt(body),
    tags: journalTags(a),
    byline: { kind: 'journal', name: JOURNAL_BYLINE },
    replyCount: replies,
    publishedAt: '2026-11-17T00:00:00Z',
    updatedAt: '2026-11-17T00:00:00Z',
  };
}

export const LAB_FEED: ArticleCard[] = [
  {
    slug: 'garden-or-church-in-tagaytay-for-150-guests',
    publicId: 'S89C-LAB0000001',
    title: 'Garden or church in Tagaytay for 150 guests?',
    excerpt: 'We’re torn between two and the dates are close. What did you pick, and why?',
    tags: ['venues', 'tagaytay'],
    byline: { kind: 'person', name: 'tagaytaybride' },
    replyCount: 12,
    publishedAt: ago(2 * H),
    updatedAt: ago(2 * H),
  },
  journalCard(months, 4),
  {
    slug: 'our-caterers-tasting-checklist',
    publicId: 'S89C-LAB0000002',
    title: 'Our caterer’s tasting checklist',
    excerpt: 'Ask to see the real serving size, not the tasting plate. Here is everything we asked.',
    tags: ['catering', 'budget'],
    byline: { kind: 'person', name: 'pia.plans' },
    replyCount: 31,
    publishedAt: ago(26 * H),
    updatedAt: ago(26 * H),
  },
  journalCard(guests, 9),
  {
    slug: 'is-a-weekday-wedding-worth-it',
    publicId: 'S89C-LAB0000003',
    title: 'Is a weekday wedding worth it?',
    excerpt: 'Our venue has weekday dates open. Did anyone do a Thursday?',
    tags: ['when to marry', 'budget'],
    byline: { kind: 'person', name: 'jose_and_maria' },
    replyCount: 7,
    publishedAt: ago(72 * H),
    updatedAt: ago(72 * H),
  },
];

export const LAB_TAGS = [...new Set(LAB_FEED.flatMap((a) => a.tags))].sort();

export const LAB_ARTICLE: Article = {
  ...journalCard(months, 4),
  chapterId: '00000000-0000-0000-0000-000000000001',
  // The drawing's article: two paragraphs, a setnayan.com link (a card) and an outside link (plain text).
  body:
    'December and January are the peak: the most weddings, the busiest suppliers and the highest prices. June starts the rainy season, so rates ease and dates open up.\n\n' +
    'Looking at a cool, dry February in Tagaytay? setnayan.com/taal-vista-hotel\n\n' +
    'The weather service’s season guide: pagasa.dost.gov.ph/climate/climate-of-the-philippines',
  isJournal: true,
  viewerIsAuthor: false,
  held: false,
  anonymous: false,
  linkCards: [
    { path: '/taal-vista-hotel', kind: 'shop', title: 'Taal Vista Hotel', line: 'Tagaytay · Verified', imageUrl: null },
  ],
  replies: {
    ok: true,
    data: [
      { replyId: 'r1', body: 'We picked April for the beach and it was perfect. Book the venue first.', byline: { kind: 'person', name: 'tagaytaybride' }, createdAt: ago(1 * H), mine: false, held: false, anonymous: false },
      { replyId: 'r2', body: 'Same — April, and the photographer still had our date.', byline: { kind: 'person', name: 'jose_and_maria' }, createdAt: ago(0.66 * H), mine: false, held: false, anonymous: false },
      { replyId: 'r3', body: 'April weekends go first here — we open next year’s calendar every June.', byline: { kind: 'shop', name: 'Taal Vista Hotel' }, createdAt: ago(0.5 * H), mine: false, held: false, anonymous: false },
      { replyId: 'r4', body: 'December was lovely but every supplier was booked a year out.', byline: { kind: 'person', name: 'pia.plans' }, createdAt: ago(0.33 * H), mine: false, held: false, anonymous: false },
    ],
  },
};

export const LAB_WRITER_FIRST: WriterState = { signedIn: true, userId: 'u-lab', shopName: null, postingName: null, readFailed: false };
export const LAB_WRITER_SHOP: WriterState = { signedIn: true, userId: 'u-shop', shopName: 'Taal Vista Hotel', postingName: null, readFailed: false };
export const LAB_SIGNED_OUT: WriterState = { signedIn: false };

/**
 * Stage 1 (drawing 5 Dec 2026, screens 19–22): a member's post by "Anonymous 1", read by maria.plans, whose own
 * anonymous reply names a supplier and is held — only she sees it, with "Show it now with my posting name".
 */
export const LAB_THREAD: Article = {
  slug: 'garden-or-church-in-tagaytay-for-150-guests',
  publicId: 'S89C-LAB0000001',
  title: 'Garden or church in Tagaytay for 150 guests?',
  excerpt: null,
  tags: ['tagaytay', 'venues'],
  byline: { kind: 'anonymous', name: 'Anonymous 1' },
  replyCount: 3,
  publishedAt: ago(3 * H),
  updatedAt: ago(3 * H),
  chapterId: '00000000-0000-0000-0000-000000000002',
  body:
    'We’re torn between a church ceremony with a garden reception, or doing everything in one garden. Half of our guests are seniors coming from Manila.\n\n' +
    'Has anyone done either? Ano ang hindi ninyo inaasahan on the day?',
  isJournal: false,
  viewerIsAuthor: false,
  held: false,
  anonymous: true,
  linkCards: [],
  replies: {
    ok: true,
    data: [
      { replyId: 't1', body: 'Garden lahat. Mas madali sa lolo’t lola: walang lipat, walang traffic sa pagitan.', byline: { kind: 'anonymous', name: 'Anonymous 2' }, createdAt: ago(2.5 * H), mine: false, held: false, anonymous: true },
      { replyId: 't2', body: 'Giveaways din ang una sa listahan ko. Okay, tanggal na!', byline: { kind: 'anonymous', name: 'Anonymous 1' }, createdAt: ago(2 * H), mine: false, held: false, anonymous: true },
      { replyId: 't3', body: 'Church muna kami, then garden. Sulit, pero mag-shuttle kayo.', byline: { kind: 'person', name: 'pia.plans' }, createdAt: ago(1 * H), mine: false, held: false, anonymous: false },
      { replyId: 't4', body: 'Okay naman ang Lutong Bahay Catering, pero kulang ang serving sa amin.', byline: { kind: 'anonymous', name: 'Anonymous 3' }, createdAt: ago(0.01 * H), mine: true, held: true, anonymous: true },
    ],
  },
};

/** The same post as its own writer sees it while it is held (it named a supplier). */
export const LAB_HELD_POST: Article = {
  ...LAB_THREAD,
  title: 'Tala Studio — worth it for a 150-guest wedding?',
  viewerIsAuthor: true,
  held: true,
  replyCount: 0,
  replies: { ok: true, data: [] },
};

export const LAB_WRITER_NAMED: WriterState = { signedIn: true, userId: 'u-maria', shopName: null, postingName: 'maria.plans', readFailed: false };
