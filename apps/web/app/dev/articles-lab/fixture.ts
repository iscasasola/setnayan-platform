/**
 * The articles lab's sample content — the approved drawing's own rows (drawing v15 "Articles" · "An article"),
 * shaped exactly as `lib/articles.server.ts` returns them. No database, nothing written.
 */
import type { Article, ArticleCard, ArticleReply, ArticlesBy, ArticleSpace, WriterState } from '@/lib/articles.server';
import { threadOrder } from '@/lib/article-thread';
import { ALL_BLOG_ARTICLES } from '@/lib/blog';
import { journalBodyFromBlocks, journalTags, JOURNAL_BYLINE } from '@/lib/journal-move';
import { chapterExcerpt } from '@/lib/creator-chapters';

const H = 3_600_000;

/** The eight spaces, as migration 20271381628477 seeds them. */
export const LAB_SPACES: ArticleSpace[] = [
  { key: 'weddings', name: 'Weddings', line: 'Church, garden, civil. Ask anything about the day.' },
  { key: 'debuts', name: 'Debuts', line: 'Eighteenth birthdays, from simple to grand.' },
  { key: 'christenings', name: 'Christenings', line: 'Binyag plans, ninongs and ninangs.' },
  { key: 'planning', name: 'Planning', line: 'Timelines, checklists and who does what.' },
  { key: 'budget', name: 'Budget', line: 'Where the money goes, and where to save.' },
  { key: 'culture', name: 'Culture & traditions', line: 'Pamamanhikan, sponsors, customs and manners.' },
  { key: 'suppliers', name: 'Suppliers’ corner', line: 'Suppliers and coordinators talk shop.' },
  { key: 'reunions', name: 'Reunions', line: 'Family and batch reunions.' },
];
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

type Seed = Pick<ArticleReply, 'replyId' | 'body' | 'byline' | 'createdAt'> & Partial<ArticleReply>;
/** Replies as the server sends them: in `threadOrder`, with each one's level and how many answers sit under it. */
function thread(seeds: Seed[]): ArticleReply[] {
  const full = seeds.map((r) => ({
    parentReplyId: null,
    depth: 0,
    answers: 0,
    mine: false,
    held: false,
    anonymous: r.byline.kind === 'anonymous',
    helpful: 0,
    votedByMe: false,
    writer: false,
    takenDown: false,
    answer: false,
    rightOfReply: false,
    namesYourShop: false,
    proof: null,
    editableUntil: null,
    ...r,
  }));
  const answer = full.find((r) => r.answer)?.replyId ?? null;
  return threadOrder(full, 'best', answer).map(({ reply, depth, answers }) => ({ ...reply, depth, answers }));
}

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
    chapterId: `00000000-0000-0000-0000-0000000000${String(a.slug.length).padStart(2, '0')}`,
    spaceKey: null,
    replyCount: replies,
    helpful: 3,
    votedByMe: false,
    publishedAt: '2026-11-17T00:00:00Z',
    updatedAt: '2026-11-17T00:00:00Z',
    editedAt: '2026-12-10T00:00:00Z', // the team edited it: the page says Updated
    eventLine: null,
  };
}

export const LAB_FEED: ArticleCard[] = [
  {
    chapterId: '00000000-0000-0000-0000-000000000011',
    spaceKey: 'weddings',
    slug: 'garden-or-church-in-tagaytay-for-150-guests',
    publicId: 'S89C-LAB0000001',
    title: 'Garden or church in Tagaytay in June?',
    excerpt: 'We’re torn between two and the dates are close. What did you pick, and why?',
    tags: ['venues', 'tagaytay'],
    byline: { kind: 'person', name: 'tagaytaybride' },
    replyCount: 12,
    helpful: 24,
    votedByMe: true,
    publishedAt: ago(2 * H),
    updatedAt: ago(2 * H),
    editedAt: null,
    eventLine: null,
  },
  journalCard(months, 4),
  {
    chapterId: '00000000-0000-0000-0000-000000000012',
    spaceKey: 'budget',
    slug: 'our-caterers-tasting-checklist',
    publicId: 'S89C-LAB0000002',
    title: 'Our caterer’s tasting checklist',
    excerpt: 'Ask to see the real serving size, not the tasting plate. Here is everything we asked.',
    tags: ['catering', 'budget'],
    byline: { kind: 'person', name: 'pia.plans' },
    replyCount: 31,
    helpful: 41,
    votedByMe: false,
    publishedAt: ago(26 * H),
    updatedAt: ago(26 * H),
    editedAt: null,
    eventLine: null,
  },
  journalCard(guests, 9),
  {
    chapterId: '00000000-0000-0000-0000-000000000013',
    spaceKey: 'weddings',
    slug: 'is-a-weekday-wedding-worth-it',
    publicId: 'S89C-LAB0000003',
    title: 'Is a weekday wedding worth it?',
    excerpt: 'Our venue has weekday dates open. Did anyone do a Thursday?',
    tags: ['when to marry', 'budget'],
    byline: { kind: 'person', name: 'jose_and_maria' },
    replyCount: 7,
    helpful: 6,
    votedByMe: false,
    publishedAt: ago(72 * H),
    updatedAt: ago(72 * H),
    editedAt: null,
    eventLine: null,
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
  viewerMayComment: null,
  held: false,
  anonymous: false,
  replySort: 'best',
  space: null,
  answerReplyId: null,
  poll: { ok: true, data: null },
  proof: null,
  shortVersion: null,
  shortVersionDue: false,
  linkCards: [
    { path: '/taal-vista-hotel', kind: 'shop', title: 'Taal Vista Hotel', line: 'Tagaytay · Verified', imageUrl: null },
  ],
  replies: {
    ok: true,
    data: thread([
      { replyId: 'r1', body: 'We picked April for the beach and it was perfect. Book the venue first.', byline: { kind: 'person', name: 'tagaytaybride' }, createdAt: ago(1 * H), helpful: 5 },
      { replyId: 'r2', parentReplyId: 'r1', body: 'Same — April, and the photographer still had our date.', byline: { kind: 'person', name: 'jose_and_maria' }, createdAt: ago(0.66 * H) },
      { replyId: 'r3', parentReplyId: 'r1', body: 'April weekends go first here — we open next year’s calendar every June.', byline: { kind: 'shop', name: 'Taal Vista Hotel' }, createdAt: ago(0.5 * H), helpful: 2 },
      { replyId: 'r4', body: 'December was lovely but every supplier was booked a year out.', byline: { kind: 'person', name: 'pia.plans' }, createdAt: ago(0.33 * H) },
    ]),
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
  title: 'Garden or church in Tagaytay in June?',
  excerpt: null,
  tags: ['tagaytay', 'venues'],
  byline: { kind: 'anonymous', name: 'Anonymous 1' },
  replyCount: 7,
  helpful: 25,
  votedByMe: true,
  replySort: 'best',
  publishedAt: ago(3 * H),
  updatedAt: ago(3 * H),
  editedAt: null,
  eventLine: null,
  chapterId: '00000000-0000-0000-0000-000000000002',
  spaceKey: 'weddings',
  space: { key: 'weddings', name: 'Weddings', line: 'Church, garden, civil. Ask anything about the day.' },
  body:
    'We’re torn between a church ceremony with a garden reception, or doing everything in one garden. Half of our guests are seniors coming from Manila.\n\n' +
    'Has anyone done either? Ano ang hindi ninyo inaasahan on the day?',
  isJournal: false,
  viewerIsAuthor: false,
  viewerMayComment: null,
  held: false,
  anonymous: true,
  answerReplyId: null,
  poll: { ok: true, data: null },
  proof: null,
  shortVersion: null,
  shortVersionDue: false,
  linkCards: [],
  replies: {
    ok: true,
    // The drawing's thread (screens 04–05): three levels, a Writer reply, a "Taken down" marker that keeps its answers.
    data: thread([
      { replyId: 't1', body: 'Church kami, tapos garden reception. Best of both, pero i-check ang travel time ng guests sa pagitan.', byline: { kind: 'person', name: 'ninang.bea' }, createdAt: ago(2 * H), helpful: 18 },
      { replyId: 't2', parentReplyId: 't1', body: 'Gaano katagal ang gap ninyo between ceremony and reception?', byline: { kind: 'anonymous', name: 'Anonymous 1' }, createdAt: ago(1.8 * H), helpful: 4, writer: true },
      { replyId: 't3', parentReplyId: 't2', body: 'Mga 40 minutes. Nag-shuttle kami para sa seniors.', byline: { kind: 'person', name: 'ninang.bea' }, createdAt: ago(1.6 * H), helpful: 6, votedByMe: true },
      { replyId: 't4', body: 'Garden lahat. Mas madali sa lolo’t lola: walang lipat, walang traffic sa pagitan.', byline: { kind: 'anonymous', name: 'Anonymous 2' }, createdAt: ago(2.5 * H), helpful: 11 },
      { replyId: 't5', body: '', byline: { kind: 'anonymous', name: 'Taken down by Setnayan' }, createdAt: ago(1.2 * H), takenDown: true, anonymous: false },
      { replyId: 't6', parentReplyId: 't5', body: 'Kahit ano pa, get the rain plan in writing: which covered area is yours.', byline: { kind: 'person', name: 'pia.plans' }, createdAt: ago(1 * H), helpful: 9 },
      { replyId: 't7', body: 'Okay naman ang Lutong Bahay Catering, pero kulang ang serving sa amin.', byline: { kind: 'anonymous', name: 'Anonymous 3' }, createdAt: ago(0.01 * H), mine: true, held: true },
    ]),
  },
};

/**
 * The owner's comment rule (6 Dec 2026), as the writer of a 2-minute-old comment sees it: Edit beside it for 3 more
 * minutes, and in place of the comment box "You commented here already" until someone answers it.
 */
export const LAB_MY_COMMENT: Article = {
  ...LAB_THREAD,
  viewerMayComment: false,
  replies: {
    ok: true,
    data: thread([
      { replyId: 't1', body: 'Church kami, tapos garden reception. Best of both, pero i-check ang travel time ng guests sa pagitan.', byline: { kind: 'person', name: 'ninang.bea' }, createdAt: ago(2 * H), helpful: 18 },
      { replyId: 't4', body: 'Garden lahat. Mas madali sa lolo’t lola: walang lipat, walang traffic sa pagitan.', byline: { kind: 'anonymous', name: 'Anonymous 2' }, createdAt: ago(2.5 * H), helpful: 11 },
      { replyId: 'm1', body: 'Garden kami rin. Mag-reserve ng tent kahit dry season sa Tagaytay.', byline: { kind: 'anonymous', name: 'Anonymous 3' }, createdAt: ago(2 * 60_000), mine: true, editableUntil: new Date(Date.now() + 3 * 60_000).toISOString() },
    ]),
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

/** Stage 4 (drawing 5 Dec 2026, screens 07 · 08 · 24): a posting name's page, a shop's, and your own. */
const culture: ArticleCard = {
  chapterId: '00000000-0000-0000-0000-000000000021',
  spaceKey: 'culture',
  slug: 'paano-tumanggi-maging-ninang',
  publicId: 'S89C-LAB0000021',
  title: 'Paano tumanggi maging ninang nang hindi nakaka-offend?',
  excerpt: 'Pang-anim ko na sana ngayong taon. Mahal ko sila, pero hindi ko na kaya. May magandang paraan ba?',
  tags: [],
  byline: { kind: 'person', name: 'ninang.bea' },
  replyCount: 3,
  helpful: 58,
  votedByMe: false,
  publishedAt: ago(48 * H),
  updatedAt: ago(48 * H),
  editedAt: null,
  eventLine: null,
};
const firstLook = { slug: 'first-look-sulit-ba', title: 'First look: sulit ba?' };

export const LAB_PERSON: ArticlesBy = {
  head: { kind: 'person', name: 'ninang.bea', isMe: false },
  posts: [culture],
  replies: [
    { replyId: 'p1', body: 'Mga 40 minutes. Nag-shuttle kami para sa seniors.', createdAt: ago(1.6 * H), post: { slug: LAB_THREAD.slug, title: LAB_THREAD.title } },
    { replyId: 'p2', body: 'Church kami, tapos garden reception. Best of both.', createdAt: ago(2 * H), post: { slug: LAB_THREAD.slug, title: LAB_THREAD.title } },
  ],
  anonymous: null,
  emailMeToo: null,
  signedIn: true,
};

export const LAB_ME: ArticlesBy = {
  head: { kind: 'person', name: 'maria.plans', isMe: true },
  posts: [],
  replies: [],
  anonymous: [
    { kind: 'reply', id: 'm2', slug: firstLook.slug, title: firstLook.title, body: 'Salamat! Mukhang gagawin na namin.', createdAt: ago(72 * H), held: false },
    { kind: 'post', id: 'm1', slug: firstLook.slug, title: firstLook.title, createdAt: ago(96 * H), held: false },
  ],
  emailMeToo: true,
  signedIn: true,
};

export const LAB_SHOP_PAGE: ArticlesBy = {
  head: { kind: 'shop', name: 'Tala Studio', slug: 'tala-studio', city: 'Tagaytay' },
  posts: [
    {
      ...culture,
      chapterId: '00000000-0000-0000-0000-000000000022',
      spaceKey: 'suppliers',
      slug: 'photographers-dagdag-na-shot-list',
      title: 'Photographers: paano ninyo hina-handle ang dagdag na shot list on the day?',
      excerpt: 'A tita hands us a new list of 30 group shots during cocktails. We want to say yes, but the timeline…',
      byline: { kind: 'shop', name: 'Tala Studio', slug: 'tala-studio' },
      helpful: 15,
      replyCount: 1,
      publishedAt: ago(24 * H),
    },
  ],
  replies: [],
  anonymous: null,
  emailMeToo: null,
  signedIn: false,
};

/**
 * Stage 5a (drawing 5 Dec 2026, screens 27 · 30 · 34): the post's writer (Anonymous 1, "You") reads her thread. She
 * marked ninang.bea's reply "This answered it" — it rides to the top with a check. Anonymous 2 named Lutong Bahay
 * Catering; the shop's one reply sits pinned under it, "Reply from …".
 */
const ANSWERED_REPLIES = (namesYourShop: boolean) =>
  thread([
    { replyId: 'a1', body: 'Ginawa namin. Mas kalmado kaming dalawa pagdating ng ceremony.', byline: { kind: 'person', name: 'ninang.bea' }, createdAt: ago(72 * H), helpful: 12, answer: true },
    { replyId: 'a2', parentReplyId: 'a1', body: 'Salamat! Mukhang gagawin na namin.', byline: { kind: 'anonymous', name: 'Anonymous 1' }, createdAt: ago(70 * H), helpful: 3, writer: true, mine: true },
    { replyId: 'a3', body: 'It also gives you family photos before the ceremony, so cocktail hour is yours.', byline: { kind: 'shop', name: 'Tala Studio', slug: 'tala-studio' }, createdAt: ago(71 * H), helpful: 8 },
    { replyId: 'a4', body: 'Kinuha namin ang Lutong Bahay Catering noong kasal namin. Sakto ang serving at maaga silang dumating.', byline: { kind: 'anonymous', name: 'Anonymous 2' }, createdAt: ago(3 * H), helpful: 10, namesYourShop },
    ...(namesYourShop
      ? []
      : [{ replyId: 'a5', parentReplyId: 'a4', body: 'Salamat po! Masaya kaming naging bahagi ng araw ninyo.', byline: { kind: 'shop' as const, name: 'Lutong Bahay Catering', slug: 'lutong-bahay-catering' }, createdAt: ago(2 * H), rightOfReply: true }]),
    { replyId: 'a6', body: 'Weekday wedding. Mas maraming supplier ang libre, at mas relaxed ang lahat.', byline: { kind: 'person', name: 'kuya_jepoy' }, createdAt: ago(3 * H), helpful: 9 },
  ]);

export const LAB_ANSWERED: Article = {
  ...LAB_THREAD,
  slug: 'first-look-sulit-ba',
  title: 'First look: sulit ba?',
  body: 'Iniisip namin ang first look bago ang ceremony. Sulit ba sa inyo, o may nawala sa paglakad sa aisle?',
  tags: ['first look'],
  replyCount: 5,
  helpful: 19,
  votedByMe: false,
  viewerIsAuthor: true,
  answerReplyId: 'a1',
  replies: { ok: true, data: ANSWERED_REPLIES(false) },
};

/** The same thread as Lutong Bahay Catering sees it before it replied: "Reply as Lutong Bahay Catering". */
export const LAB_NAMED_SHOP_VIEW: Article = {
  ...LAB_ANSWERED,
  viewerIsAuthor: false,
  replies: { ok: true, data: ANSWERED_REPLIES(true).map((r) => (r.replyId === 'a2' ? { ...r, mine: false } : r)) },
};
export const LAB_WRITER_CATERER: WriterState = { signedIn: true, userId: 'u-lbc', shopName: 'Lutong Bahay Catering', postingName: null, readFailed: false };

/** Screen 34: a debut post with a poll — as a voter after voting, before voting, and as its writer. */
const DEBUT: Article = {
  ...LAB_THREAD,
  slug: 'debut-ideas-na-hindi-18-roses',
  title: 'Debut ideas na hindi 18 roses',
  body: 'Ayaw ng anak ko ng 18 roses at 18 candles. Gusto niya simple pero may moment pa rin kasama ang pamilya at barkada. Ano ang ginawa ninyo?',
  tags: ['debut', 'ideas'],
  space: LAB_SPACES[1]!,
  spaceKey: 'debuts',
  replyCount: 0,
  helpful: 33,
  votedByMe: false,
  replies: { ok: true, data: [] },
};
const POLL = { question: 'Alin ang pipiliin ninyo?', choices: ['18 letters', '18 photos', 'Simple dinner lang'], closed: false };
export const LAB_POLL_VOTED: Article = { ...DEBUT, poll: { ok: true, data: { ...POLL, myVote: 0, percents: [50, 30, 20] } } };
export const LAB_POLL_OPEN: Article = { ...DEBUT, poll: { ok: true, data: { ...POLL, myVote: null, percents: null } } };
export const LAB_POLL_WRITER: Article = { ...DEBUT, viewerIsAuthor: true, poll: { ok: true, data: { ...POLL, myVote: null, percents: [50, 30, 20] } } };
export const LAB_POLL_REFUSED: Article = { ...DEBUT, poll: { ok: false } };

/**
 * Stage 5b (drawing 5 Dec 2026, screens 25 · 28 · 33 · 35 · 36): a host with two events reads a long thread — the
 * short version on top, proof marks, the post's event line, and Save on the post and every reply.
 */
export const LAB_WRITER_HOST: WriterState = {
  signedIn: true,
  userId: 'u-maria',
  shopName: null,
  postingName: 'maria.plans',
  readFailed: false,
  eventLine: { type: 'wedding', pax: 150, region: 'IV-A', month: 3 },
  proofMarks: true,
  events: [
    { id: 'e-1', name: 'Maria & Paolo', type: 'wedding' },
    { id: 'e-2', name: 'Lola Nena’s 80th', type: 'birthday' },
  ],
};

export const LAB_SHORT: Article = {
  ...LAB_THREAD,
  slug: 'saan-kayo-nag-cut-para-kasya-sa-budget',
  title: 'Saan kayo nag-cut para kasya sa budget?',
  body: 'Naka-lista na ang lahat ng gusto namin at lampas na sa kaya. Ayaw naming mangutang para sa kasal.',
  space: LAB_SPACES[4]!,
  spaceKey: 'budget',
  eventLine: { type: 'wedding', pax: 150, region: 'NCR', month: 6 },
  replyCount: 5,
  replies: {
    ok: true,
    data: thread([
      { replyId: 's1', body: 'Tinanggal namin ang giveaways. Walang nakapansin. Ang hindi namin tinipid: pagkain at photo.', byline: { kind: 'person', name: 'ninang.bea' }, createdAt: ago(5 * H), helpful: 22, proof: 'Hosted a wedding on Setnayan' },
      { replyId: 's2', body: 'Food and photos ang naaalala ng bisita. Doon kami nag-focus.', byline: { kind: 'anonymous', name: 'Anonymous 2' }, createdAt: ago(4.5 * H), helpful: 12 },
      { replyId: 's3', body: 'Kinuha namin ang Lutong Bahay Catering noong kasal namin. Sakto ang serving at maaga silang dumating.', byline: { kind: 'anonymous', name: 'Anonymous 3' }, createdAt: ago(4 * H), helpful: 10, proof: 'Booked this supplier · completed' },
      { replyId: 's4', body: 'Weekday wedding. Mas maraming supplier ang libre, at mas relaxed ang lahat.', byline: { kind: 'person', name: 'kuya_jepoy' }, createdAt: ago(3 * H), helpful: 9 },
      { replyId: 's5', body: 'Final headcount nang maaga. Mas madaling magbawas kaysa sa huling linggo.', byline: { kind: 'person', name: 'pia.plans' }, createdAt: ago(2 * H), helpful: 6 },
    ]),
  },
  shortVersion: {
    lines: [
      { text: 'Giveaways were the first to go, and nobody noticed.', replies: ['s1'] },
      { text: 'Keep the money on food and photos.', replies: ['s1', 's2'] },
      { text: 'A weekday date and an early final headcount both help.', replies: ['s4', 's5'] },
    ],
  },
};

// Setnayan's own posts carry no event line, so they never show under Like my event.
export const LAB_LIKE_MINE: ArticleCard[] = LAB_FEED.filter((c) => c.byline.kind !== 'journal').slice(0, 3).map((c, i) => ({
  ...c,
  eventLine: [
    { type: 'wedding', pax: 150, region: 'IV-A', month: 12 },
    { type: 'wedding', pax: 100, region: 'NCR', month: 6 },
    { type: 'wedding', pax: 200, region: 'VII', month: 2 },
  ][i]!,
}));
