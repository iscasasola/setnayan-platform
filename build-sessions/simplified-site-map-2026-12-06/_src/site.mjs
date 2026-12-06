// Reads the audit's SITE.draft.md (one row per URL) and places every row under ONE home.
// Nothing here invents a URL: the rows come from SITE.draft.md; this file only adds, per kept row,
// WHERE it lives in the target (group) and HOW it opens (kind). A row this file forgets is reported, never dropped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.join(HERE, '..', '..', 'consolidation-audit-2026-12-06', 'SITE.draft.md');

const cells = (line) => line.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replace(/\\\|/g, '|'));
const unq = (s) => s.replace(/^`|`$/g, '');

export function readSite() {
  const out = { public: [], guest: [], 'app/host': [], supplier: [], admin: [], redirects: [] };
  let sec = null;
  for (const line of fs.readFileSync(SITE, 'utf8').split('\n')) {
    const h = line.match(/^## (public|guest|app\/host|supplier|admin) \(/);
    if (h) { sec = h[1]; continue; }
    if (/^## Redirect-only/.test(line)) { sec = 'redirects'; continue; }
    if (/^## /.test(line)) { sec = null; continue; }
    if (!sec || !line.startsWith('| `')) continue;
    const c = cells(line);
    if (sec === 'redirects') out.redirects.push({ url: unq(c[0]), area: c[1], target: unq(c[2]), where: c[3], verdict: c[4] });
    else out[sec].push({ url: unq(c[0]), lane: c[2], verdict: c[3].replace(/ .*/, ''), target: unq(c[4] || ''), reason: c[5] || '' });
  }
  return out;
}

// ───────── how a kept URL opens in the target ─────────
export const KINDS = {
  home: ['Home', 'The one home, or one of its tabs.'],
  view: ['View', 'A view inside a tab: same screen, a selector or a URL parameter picks it.'],
  sheet: ['Sheet', 'Opens on top of the home as a Sheet. Its URL stays as a deep link that opens the same sheet.'],
  rise: ['Rise', 'A full tool. Opens as a RiseScreen over the home; its URL is a deep link to it.'],
  page: ['Page', 'A page of its own, reached from the top bar, the footer or a link.'],
  link: ['Link', 'A link with a token (email, QR, poster). Valid goes straight in; ended and used share one card (W2).'],
  step: ['Step', 'One step of a step-by-step flow (K4).'],
  print: ['Print', 'A print sheet.'],
  inner: ['Inside', 'Not a place of its own: a pop-up twin, a slot clearer, a cached copy or an internal route.'],
  held: ['Held', 'Kept by an owner ruling for the events that still need it. Not redrawn.'],
  fwd: ['301', 'The address stays alive only as a forward, one hop, to this home.'],
  merge: ['Merge', 'Its job moves into this home first, then the address forwards (301).'],
};

/** Placement DSL: `#key|Title|blurb` opens a group; then one `kind url` per line. `~` is the area's base path. */
function parse(dsl, base) {
  const groups = [];
  for (const raw of dsl.trim().split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) { const [key, title, blurb = ''] = line.slice(1).split('|'); groups.push({ key, title, blurb, rows: [] }); continue; }
    const sp = line.indexOf(' ');
    groups.at(-1).rows.push({ kind: line.slice(0, sp), url: line.slice(sp + 1).replace(/^~/, base) });
  }
  return groups;
}

const HOST = parse(`
#today|Today|Approved 3 Dec: the event on top as five facts, each a door (days to go · coming · to pay · next on the schedule · your plan), then Needs you today. Budget and Schedule open from their fact.
home ~
view ~/budget
view ~/schedule
sheet ~/find-date
rise ~/date-selection
sheet ~/activity
sheet ~/clearance
sheet ~/documents
merge ~/contracts
merge ~/paperwork
merge ~/orders
sheet ~/nikah
sheet ~/refer
sheet ~/details
sheet ~/details/field/[row]
inner ~/details/(.)field/[row]
inner ~/apple-pro
#guests|Guests|Approved 1 Dec: "Needs you" first, Seats on the top row for weddings, Map in the filter sheet, March in ⚙.
home ~/guests
view ~/guests?gview=seats
view ~/hosts
view ~/people
view ~/sponsors
sheet ~/guests/invite
sheet ~/guests/send
sheet ~/guests/claims
sheet ~/guests/souvenirs
sheet ~/guests/tea-ceremony
sheet ~/access-requests
sheet ~/event-qr
rise ~/guests/checkin
rise ~/guests/import
rise ~/seating/walkthrough
print ~/seating/chart
link /host/accept/[token]
#suppliers|Suppliers|Approved 3 Dec: one page with Find and My list. A booking is made only in chat (Lock this deal, then the reservation fee). The rail shows no rows under Suppliers.
home ~/vendors
sheet ~/vendors/categories
view ~/manpower
sheet ~/contracts/[contractId]
sheet ~/disputes
sheet ~/vendors/[vendorId]/review
sheet ~/vendors/packages/[bookingId]
sheet /proposals/[publicId]
rise ~/vendors/[vendorId]/workspace
#chat|Chat, on the top bar|Ruled 3 Dec with the Suppliers page: chat stays on the top bar, on every tab.
view ~/messages
rise ~/messages/[threadId]
rise ~/studio/playlist
inner ~/messages/(..)vendors/[vendorId]/workspace
#hub|Hub|Approved 1 Dec: the page edited in place, with View · Share · Tools. One door into the Maker, launch?open=<row>.
home ~/launch
rise ~/invitation
print ~/invitation/print
rise ~/story
rise ~/studio/save-the-date
step ~/studio/save-the-date/stamp
rise ~/website/living-hero
sheet ~/website/stories
held ~/studio/guest-columns
#tools|Hub › Tools|Approved 1 Dec: services, Prints and Studio open from Hub › Tools, not from Today. The drawn grid: Logo · Palette and dress code · Love story · Prints · QR look · Live stream · Music · Video booth · Setnayan AI · E-Gifts · Event services.
rise ~/monogram
rise ~/studio/mood-board
sheet ~/website/our-story
rise ~/prints
sheet ~/pabuya
sheet ~/studio/website-pro
sheet ~/studio/about/[addon]
sheet ~/orders/[orderId]
sheet ~/studio/live-studio-control
rise /panood/control/[eventId]
inner /panood/program/[eventId]
print ~/studio/panood/cameras/print
held ~/studio/panood/cameras
held ~/studio/panood/setup
held ~/studio/panood/setup/venue-check
held ~/studio/pakanta
held ~/studio/patiktok
held ~/studio/patiktok/[templateId]
held ~/studio/patiktok/booth
#memories|Memories|Approved 1 Dec, unchanged: this event's photos and clips, with the Papic block on top.
home ~/memories
view ~/alaala
sheet ~/alaala/assignments
sheet ~/memories/download-all
sheet ~/studio/photo-delivery
sheet ~/studio/papic/crew
print ~/studio/papic/crew/poster
sheet ~/studio/papic/moderation
sheet ~/studio/papic/recap
rise ~/live
rise ~/memories/thank-you
#myhome|My Home|Approved 2 Dec: a home of its own, not an account row. Its bar: Home · People · Memories · Discover.
home /dashboard
view /dashboard?hub=1
view /dashboard/search
sheet /dashboard/people/[dependentId]
sheet /dashboard/samahan/[communityId]
sheet /dashboard/samahan/new
sheet /dashboard/notifications
rise /dashboard/life-flash
rise /dashboard/create-event
inner /dashboard/(.)create-event
#photo|My Home: the photo and ⚙|Approved 2 Dec: the photo opens the shipped account sheet, unchanged (Switch to · Billing and receipts · Appearance · Help · Show me around · Sign out). ⚙ My Home holds Profile, Public page, Shops and Your story.
sheet /dashboard/profile
sheet /dashboard/billing
sheet /dashboard/creator
`, '/dashboard/[eventId]');

const SUPPLIER = parse(`
#today|Today|Approved 1 Dec: the to-do list. It wears the checklist icon and holds no reply rows.
home ~
inner ~  (@rise/page.tsx)
inner ~/[...rest]
inner ~/[...rest]  (@rise)
#top|Top bar: chats, the bell, the photo|Approved 1 Dec: ✉ chats shows no number. The photo holds only Settings, My Home and Sign out. There is no Menu place.
view ~/messages
rise ~/messages/[threadId]
sheet ~/notifications
sheet ~/settings
inner ~/messages/(..)clients/[eventId]
inner ~/(.)settings
#clients|Clients|Approved 1 Dec: the only tab with an unread count; a one-tap calendar. Its ⚙ holds Money, Chat forms and Phone calendar.
home ~/customers
view ~/on-the-day
sheet ~/clients/[eventId]
sheet ~/clients/[eventId]/challenge-photos
sheet ~/clients/[eventId]/cocktail
sheet ~/clients/[eventId]/editorial-media
sheet ~/clients/[eventId]/mood-board
sheet ~/clients/[eventId]/production-sheet
sheet ~/clients/[eventId]/seat-plan
sheet ~/clients/[eventId]/their-event/[part]
sheet ~/contracts/[contractId]
sheet ~/contracts/new
sheet ~/disputes
sheet ~/invite
sheet ~/booking-fees
sheet ~/booking-fees/[orderId]
rise ~/on-the-day/live/[eventId]
rise ~/on-the-day/live/[eventId]/papic
inner ~/customers  (@client/page.tsx)
inner ~/customers/(..)clients/[eventId]
#cards|Service cards|Approved 1 Dec: the cards list and one "Add a service card". Its ⚙ holds Bundles · Offers · Card forms · Payment plans · Categories · Trade requests · Tools.
home ~/services
view ~/services/their-work
sheet ~/packages
sheet ~/attributes
sheet ~/services/requests
sheet ~/services/requests/[requestId]
rise ~/services/[serviceId]
rise ~/services/new
rise ~/services/new/[category]
rise ~/packages/[packageId]
inner ~/(.)services/[serviceId]
inner ~/(.)services/new
inner ~/(.)services/new/[category]
#shop|Shop|Approved 1 Dec: the public page edited in place, plus a six-tool grid: Business · Promote · Toolkit · Badges · Plan · Settings. Settings holds Your page · Papers · Getting paid · Notifications · Team · More tools · Help · Account.
home ~/shop
view ~/shop/business
view ~/shop/promote
view ~/shop/store
sheet ~/shop/store/[shelf]
sheet ~/shop/store/[shelf]/[item]
sheet ~/shop/badges
sheet ~/subscription
sheet ~/profile
sheet ~/team
rise ~/website
sheet ~/spaces
sheet ~/creators
sheet ~/partnerships
sheet ~/recommendations
sheet ~/deep-search
sheet ~/track-record
sheet ~/theft-watch
sheet ~/repertoire
sheet ~/activities
sheet ~/lines
print ~/shop/qrs/[code]
held ~/manpower
inner ~/(.)profile
inner ~/(.)website
inner ~/(.)team
inner ~/(.)subscription
inner ~/(.)track-record
inner ~/(.)theft-watch
#portfolio|Portfolio|Approved 1 Dec: unchanged.
home ~/collections
view ~/collections/albums
sheet ~/moodboard-library
#open|The way in|Opening a shop, one question per step.
step /open-shop
step /open-shop/logo
step /open-shop/invite
`, '/vendor-dashboard');

const GUEST = parse(`
#hub|The one link|/[slug] is the whole of it. A guest never signs in.
home /[slug]
#ontop|Opens on top of the Event Hub|Reply, seat, venue, gifts, the list of everyone. Each address stays as a deep link that opens the same sheet.
sheet /[slug]/invite/reply
step /[slug]/invite/enter
sheet /[slug]/find-seat
sheet /[slug]/everyone
sheet /[slug]/pabuya
sheet /[slug]/request
rise /[slug]/venue
rise /[slug]/avatar
print /[slug]/print
inner /[slug]/cached/[key]
#photos|Photos (Papic)|The one camera and the guest's own photos.
rise /papic/guest
sheet /papic/pool
rise /papic/decorate
inner /papic/(.)pool
inner /papic/(.)decorate
inner /papic/[...rest]
#links|Links with a token|Printed QR codes, posters and emailed links. They all get the one token look (W2), then land on the Event Hub with the right sheet open.
link /[slug]/invite
link /[slug]/welcome
link /[slug]/seat
link /join/[eventId]
step /join/[eventId]/connect/confirm
step /join/[eventId]/set-password
step /join/[eventId]/success
link /papic/join/[token]
link /papic/me/[token]
link /papic/seat/[token]
link /papic/claim/[token]
link /papic/order/[token]
link /papic/demo/[token]
link /claim/[token]
link /samahan/join/[token]
link /join/crew/[token]
link /panood/cam/[token]
#pay|Pay and receipts|No account needed. One payment page, one receipt look (W12).
page /pay/[reference]
page /receipts/[receiptId]
page /receipts/order/[orderId]
page /receipts/payment/[paymentId]
#venue|Screens at the venue|Shared screens, not a guest's phone.
page /live
page /live/screen
page /wall/[eventId]
`, '');

const VISITOR = parse(`
#home|Home and Start|Approved 20 Nov: the front page. Start is the first row of the menu and the page's own event-type picker.
home /
page /start
#features|Features|One page per feature. Every demo opens from the feature it shows.
page /features
page /features/[slug]
page /tl/features
page /tl/features/[slug]
page /papic
page /pa3d
page /sample
page /sample/hub/[guestKey]
link /papic/try
link /pa3d/try
link /3d_plan/demo/[token]
link /panood/demo/[token]
#pricing|Pricing|Prices are read from the catalogues, never typed.
page /pricing
merge /pricing/plan
#suppliers|Suppliers|The public directory and each shop's public page.
page /suppliers
page /suppliers/[event]/[category]
page /suppliers/[event]/[category]/[city]
page /v/[slug]
page /v/[slug]/booth
page /v/[slug]/story/[eventSlug]
page /v/[slug]/guest-review
page /explore/compare
#articles|Articles|Articles and the people who write them.
page /articles
page /articles/[slug]
page /articles/write
page /creators
page /u/[userSlug]
page /u/[userSlug]/c/[chapterId]
#help|Help|Answers, guides and topics.
page /help
page /help/[slug]
page /help/guides/[key]
page /help/topics
page /help/topics/[key]
#signin|Sign in and sign up|Approved 24 Nov: one sign-in card (Google · Apple · Use email) and a Create account card. W11 proposes one door for both.
page /login
page /signup
step /signup/you
page /forgot-password
page /reset-password
#start|Start an event|Ruled 25 Oct: the type picker, then each type's own steps. An event can be made with no account; saving it links by signing in.
step /onboarding/[type]
step /onboarding/wedding
step /onboarding/simple
#footer|Footer|Doors for the other people, the brand pages and the legal pages.
page /for-suppliers
page /for-coordinators
page /about
page /tl/about
page /our-story
page /download
page /terms
page /privacy
page /privacy/google-access
page /refunds
page /cookies
page /acceptable-use
#others|Links for other people|SITE.draft lists these under public. They belong to a supplier or a signed-in host, and are cross-listed on that person's board.
link /i/[slug]
link /vendor/claim/[token]
step /vendor/claim/[token]/finalize
link /vendor/fit/[ref]
link /vendor/lock/[token]
page /samahan/chat/[threadId]
page /samahan/chat/new
#internal|Not a place|Internal routes. No person is sent here.
inner /web-only
inner /demo-capture/[slug]
inner /sample/[...rest]
inner /v/[slug]/cached
`, '');

const ADMIN = parse(`
#focus|Focus|The home. Queues first: what needs you now.
home ~
#work|Work|Every queue in one list, picked by Kind ▾. Messages sit beside it.
home ~/work
view ~/help
sheet ~/demo-vendors/inquiries/[threadId]
sheet ~/editorial-review/[editorialId]
sheet ~/force-majeure/[flagId]
held ~/work?view=music-maker
#money|Money|To approve, records, prices, offers.
home ~/money
view ~/payments
view ~/pricing
view ~/offers
sheet ~/discount-codes/new
sheet ~/discount-codes/[id]/edit
#people|People|Look up, papers, ties. One record per person, shop, event and venue.
home ~/directory
view ~/accounts
view ~/verify
view ~/verification-docs
view ~/vendor-partnerships
sheet ~/users/[userId]
sheet ~/vendors/[vendorProfileId]
sheet ~/vendors/[vendorProfileId]/edit
sheet ~/vendors/[vendorProfileId]/plan
sheet ~/vendors/[vendorProfileId]/team
sheet ~/events/[eventId]
sheet ~/venues/new
sheet ~/venues/[id]
#catalogue|Catalogue|Services, Studio, and how the app finds things.
home ~/catalogue
view ~/categories
view ~/categories/requests
view ~/budget-planner
view ~/studio
view ~/studio?tab=fabric-types
view ~/studio?tab=makers
view ~/ugat
view ~/ugat?tab=brain
sheet ~/categories/requests/[requestId]
rise ~/ugat/map
held ~/studio?tab=patiktok
#insights|Insights|Numbers and problems.
home ~/app-performance
view ~/app-performance?tab=offline
#setup|Setup|Under the avatar: team, switches, business, help.
view ~/team
view ~/admin-log
view ~/switches
view ~/business
view ~/help/guides
`, '/admin');

/** Forwards whose target is not a kept URL of the same area: where they are listed. */
const FWD_GROUP = {
  public: { '/api/v1': 'internal', '/v/[slug]/dates': 'suppliers', '/vendor-invite/[slug]': 'suppliers' },
  'app/host': { '/dashboard/[eventId]/event-page': 'hub', '/dashboard/[eventId]/studio/[addon]': 'tools' },
  supplier: {}, guest: {}, admin: {},
};

/** Owner, 6 Dec, D-M7 yes ("Yes, one Documents page"): three host pages become sections of Documents (report § 8.6). */
export const DOCUMENTS = '/dashboard/[eventId]/documents';
export const DOC_SECTION = {
  '/dashboard/[eventId]/contracts': 'Supplier contracts',
  '/dashboard/[eventId]/paperwork': 'Paperwork',
  '/dashboard/[eventId]/orders': 'Your services (orders)',
};

/** A kept row that a § 5 / § 7.4 / § 8 question would change. Shown beside the row, never applied. */
export const IF_YES = {
  '/signup': 'D-W11 yes: forwards to /login (one door).',
  '/onboarding/simple': 'D-W9 yes: forwards into /onboarding/[type].',
  '/dashboard/create-event': 'D-W9 yes: forwards into /onboarding/[type].',
  '/pricing/plan': 'Owner, 6 Dec, own words: "remove pricing quiz". Removed; this address forwards 301 to /pricing.',
  '/papic': 'Owner, 6 Dec, own words: its Papic demo stays, with 5 demo credits; photos are not saved.',
  '/papic/demo/[token]': 'Owner, 6 Dec, own words: the Papic demo stays, with 5 demo credits; photos are not saved.',
  '/sample': 'Owner, 6 Dec, own words, D-P3: "stay but update it." It moves into the public shell; each persona opens what that person sees today. Drawn on draw-demos.html, for the owner\'s OK.',
  '/sample/hub/[guestKey]': 'Owner, 6 Dec, own words, D-P3: "stay but update it." The guest persona opens the guest Event Hub as it is today, from the fixtures.',
  '/pa3d/try': 'Owner, 6 Dec, own words, D-P3: "stay but update it." It shows the 3D plan as it looks now. Drawn on draw-demos.html, for the owner\'s OK.',
  '/3d_plan/demo/[token]': 'Owner, 6 Dec, own words, D-P3: "stay but update it." The QR leg wears the shared token-landing look (W2).',
  '/panood/demo/[token]': 'Owner, 6 Dec, own words, D-P3: "stay but update it." The live-stream demo leg stays.',
  '/papic/try': 'Owner, 6 Dec, own words: the Papic demo stays, with 5 demo credits, and its photos are not saved (D-P3, answered for Papic only).',
  '/our-story': 'Owner, 6 Dec ("Keep about remove our story", row parked on PR #8811): stops being a page and forwards to /about, 301.',
  '/[slug]/pabuya': 'Ruled 30 Sep: renamed to "gifts" with a permanent forward, in the one rename build before the Apple check. D-R6 names "e-gifts" instead.',
  '/dashboard/[eventId]/pabuya': 'Title says the retired word; the page is E-Gifts.',
  '/dashboard/[eventId]/monogram': 'D-R6 yes: renamed logo-maker, the old address forwards.',
  '/dashboard/[eventId]/documents': 'Provisional, 6 Dec (the checker\'s recommendation, not yet reviewed by the owner): Documents folds into Today, not Suppliers. It holds three sections: contracts, paperwork and orders (D-M7 yes).',
  '/dashboard/[eventId]/sponsors': 'Provisional, 6 Dec (the checker\'s recommendation, not yet reviewed by the owner): a filter on the one guest list (25 Nov: a sponsor is a guest with the sponsor role), not a third Guests · Seats choice.',
  '/dashboard/[eventId]/studio/guest-columns': 'Provisional, 6 Dec (the checker\'s recommendation, not yet reviewed by the owner): not drawn or built while GUEST_COLUMNS_ENABLED and the privacy control are off. When they are switched on, it folds into Hub.',
  '/dashboard/[eventId]/manpower': 'Provisional, 6 Dec (the checker\'s recommendation, not yet reviewed by the owner): a view under Suppliers. What the host pays their own crew is read by the one budget reader.',
  '/dashboard/[eventId]/contracts': 'Ruled 6 Dec, D-M7 yes: the Supplier contracts section of Documents. This address forwards to that section, 301, one hop.',
  '/dashboard/[eventId]/paperwork': 'Ruled 6 Dec, D-M7 yes: the Paperwork section of Documents. This address forwards to that section, 301, one hop.',
  '/dashboard/[eventId]/orders': 'Ruled 6 Dec, D-M7 yes: the Your services (orders) section of Documents. This address forwards to that section, 301, one hop.',
  '/dashboard/[eventId]/studio/panood/setup': 'D-M12 yes: retired if the roam flag stays on.',
  '/dashboard/[eventId]/studio/panood/setup/venue-check': 'D-M12 yes: retired if the roam flag stays on.',
  '/dashboard/[eventId]/studio/panood/cameras': 'D-M12 yes: retired if the roam flag stays on.',
  '/dashboard/[eventId]/studio/panood/cameras/print': 'D-M12 yes: retired if the roam flag stays on.',
  '/vendor-dashboard/website': 'D-M8 yes: one shop editor with /shop and /profile.',
  '/vendor-dashboard/profile': 'D-M8 yes: one shop editor with /shop and /website.',
  '/vendor-dashboard/collections/albums': 'D-M9 yes: one albums list with services/their-work.',
  '/vendor-dashboard/services/their-work': 'D-M9 yes: one albums list with collections/albums.',
  '/admin/discount-codes/new': 'D-M10 yes: a sheet on its list.',
  '/admin/discount-codes/[id]/edit': 'D-M10 yes: a sheet on its list.',
  '/admin/venues/new': 'D-M10 yes: a sheet on its list.',
  '/admin/venues/[id]': 'D-M10 yes: a sheet on its list.',
  '/admin/categories/requests/[requestId]': 'D-M10 yes: a sheet on its list.',
  '/admin/vendors/[vendorProfileId]/edit': 'D-M11 yes: a fold on the supplier record.',
  '/admin/vendors/[vendorProfileId]/plan': 'D-M11 yes: a fold on the supplier record.',
  '/admin/vendors/[vendorProfileId]/team': 'D-M11 yes: a fold on the supplier record.',
  '/admin/work?view=music-maker': 'D-R5: delete once the last owning event has passed.',
  '/admin/studio?tab=patiktok': 'D-R5: delete once the last owning event has passed.',
};

const PLACE = { public: VISITOR, guest: GUEST, 'app/host': HOST, supplier: SUPPLIER, admin: ADMIN };
export const AREA_OF = { visitor: 'public', guest: 'guest', host: 'app/host', supplier: 'supplier', admin: 'admin' };

const basePath = (t) => t.split(/[?#\s]/)[0];
const toRe = (u) => new RegExp('^' + u.replace(/[.*+?^${}()|\\]/g, '\\$&').replace(/\\?\[[^\]]+\\?\]/g, '[^/]+') + '$');

/**
 * Place every SITE.draft row of one area. Returns { groups, unplaced, unknown, counts }.
 * groups[i] = { key, title, blurb, kept:[row+kind], fwd:[row] }.
 */
export function placeArea(site, area) {
  const rows = site[area];
  const byUrl = new Map(rows.map((r) => [r.url, r]));
  const groups = PLACE[area].map((g) => ({ ...g, kept: [], fwd: [] }));
  const unknown = [];
  const groupOf = new Map();
  for (const g of groups) {
    for (const p of g.rows) {
      const r = byUrl.get(p.url);
      if (!r) { unknown.push(p.url); continue; }
      if (r.verdict !== 'KEEP') { unknown.push(`${p.url} (is ${r.verdict}, not KEEP)`); continue; }
      g.kept.push({ ...r, kind: p.kind, ifYes: IF_YES[r.url] });
      groupOf.set(r.url, g);
    }
  }
  const keptPatterns = [...groupOf.keys()].map((u) => [toRe(u), u]);
  const unplaced = [];
  const leaves = { key: 'leaves', title: 'Forwards that leave this area', blurb: '', kept: [], fwd: [] };
  for (const r of rows) {
    if (r.verdict === 'KEEP') { if (!groupOf.has(r.url)) unplaced.push(r); continue; }
    const manual = FWD_GROUP[area][r.url];
    let g = manual ? groups.find((x) => x.key === manual) : null;
    if (!g) {
      const t = basePath(r.target);
      const hit = groupOf.get(t) || groupOf.get((keptPatterns.find(([re]) => re.test(t)) || [])[1]);
      g = hit || leaves;
    }
    g.fwd.push({ ...r, kind: r.verdict === 'MERGE' ? 'merge' : 'fwd' });
  }
  if (leaves.fwd.length) groups.push(leaves);
  const counts = { all: rows.length, keep: 0, fwd: 0, merge: 0 };
  for (const r of rows) counts[r.verdict === 'KEEP' ? 'keep' : r.verdict === 'MERGE' ? 'merge' : 'fwd']++;
  const kinds = {};
  for (const g of groups) for (const r of g.kept) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
  return { groups, unplaced, unknown, counts, kinds };
}

/** Every URL string the drawings may name: SITE.draft rows, their targets, and the redirect-only table. */
export function knownUrls(site) {
  const s = new Set();
  for (const a of ['public', 'guest', 'app/host', 'supplier', 'admin']) for (const r of site[a]) { s.add(r.url); if (r.target) s.add(r.target); }
  for (const r of site.redirects) { s.add(r.url); s.add(r.target); }
  return s;
}
