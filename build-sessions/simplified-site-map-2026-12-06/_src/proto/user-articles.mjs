// Visitor · Articles and Help: two public screens and every page behind them (11 addresses).
// Words are the shipped pages': app/(shell)/articles/**, app/(shell)/help, app/_components/help-ask/**, app/help/[slug],
// app/(shell)/creators, app/u/[userSlug]/**; help answers are copied from lib/help/topics-existing.ts and the guide steps
// from lib/tours.ts (a guide IS its page's tour). Approved drawing: prototypes/articles_2026-11-16.
import * as K from './kit.mjs';
import { pubHero } from '../house-lib.mjs';
const { a, btn, ib, row, rows, ic } = K;
const S = K.SAMPLE;

// ───────── small pieces (house classes only) ─────────
const WRAP = 'style="white-space:normal"';
const link = (word, icon) => btn(word, { rank: 'link', icon });
const sh = (title, more = '') => `<div class="shead"><h2>${title}</h2>${more}</div>`;
const para = (t) => `<p>${t}</p>`;
const quiet = (t) => `<p class="q">${t}</p>`;
const stack = (...parts) => `<div class="col-g">${parts.join('')}</div>`;
/** A row whose words may wrap (a question, an article title). */
const wrow = ({ t, s = '', top = '', lead = '', chev = true }) =>
  `<div class="row">${lead}<div class="t">${top ? `<span>${top}</span>` : ''}<b ${WRAP}>${t}</b>${s ? `<span ${WRAP}>${s}</span>` : ''}</div>${chev ? ic('chevron-right', 18) : ''}</div>`;
/** A round mark that is not a control (a reply's two letters, a step's number). */
const mark = (inner, size = 36) =>
  `<span class="lab" style="width:${size}px;height:${size}px;border-radius:999px;background:var(--wash);display:grid;place-items:center;flex:none">${inner}</span>`;
const bookMark = `<span class="av">${ic('book-open', 18)}</span>`;
const initials = (name) => {
  const w = name.replace(/[._]+/g, ' ').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};
const FINDABLE = 'Public posts can appear on Google and in AI answers.';
const SIGNIN = 'user-signin';

// ═════════════════════════════ ARTICLES ═════════════════════════════
const BEA = { name: 'bea.villanueva', profile: true };
const LIRA = { name: S.shop.n, kind: 'shop' };
const POSTS = [
  {
    key: 'six-months',
    by: { name: 'Setnayan', kind: 'setnayan' },
    when: '2 Dec',
    title: 'Six months out: what to settle first for a Filipino wedding',
    tags: ['planning', 'wedding'],
    body: [
      'Six months feels long until the church and the venue both ask for a date. Settle three things first: the date, the place and a rough number of guests. Most other choices lean on those three.',
      'Next, list the people you cannot do it without: parents, principal sponsors, the entourage. Ask your ninongs and ninangs early. Many families ask in person, with a visit.',
      'Then look at suppliers in the order their calendars fill: the venue and the caterer, photo and video, then flowers and music. Ask each one what they need from you, and by when. Write the answers in one place so both families read the same plan.',
      'Keep the paperwork in view. A church wedding has its seminars, and a marriage licence has its own waiting time. Ask your parish and your city hall what they need, because it differs from place to place.',
      'Last, leave room. A plan with a free weekend before the day is kinder to everyone than a full one.',
    ],
    replies: [
      { by: { name: 'daniel.ramos' }, when: '1d', body: 'We did the venue first too. The date followed from what was open.' },
      { by: LIRA, when: '20h', body: 'From the catering side: a rough guest number early helps us more than a final menu.' },
    ],
  },
  {
    key: 'first-look',
    by: BEA,
    when: '2h',
    title: 'Is a first look worth it?',
    excerpt: 'We’re split. Did a first look change your day, or take something away?',
    tags: ['wedding', 'photos'],
    body: ['We’re split. Did a first look change your day, or take something away?'],
    replies: [
      { by: { name: 'nina.robles' }, when: '2h', body: 'We did it and those are the photos we look at most. Ask your photographer how long it adds.' },
      { by: { name: 'rico.manalo' }, when: '1h', body: 'Our coordinator built it into the timeline. Here is the storyteller whose chapter sold us on it:', profileLink: true },
      { by: BEA, when: '40m', body: 'Thank you both. That helps.' },
    ],
  },
  {
    key: 'book-caterer',
    by: { name: 'nina.robles' },
    when: '5h',
    title: 'How early did you book your caterer?',
    excerpt: 'Our date is in June. Is January too late to start asking?',
    tags: ['catering', 'wedding'],
    body: ['Our date is in June. Is January too late to start asking? We are still counting guests, so we do not have a final number yet.'],
    replies: [
      { by: { name: 'lorna.v' }, when: '4h', body: 'We asked about eight months ahead. This is who we went with:', shopCard: true },
      { by: LIRA, when: '3h', body: 'A rough number is enough to start. Send your date, your venue and a guess at the count.' },
      { by: { name: 'daniel.ramos' }, when: '2h', body: 'Ask about the food tasting early. Ours needed a weekday.' },
      { by: { name: 'nina.robles' }, when: '1h', body: 'Thank you. Sending our date today.' },
    ],
  },
  {
    key: 'debut-ideas',
    by: { name: 'rosa.santos' },
    when: '1d',
    title: 'Debut ideas that are not 18 roses',
    excerpt: 'My daughter wants something quieter. What did your family do instead?',
    tags: ['debut'],
    body: ['My daughter turns eighteen in March and wants something quieter than the usual program. What did your family do instead of 18 roses and 18 candles?'],
    replies: [{ by: { name: 'tess.aquino' }, when: '20h', body: 'We did 18 letters. Each person read theirs at dinner, then she kept them in a box.' }],
  },
  {
    key: 'christening',
    by: { name: 'vic.samonte' },
    when: '3d',
    title: 'Christening at home or at a venue?',
    excerpt: 'About forty people after the church. Home feels warmer, but the cleanup is ours.',
    tags: ['christening', 'venues'],
    body: ['About forty people after the church. Home feels warmer, but the cleanup is ours. For those who did it at home: would you do it again?'],
    replies: [
      { by: { name: 'carla.mendoza' }, when: '2d', body: 'At home, with a caterer who brought their own tables. We would do it again.' },
      { by: { name: 'dino.sy' }, when: '2d', body: 'We chose a small restaurant near the church so the lolas did not have to travel twice.' },
    ],
  },
];
const artId = (p) => `user-a-article-${p.key}`;
const repList = (p) => `user-a-replies-${p.key}`;
const inName = (b) => `<span style="font-weight:600;color:var(--ink)">${b.name}</span>${b.kind === 'shop' ? ` <span class="lab">${ic('badge-check', 12)} Supplier</span>` : ''}`;

const feedRow = (p) =>
  K.item(
    a(
      `<div class="row" style="align-items:flex-start"><div class="t"><span>${inName(p.by)} · ${p.when}</span><b ${WRAP}>${p.title}</b>${p.excerpt ? `<span ${WRAP}>${p.excerpt}</span>` : ''}<span>${p.tags.join(' · ')}</span></div><div class="e rowf" style="gap:4px;padding-top:24px">${ic('message-circle', 14)}${K.count(repList(p))}</div></div>`,
      K.open(artId(p)),
    ),
  );
const TAGS = ['All', ...new Set(POSTS.flatMap((p) => p.tags))];
const SORTS = ['Newest', 'Most replies'];
const tagLabel = (t) => `Tag · ${t}`;
const sortLabel = (s) => `Sort · ${s}`;
const feedFor = (tag, sort) => {
  const got = POSTS.filter((p) => tag === 'All' || p.tags.includes(tag));
  const ordered = sort === 'Newest' ? got : [...got].sort((x, y) => y.replies.length - x.replies.length);
  const id = `user-a-feed-${tag}-${sort === 'Newest' ? 'new' : 'replies'}`.toLowerCase();
  return stack(K.search(id, 'Search articles'), K.list(id, ordered.map(feedRow), { emptyWord: 'No posts match that. Try another word.' }));
};
const feed = TAGS.map((t) => K.view('user-a-tag', tagLabel(t), SORTS.map((s) => K.view('user-a-sort', sortLabel(s), feedFor(t, s), s === 'Newest')).join(''), t === 'All')).join('');

const articlesBody = `<div class="col-g" style="padding-top:8px">
<h1 class="hero-n">Articles</h1>
<div class="rowf" style="flex-wrap:wrap">${K.select({ id: 'user-a-tag-pick', options: TAGS.map(tagLabel), views: 'user-a-tag' })}${K.select({ id: 'user-a-sort-pick', options: SORTS.map(sortLabel), views: 'user-a-sort' })}</div>
<div class="rowf">${a(btn('Write a post', { icon: 'plus', rank: 'main' }), K.open('user-a-write'))}</div>
${feed}
${quiet(FINDABLE)}
<div class="rowf">${a(link('For storytellers'), K.open('user-a-creators'))}</div>
</div>`;

// One article: its words, Report, its replies, and the reply box (signed out: "Sign in to reply").
const shopCard = a(
  `<div class="card rowf" style="padding:12px;gap:12px;margin-top:8px">${mark('L', 44)}<div style="flex:1;min-width:0"><div class="q">Shop · setnayan.com</div><div class="h3">${S.shop.n}</div><div class="q">${S.shop.cat} · ${S.shop.city}</div></div>${ic('chevron-right', 18)}</div>`,
  K.go('user:Suppliers'),
);
const replyRow = (r, p) =>
  K.item(
    `<div class="row" style="align-items:flex-start">${mark(initials(r.by.name))}<div class="t"><span>${inName(r.by)} · ${r.when}</span><div ${WRAP}>${r.body}</div>${r.profileLink ? `<div class="rowf">${a(link('setnayan.com/u/bea-villanueva'), K.open('user-a-profile'))}</div>` : ''}${r.shopCard ? shopCard : ''}<div class="rowf">${a(link('Reply'), K.toast('The reply box is under the replies.'))}${a(link('Report'), K.open('user-a-report'))}</div></div></div>`,
  );
const articlePanel = (p) => {
  const id = artId(p);
  const rep = `user-a-rep-${p.key}`;
  return {
    id,
    kind: 'page',
    tab: 'Articles',
    title: 'Articles',
    body: `<div class="card pad col-g">
<div class="rowf q" style="flex-wrap:wrap">${p.by.profile ? a(link(p.by.name), K.open('user-a-profile')) : inName(p.by)}<span>· ${p.when}</span></div>
<h1 class="h2" style="line-height:1.3">${p.title}</h1>
<div class="q">${p.tags.join(' · ')}</div>
${p.body.map(para).join('')}
${quiet(FINDABLE)}
</div>
<div class="rowf">${a(link('Report', 'ellipsis'), K.open('user-a-report'))}</div>
<h2 class="h2">Replies <span class="q">${K.count(repList(p))}</span></h2>
${K.list(repList(p), p.replies.map((r) => replyRow(r, p)), { emptyWord: 'No replies yet.' })}
${K.tpl(`${id}-tpl`, `<div class="row" data-item style="align-items:flex-start">${mark('YO')}<div class="t"><span><span style="font-weight:600;color:var(--ink)">You</span> · now</span><div ${WRAP}>{{v}}</div></div></div>`)}
${K.step(rep, 1, `<div class="rowf">${a(link('Sign in to reply', 'log-in'), K.open(SIGNIN), K.next(rep, 2))}</div>`)}
${K.step(
  rep,
  2,
  stack(
    K.input({ id: `${id}-as`, label: 'Post as', placeholder: 'tagaytaybride', required: true }),
    quiet('Your name on every post and reply. Your account stays behind it, so Report still works.'),
    K.area({ id: `${id}-reply`, placeholder: 'Write a reply', required: true }),
    `<div class="rowf">${a(btn('Reply', { rank: 'main' }), K.submit(), K.add(repList(p), `${id}-reply`, `${id}-tpl`), 'data-at="end"', K.toast('Reply posted'))}</div>`,
  ),
)}`,
  };
};

// Write a post: signed out, the page first sends the person to sign in, then brings them back here.
const WR = 'user-a-write-flow';
const writePanel = {
  id: 'user-a-write',
  kind: 'page',
  tab: 'Articles',
  title: 'Write a post',
  body: `${K.step(
    WR,
    1,
    `<div class="card pad col-g"><div class="h2">Sign in to write a post</div>${quiet('Sign in or create an account first. You come straight back here to write.')}${a(btn('Sign in', { icon: 'log-in', rank: 'main', cls: 'cta' }), K.open(SIGNIN), K.next(WR, 2))}</div>`,
  )}${K.step(
    WR,
    2,
    stack(
      quiet('Text and links. No photos or videos.'),
      K.input({ id: 'user-a-write-as', label: 'Post as', placeholder: 'tagaytaybride', required: true }),
      quiet('Your name on every post and reply. Your account stays behind it, so Report still works. Suppliers always post as their shop and skip this.'),
      K.input({ id: 'user-a-write-title', label: 'Title', placeholder: 'Garden or church in Tagaytay for 150 guests?', required: true }),
      K.input({ id: 'user-a-write-tags', label: 'Tags · up to 3', placeholder: 'venues, Tagaytay' }),
      K.area({ id: 'user-a-write-body', label: 'Your post', placeholder: 'We’re torn between these two. Has anyone booked them? Paste a link as it is.', required: true, rows: 6 }),
      `<div class="card pad col-g"><div class="lab">Your links</div><div class="kv"><span>A setnayan.com link</span><b>shows as a card</b></div><div class="kv"><span>An outside link</span><b>a link only, no card</b></div>${quiet('The card is read from Setnayan’s own data for that page. Nothing is fetched from outside sites.')}</div>`,
      quiet(FINDABLE),
      a(btn('Post', { icon: 'send', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Posted. It shows in Articles at once.', { then: 'close' })),
    ),
  )}`,
};

// The shipped Report sheet (six reasons, one queue). It works signed out.
const reportPanel = {
  id: 'user-a-report',
  kind: 'sheet',
  tab: 'Articles',
  title: 'Report',
  body: `${quiet('Tell us what’s wrong with this page. Reports are private and go straight to the Setnayan team.')}
<div class="frow" style="padding:0"><div class="l">Reason</div>${K.select({ id: 'user-a-report-why', options: ['Nudity or sexual content', 'Hate or harassment', 'Violence', 'Spam or scam', 'Impersonation / not who it claims', 'Something else'], on: 'Spam or scam' })}</div>
${K.area({ id: 'user-a-report-more', placeholder: 'Add any detail (optional)', rows: 2 })}`,
  footer: a(btn('Submit report', { icon: 'flag', rank: 'main', cls: 'cta' }), K.toast('Report sent. Our team reviews every report.', { then: 'close' })),
};

// For storytellers (/creators): the earlier frame, made to work.
const plan = (name, line) => `<div class="plan"><div class="t"><b>${name}</b><span>${line}</span></div></div>`;
const creatorsPanel = {
  id: 'user-a-creators',
  kind: 'page',
  tab: 'Articles',
  title: 'For storytellers',
  body: `${pubHero({ kick: 'For storytellers', h1: 'Publish your events as Chapters', sub: 'Your edit embedded, the real suppliers behind it shoppable.', photo: 'a real event, filmed', short: true })}
${stack(a(btn('Publish your story — free', { icon: 'pen-line', rank: 'main', cls: 'cta' }), K.open(SIGNIN)), `<div class="fine">Your edit stays on your channel · Setnayan never hosts your video.</div>`)}
<div>${plan('Free', 'To publish a Chapter. Storytellers pay Setnayan nothing.')}${plan('Yours', 'Your edit stays on your channel, embedded here. You keep its monetization.')}${plan('Courted', 'Suppliers who like your audience send you discount offers.')}</div>
${stack(
  sh('Anatomy of a Chapter'),
  quiet('Every Chapter lives on your own public page: <b>setnayan.com/u/yourname</b>.'),
  rows(
    row({ t: 'The embed', s: 'Your edit plays from your own channel.' }),
    row({ t: 'Shop this event', s: 'The suppliers who made the day, as cards.' }),
    row({ t: 'Your audience layer', s: 'Followers, views and the Storyteller badge.' }),
  ),
  `<div class="rowf">${a(link('See a Chapter', 'play'), K.open('user-a-chapter-tagaytay'))}${a(link('See a storyteller’s page'), K.open('user-a-profile'))}</div>`,
)}
${stack(
  sh('Why publish here'),
  rows(
    wrow({ t: 'Suppliers court you', s: 'Discount offers for a Chapter that credits them.', chev: false }),
    wrow({ t: 'Zero setup', s: 'Paste your published edit, credit the suppliers.', chev: false }),
    wrow({ t: 'Your monetization, untouched', s: 'Views, ads and deals stay on your channel.', chev: false }),
    wrow({ t: 'Permanence, not a feed', s: 'A Chapter doesn’t scroll away.', chev: false }),
    wrow({ t: 'The Storyteller badge', s: 'Your page carries the storyteller mark.', chev: false }),
    wrow({ t: 'Featured on Discover', s: 'Standout Chapters can be featured.', chev: false }),
  ),
)}
${stack(
  sh('Who it’s for'),
  rows(
    wrow({ t: 'Wedding creators', s: 'Films, vlogs and behind-the-scenes of real wedding days.', chev: false }),
    wrow({ t: 'Travel creators', s: 'A trip, with the stays and kitchens behind it.', chev: false }),
    wrow({ t: 'Event &amp; lifestyle creators', s: 'Debuts, birthdays, food crawls, fiestas.', chev: false }),
  ),
)}
<div class="pclose"><h2>Publish your story.</h2><div class="fine">Any Setnayan account can publish a Chapter.</div><div>${a(link('See stories on Discover'), K.go('user:Front page'))}</div></div>`,
};

// A writer's public page (/u/[userSlug]) and one chapter of their story (/u/[userSlug]/c/[chapterId]).
const WRITER = 'Bea Villanueva';
const CHAPTERS = [
  {
    key: 'tagaytay',
    n: 2,
    kind: 'Wedding',
    from: 'YouTube',
    date: 'Oct 18, 2026',
    title: 'A garden wedding in Tagaytay',
    story: [
      'My cousin Lorna asked me to film her wedding in Tagaytay. It rained at noon and cleared by three, so the ceremony stayed in the garden.',
      'The part I keep rewatching is the walk from the gate. Her lola waited at the end of the aisle and did not let go of her hand.',
      'Under the film are the suppliers who made the day. Each is credited here, so you can open their page and ask them yourself.',
    ],
    suppliers: [
      [S.suppliers[0].n, 'Catering · Quezon City'],
      [S.suppliers[1].n, 'Photo &amp; Video · Quezon City'],
      [S.suppliers[2].n, 'Florist · Quezon City'],
    ],
  },
  {
    key: 'lola-rosa',
    n: 1,
    kind: 'Lifestyle',
    from: '',
    date: 'Aug 9, 2026',
    title: 'Lola Rosa’s 80th, at home',
    story: [
      'Lola Rosa turned eighty in the house where she raised five children. We set long tables in the garage and cooked what she cooks.',
      'Nobody gave a speech. Each apo brought one photo of her and said where it was taken. She corrected most of us.',
      'I wrote this one instead of filming it. Some days are better told than shown.',
    ],
    suppliers: [],
  },
];
const chapId = (c) => `user-a-chapter-${c.key}`;
const storyteller = `<span class="badge">Storyteller</span>`;
const chapterCard = (c, latest) =>
  K.item(
    a(
      `<div class="row" style="align-items:flex-start"><div class="t"><span>${[`Chapter ${c.n}`, c.kind, c.date, latest ? 'Latest' : ''].filter(Boolean).join(' · ')}</span><b ${WRAP}>${c.title}</b><span ${WRAP}>${c.story[0]}</span><span>${c.from ? 'Watch the chapter' : 'Read the chapter'}</span></div>${ic('chevron-right', 18)}</div>`,
      K.open(chapId(c)),
    ),
  );
const profilePanel = {
  id: 'user-a-profile',
  kind: 'page',
  tab: 'Articles',
  title: 'Profile',
  body: `<div class="rowf" style="gap:12px;align-items:flex-start">${`<span class="h2" style="width:64px;height:64px;border-radius:var(--r-md);background:var(--wash);display:grid;place-items:center;flex:none">BV</span>`}<div class="col-g" style="gap:4px;min-width:0"><div class="rowf" style="flex-wrap:wrap"><h1 class="h2">${WRITER}</h1>${storyteller}</div><div class="q">setnayan.com/u/bea-villanueva</div><div class="q"><b>${K.count('user-a-chapters')}</b> chapters</div></div></div>
<div class="rowf">${a(btn('Share', { icon: 'share-2' }), K.toast('Link copied'))}</div>
<div class="lab">Chapters</div>
<div class="rowf"><b>2026</b><span class="sp" style="height:1px;background:var(--line)"></span><span class="q">${K.count('user-a-chapters')} chapters</span></div>
${K.list('user-a-chapters', CHAPTERS.map((c, i) => chapterCard(c, i === 0)), { emptyWord: 'Nothing public to show yet' })}
<div class="lab">Partnered with</div>
${rows(a(row({ t: S.shop.n, s: `${S.shop.cat} · ${S.shop.city}`, lead: mark('L'), chev: true }), K.go('user:Suppliers')))}
<div class="rowf">${a(link('Report this page', 'flag'), K.open('user-a-report'))}</div>`,
};
const chapterPanel = (c) => ({
  id: chapId(c),
  kind: 'page',
  tab: 'Articles',
  title: 'Chapter',
  body: `<div class="rowf">${a(link(WRITER, 'chevron-left'), K.open('user-a-profile'))}<span class="sp"></span>${storyteller}</div>
<div class="lab">${[c.kind, c.from, c.date].filter(Boolean).join(' · ')}</div>
<h1 class="hero-n">${c.title}</h1>
${c.from ? a(`<div class="ph photo" style="height:190px;aspect-ratio:auto;margin:0;display:grid;place-items:center">${ic('play', 32)}<span class="pl">the edit, embedded from ${c.from}</span></div>`, K.toast(`The film plays from ${c.from}. Setnayan never hosts the video.`)) : ''}
${stack(...c.story.map(para))}
${
  c.suppliers.length
    ? stack(
        sh('Behind the chapter'),
        `<div class="lab">Suppliers</div>`,
        rows(...c.suppliers.map(([n, line]) => a(row({ t: n, s: line, lead: mark(n[0]), chev: true }), K.go('user:Suppliers')))),
        `<div class="rowf">${a(btn('Book through this chapter', { icon: 'arrow-right' }), K.go('user:Suppliers'))}</div>`,
        quiet('Opens the supplier’s own page. You ask and book there.'),
      )
    : ''
}
<div class="rowf">${a(btn('Share', { icon: 'share-2' }), K.toast('Link copied'))}<span class="sp"></span>${a(link('Report', 'flag'), K.open('user-a-report'))}</div>`,
});

// ═════════════════════════════ HELP ═════════════════════════════
// Every answer below is the shipped one (lib/help/topics-existing.ts), cut only where it listed prices or counts.
const PRICES = 'Current rates are on setnayan.com/pricing.';
const TOPICS = [
  {
    key: 'getting-started',
    name: 'Getting started',
    line: 'Set up your account and your first event.',
    door: ['home:Home', 'your Home'],
    answers: [
      ['Sign up as a couple', 'Tap Create account on setnayan.com and sign up with Google, with Apple, or with your email and a password. A sign-up from there is a couple’s account.'],
      ['Create your event', 'From your dashboard, start a new event. Pick the event type, enter a display name (this is what guests and suppliers see), and the date. You can change all of it later.'],
      ['Can I plan my own events if I have a shop?', 'Yes. One account can run a shop and plan events. Create an event from Events on Home, as anyone does.'],
    ],
  },
  {
    key: 'guests',
    name: 'Guest list',
    line: 'Add guests, their roles and plus-ones.',
    guides: ['guests'],
    answers: [
      ['How plus-ones work', 'Pick how many plus-ones a guest may bring and Setnayan adds a seat for each one, listed with their guest, with its own QR code. Until it is named it reads as the guest’s +1. The guest can name them on their reply, or the +1 names themselves the first time they open their invitation.'],
      ['Share an invite link', 'Each guest has their own invitation link and QR. On Guests, tap a guest’s Invite to copy their link or a ready message, or to share the message with their ticket.'],
      ['Re-issue a guest’s QR code', 'If a guest loses their link or shares it, make them a new one. On Guests, open the guest’s card, tap New QR on their ticket, then Make a new QR. Their old QR and link stop working right away.'],
    ],
  },
  {
    key: 'invitations',
    name: 'Event Hub',
    line: 'Your invitation page and its QR codes.',
    answers: [
      ['What is the Event Hub?', 'Your Event Hub is the page at setnayan.com/your-slug where every invitation leads. Guests land there when they tap their personal link or scan their QR. It shows your event details, an RSVP form, a countdown, the venue map, the dress code, and more.'],
      ['Can my Event Hub have its own domain?', 'No. Your Event Hub always lives on its setnayan.com address, the one in every guest’s personal link and QR.'],
    ],
  },
  {
    key: 'guest-getting-started',
    name: 'Got an invite?',
    line: 'Open an invitation and send your reply.',
    answers: [
      ['How to open your Setnayan invite', 'Scan the QR code on your invitation card with your phone’s camera. It opens your own personal invitation page. Bookmark it: that’s your one place for everything about the event (schedule, venue, RSVP, your seat).'],
      ['How to RSVP', 'Open your invitation and tap Reply on the Will you join us? card. Pick your answer, name your plus-ones if you may bring any, and send. You can change your reply with Change my reply until the couple’s reply-by date.'],
      ['I lost my invite link', 'Message the couple. They can send your link again from their guest list, or make you a new QR. The old link then stops working.'],
    ],
  },
  {
    key: 'about-setnayan',
    name: 'About Setnayan',
    line: 'What Setnayan is and what is free.',
    pages: true, // each answer also has its own address: /help/<slug>
    answers: [
      ['What is Setnayan?', 'Setnayan (SET-na-yan, from Tagalog “I-set na ’yan”: “let’s get that set”) is a Philippines-first platform for life’s events: one free account to plan each one, run the day and keep it for life. It runs weddings, debuts, christenings, birthdays, graduations, anniversaries, reunions, corporate events, wakes and more. Planning is free with no guest limit, you book verified Filipino suppliers and pay them directly, and everything you make gathers into your Memories.', 'what-is-setnayan'],
      ['Is Setnayan free for couples?', `Starting is free, with no card and no guest limit. The schedule, budget, guest list, seat plan and its 3D walkthrough, mood board, RSVP with a QR code for every guest, and the Event Hub are all free with every account. Optional paid plans and services are priced individually. You only pay for what you choose to add. ${PRICES}`, 'is-setnayan-free-for-couples'],
      ['Who do I pay when I book a supplier?', `You pay your supplier directly, and Setnayan never touches that money. Setnayan earns from the optional plans and services couples choose to buy and from its services to suppliers. ${PRICES}`, 'does-setnayan-take-commission'],
      ['How are suppliers verified on Setnayan?', 'Suppliers send their business papers (DTI or SEC registration, BIR 2303, a Mayor’s or Business Permit and the owner’s ID) and a Setnayan admin checks them before the shop is verified. Verification is free: no listing fee and no badge fee.', 'how-are-vendors-verified'],
      ['What languages does Setnayan support?', 'Setnayan is in English. The feature pages also have Tagalog versions.', 'what-languages-does-setnayan-support'],
      ['How do I contact Setnayan support?', 'Send a message with the contact form on setnayan.com/help. Pick what it is about (couple, supplier, guest, billing, a bug, an idea or something else) and it reaches the Setnayan team. A person replies by email.', 'how-to-contact-support'],
      ['Is Setnayan open now?', 'Yes. Anyone can sign up free at setnayan.com and start planning any event type Setnayan offers, and suppliers can open a shop from setnayan.com/for-suppliers.', 'when-does-setnayan-launch'],
    ],
  },
];
const ABOUT = TOPICS.find((t) => t.key === 'about-setnayan');
const topicId = (t) => `user-a-topic-${t.key}`;
const helpPageId = (slug) => `user-a-help-${slug}`;
const MSG = 'user-a-help-message';

// The guides: a guide's steps are its page's own tour (lib/tours.ts), read word for word.
const GUIDES = [
  {
    key: 'guests',
    title: 'Make your guest list',
    shot: 'the Guests page',
    steps: [
      ['List, Map and ⚙', 'List is everyone. Map groups them by side, role or group. ⚙ holds your RSVP: what it asks and the reply-by date.'],
      ['Who is coming', 'Attending, declined, still to reply. Tap a number to see just them.'],
      ['One row per guest', 'Tap a name to open their card. Message and Edit sit on the row.'],
      ['Sort, select, add', 'Group the list by role, last name, side, group or reply. Select picks several at once. The other ways to add a guest are here too.'],
      ['You’re set', 'Each guest’s reply lands on their row.'],
    ],
  },
  {
    key: 'seat-plan',
    title: 'Set up your seat plan',
    shot: 'the seat plan',
    steps: [
      ['Auto arrange', 'One tap seats everyone by group and side. Don’t like it? Undo, or move anyone yourself.'],
      ['Who still needs a seat', 'Tap a name, then Move to a table. Rules ▾ keeps a group together or apart.'],
      ['One plan, three views', '2D here, the same room in 3D, or a list by table. ⋯ adds a table and shares or prints the plan.'],
      ['You’re set', 'On the day, each guest’s own page shows their table.'],
    ],
  },
  {
    key: 'budget',
    title: 'Make your budget',
    shot: 'the Budget page',
    steps: [
      ['Target · Agreed · Paid · Owed', 'The numbers up top are the sum of the list below. Nothing is typed here.'],
      ['One list, one truth', 'Booked suppliers, what you bought here, and your own expenses. Tap a supplier to see every payment and record one. Owed moves the moment you do.'],
      ['Add anything else', '＋ Add expense for what you pay outside Setnayan. No Save button: it keeps as you type.'],
      ['You’re set', 'When a payment is due, Today says so.'],
    ],
  },
];
const guideId = (g) => `user-a-guide-${g.key}`;
const stepsLine = (g) => `${g.steps.length} steps`;
const minutesLine = (g) => `about ${Math.max(1, Math.ceil(g.steps.length / 2))} minutes`;
const guideRow = (g) => a(wrow({ t: g.title, s: stepsLine(g), lead: bookMark }), K.open(guideId(g)));

/** "Did this answer it?" Yes / No, then the line the shipped page says. One name per place it is drawn. */
const feedback = (name, question = 'Did this answer it?') =>
  `${K.step(name, 1, stack(quiet(question), `<div class="eq">${a(btn('Yes', { icon: 'check' }), K.next(name, 2))}${a(btn('No', { icon: 'x' }), K.next(name, 3))}</div>`))}${K.step(name, 2, quiet('Thanks.'))}${K.step(
    name,
    3,
    stack(quiet('Sorry about that. Ask another way, or message us and a person will help.'), `<div class="rowf" style="flex-wrap:wrap">${a(btn('Ask another way', { icon: 'rotate-ccw' }), K.go('user:Help'))}${a(btn('Message us', { icon: 'message-square' }), K.open(MSG))}</div>`),
  )}`;
/** One answer in a topic: it opens in place, one at a time, with its door and Yes / No. */
const answer = (t, [q, body], i) =>
  `<details name="user-a-acc-${t.key}"><summary class="frow" style="list-style:none;cursor:pointer"><div class="l">${q}</div>${ic('chevron-down', 18)}</summary><div class="col-g" style="padding:0 14px 14px">${para(body)}${
    t.door ? `<div class="rowf">${a(btn('Take me there', { icon: 'arrow-right' }), K.go(t.door[0]))}</div>${quiet(`Opens ${t.door[1]}.`)}` : ''
  }${feedback(`user-a-fb-${t.key}-${i}`)}</div></details>`;
const topicPanel = (t) => ({
  id: topicId(t),
  kind: 'page',
  tab: 'Help',
  title: t.name,
  sub: t.line,
  body: `${t.guides ? stack(sh('Guides'), rows(...GUIDES.filter((g) => t.guides.includes(g.key)).map(guideRow))) : ''}
${stack(sh('Answers'), `<div class="card rows">${t.answers.map((x, i) => answer(t, x, i)).join('')}</div>`)}`,
});
const topicsPanel = {
  id: 'user-a-help-topics',
  kind: 'page',
  tab: 'Help',
  title: 'Topics',
  body: `${quiet(`${K.count('user-a-topics')} topics`)}
${K.list('user-a-topics', TOPICS.map((t) => K.item(a(row({ t: t.name, chev: true }), K.open(topicId(t))))))}
${quiet('Prototype: a few topics of the signed-in help. Signed out, this list holds About Setnayan and nothing else.')}`,
};
const guidePanel = (g) => ({
  id: guideId(g),
  kind: 'page',
  tab: 'Help',
  title: 'Guide',
  action: a(ib('ellipsis'), K.open('user-a-guide-more'), 'aria-label="More"'),
  body: `<div class="lab">Guide · Hosts</div>
<h1 class="hero-n">${g.title}</h1>
${quiet(`${stepsLine(g)} · ${minutesLine(g)}`)}
${g.steps
  .map(
    ([t, body], i) =>
      `<div class="rowf" style="align-items:flex-start;gap:12px">${mark(i + 1, 32)}<div class="col-g" style="gap:4px;flex:1;min-width:0"><h2 class="h2">${t}</h2><p class="q">${body}</p>${i === 0 ? `<div class="ph photo" style="height:160px;aspect-ratio:auto;margin:8px 0 0"><span class="pl">${g.shot}, as it looks in the app</span></div>` : ''}</div></div>`,
  )
  .join('')}
<div class="card pad">${feedback(`user-a-fb-guide-${g.key}`, 'Did this help?')}</div>
${a(btn('Ask a question', { icon: 'message-square' }), K.open(MSG))}
${quiet('“Take me there” shows at the thumb when Help was opened from an event. With no event, there is no door to guess.')}`,
});
const guideMorePanel = {
  id: 'user-a-guide-more',
  kind: 'sheet',
  tab: 'Help',
  title: 'This guide',
  body: rows(a(row({ t: 'Report a problem', s: 'Something here is wrong or out of date.', lead: `<span class="av">${ic('flag', 18)}</span>`, chev: true }), K.open(MSG))),
};
// One answer on its own address (/help/<slug>): the trail, the answer, the rest of its topic.
const helpPage = ([q, body, slug]) => ({
  id: helpPageId(slug),
  kind: 'page',
  tab: 'Help',
  title: 'Help',
  body: `<div class="rowf q" style="flex-wrap:wrap">${a(link('Help'), K.go('user:Help'))}<span>/</span>${a(link(ABOUT.name), K.open(topicId(ABOUT)))}</div>
${sh(q)}
${para(body)}
${stack(sh(`More in ${ABOUT.name}`), rows(...ABOUT.answers.filter((x) => x[2] !== slug).map((x) => a(wrow({ t: x[0] }), K.open(helpPageId(x[2]))))))}
<div class="rowf" style="flex-wrap:wrap">${a(link('All help topics', 'chevron-left'), K.open('user-a-help-topics'))}<span class="sp"></span>${a(link('Still stuck? Contact support'), K.open(MSG))}</div>`,
});
// Message us: the shipped form, in the one sheet. A person replies by email (never SMS).
const messagePanel = {
  id: MSG,
  kind: 'sheet',
  tab: 'Help',
  title: 'Message us',
  body: `${quiet('A person replies by email.')}
${K.input({ id: 'user-a-msg-email', label: 'Your email', type: 'email', placeholder: 'you@example.com', required: true })}
${K.input({ id: 'user-a-msg-name', label: 'Your name (optional)' })}
<div class="col-g" style="gap:6px"><span class="lab">Topic</span><div class="rowf">${K.select({ id: 'user-a-msg-topic', options: ['Choose one (optional)', 'I’m a couple planning an event', 'I’m a supplier', 'I’m a guest invited to an event', 'Billing or payments', 'Bug report', 'Feature request', 'Other'] })}</div></div>
${K.input({ id: 'user-a-msg-subject', label: 'Subject', placeholder: 'One sentence about what’s up', required: true })}
${K.area({ id: 'user-a-msg-body', label: 'Message', placeholder: 'Anything that helps us help you: the page you were on, what you expected, what happened.', required: true, rows: 4 })}`,
  footer: a(btn('Send message', { icon: 'mail', rank: 'main', cls: 'cta' }), K.submit(), K.toast('Thanks. We got your message and will reply by email.', { then: 'close' })),
};

const messageRow = rows(a(row({ t: 'Message us', s: 'A person from Setnayan replies.', lead: `<span class="av">${ic('message-circle', 18)}</span>`, chev: true }), K.open(MSG)));
const helpBody = `<div class="col-g" style="padding-top:8px">
<h1 class="hero-n">Help</h1>
${quiet('Ask it your way. English or Tagalog.')}
${K.search('user-a-help-answers', 'Ask a question')}
${K.list(
  'user-a-help-answers',
  ABOUT.answers.slice(0, 4).map((x) => K.item(a(wrow({ top: `Help · ${ABOUT.name}`, t: x[0] }), K.open(helpPageId(x[2]))))),
  { emptyWord: 'We don’t have an answer for that yet. Questions we can’t answer yet go to the team, so we can write one.' },
)}
<div class="rowf" style="flex-wrap:wrap">${K.pills('user-a-help-who', ['Signed out', 'Signed in'])}<span class="lab" style="flex:1;min-width:150px">Prototype only. Help answers for the active account; the app has no switch.</span></div>
${K.view(
  'user-a-help-who',
  'Signed out',
  stack(
    `<div class="rowf q" style="flex-wrap:wrap"><span>Answers about Setnayan</span>${a(link('Sign in for your own event or shop'), K.open(SIGNIN))}</div>`,
    sh('Topics'),
    rows(a(row({ t: ABOUT.name, chev: true }), K.open(topicId(ABOUT)))),
  ),
  true,
)}
${K.view(
  'user-a-help-who',
  'Signed in',
  stack(
    quiet('Answers for your account'),
    sh('Start here'),
    rows(...GUIDES.map(guideRow)),
    sh('Topics', a(`<span>All ${K.count('user-a-topics')}</span>`, K.open('user-a-help-topics'))),
    rows(...TOPICS.slice(0, 3).map((t) => a(row({ t: t.name, chev: true }), K.open(topicId(t))))),
  ),
)}
${messageRow}
</div>`;

// ═════════════════════════════ what the module gives ═════════════════════════════
export const tabs = [
  { name: 'Articles', body: articlesBody },
  { name: 'Help', body: helpBody },
];
export const panels = [
  ...POSTS.map(articlePanel),
  writePanel,
  reportPanel,
  creatorsPanel,
  profilePanel,
  ...CHAPTERS.map(chapterPanel),
  ...ABOUT.answers.map(helpPage),
  topicsPanel,
  ...TOPICS.map(topicPanel),
  ...GUIDES.map(guidePanel),
  guideMorePanel,
  messagePanel,
];
