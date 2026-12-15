/**
 * 🧪 THE SHOP + PORTFOLIO TABS, from fixtures (THE ONE BUILD, lane C4 — the side-by-side proof against v113/v114 at
 * 375 px). `/dev/supplier-lab?s=shop-tab` · `?s=portfolio-tab` (dispatched through `coord-lab.tsx`, C4's lab file).
 * No database: the SAME components the two pages mount, handed v113's own sample shop (SetnaProd · 120 events · ★ 4.8 ·
 * 38 reviews · 18 inspiration photos · 4 cards · 1 branch). `&unread=1` = every read refused (the honest words).
 * `&none=1` = a NEW shop with nothing in it (Build 3 Lane E: "even the empty modes … should always look good") — no
 * photo (the hero wears the placeholder), no badge earned, no bundle, no card, no booked event, an empty Portfolio.
 * Dev only (the lab page 404s in production).
 */
import { ShopFace, type FaceData } from '@/app/vendor-dashboard/shop/_components/shop-cover';
import type { PortfolioUploadFacts } from '@/lib/portfolio-upload-facts';
import type { ProfileFieldData } from '@/app/vendor-dashboard/shop/_components/editable-row';
import { ShopTemplates } from '@/app/vendor-dashboard/shop/_components/shop-templates';
import { ShopFormsMaker } from '@/app/vendor-dashboard/forms/_components/forms-page-body';
import type { ShopForm } from '@/lib/vendor-forms.server';
import type { PlanTemplatesRead } from '@/lib/pay-plan-templates';
import { PortfolioView } from '@/app/vendor-dashboard/collections/_components/portfolio-view';
import { LabPortfolioChats } from './portfolio-chats-lab';
import { BottomDock } from '@/app/_components/nav/bottom-nav';
import { CoordLabBar } from './coord-lab-bar';
import { STORE_LAB_STATES, StoreLab, type StoreLabState } from './store-lab';
import { FALLBACK_REWARD_NAMES, type BadgeRewardFacts } from '@/lib/badge-rewards';
import type { TrackerFacts } from '@/lib/shop-badges';
import { shopBadgeShelf, type ShelfInput } from '@/lib/shop-badge-shelf';
import { awardsModel, type AwardsModel } from '@/lib/shop-awards';
import { judgeVerifiedPartner } from '@/lib/shop-seals';
import type { CollectionsInput } from '@/lib/supplier-collections';
import type { PageSaved } from '@/lib/supplier-page-draft';
import { eventAlbums, inspirationAlbums, serviceAlbums, type PortfolioGroups } from '@/lib/portfolio-groups';
import { moveTargets } from '@/lib/portfolio-select';

export const SHOP_TAB_STATES = ['shop-tab', 'portfolio-tab', ...STORE_LAB_STATES] as const;
export type ShopTabState = (typeof SHOP_TAB_STATES)[number];

const PHOTOS = [
  '/realstories/jack-jill-g1.jpg',
  '/realstories/john-jane-g2.jpg',
  '/realstories/maria-juan-g1.jpg',
  '/realstories/sofia-reyes-c2.jpg',
  '/realstories/jack-rose-g1.jpg',
  '/realstories/jack-jill-g2.jpg',
  '/realstories/jack-rose-g2.jpg',
  '/realstories/john-jane-g1.jpg',
  '/realstories/jack-jill-g3.jpg',
  '/realstories/jack-rose-g3.jpg',
];

const bar = (
  <BottomDock boundary="tab">
    <CoordLabBar />
  </BottomDock>
);

/** 🗂 Card Maker part 4 — Shop › Makers › Templates on sample forms and plans (`?maker=templates` opens it). */
function labTemplates(fail: boolean, none: boolean) {
  const form = (id: string, title: string, used: number): ShopForm => ({
    formId: id, title, items: [], serviceIds: [], usedWith: used, sizeLine: '4 questions', updatedAt: '2026-11-18T00:00:00Z', inLibrary: true, forEventId: null,
  });
  const pay = (seq: number, label: string, p: { percent?: number; php?: number; anchor: 'on_lock' | 'before_event'; days: number }) => ({
    seq, label, amount_kind: p.percent != null ? ('percent' as const) : ('fixed' as const), percent: p.percent ?? null, amount_php: p.php ?? null,
    due_anchor: p.anchor, due_offset_days: p.days, cancellation_terms: null, downpayment_non_refundable: false, refund_window_days: null, no_show_forfeit: false,
  });
  const plans: PlanTemplatesRead = fail
    ? { status: 'unread' }
    : {
        status: 'ok',
        plans: none
          ? []
          : [
              { id: 'lab-plan-1', name: 'My 3-step plan', cardCount: 2, items: [pay(0, 'Reservation', { percent: 30, anchor: 'on_lock', days: 0 }), pay(1, 'Second payment', { percent: 40, anchor: 'before_event', days: 60 }), pay(2, 'Balance', { percent: 30, anchor: 'before_event', days: 14 })] },
              { id: 'lab-plan-2', name: 'Half now, half later', cardCount: 0, items: [pay(0, 'Reservation', { php: 10000, anchor: 'on_lock', days: 0 }), pay(1, 'Balance', { percent: 50, anchor: 'before_event', days: 7 })] },
            ],
      };
  return (
    <ShopTemplates
      forms={
        <ShopFormsMaker
          library={fail ? null : none ? [] : [form('lab-f1', 'Wedding day details', 3), form('lab-f2', 'Song requests', 1)]}
          cards={[]}
          suggestions={{ status: 'ok', serviceLabel: 'Live Band', groupLabel: null, own: [], alsoUseful: [] }}
          locks={{ media: null, video: null }}
          returnPath="/dev/supplier-lab"
          shopId="lab-shop"
        />
      }
      plans={plans}
    />
  );
}

/** 🏅 The lab shop's facts and badge shelf — one Gold, one Silver, one Bronze, two not yet (all unread on ?unread=1). */
export function labShelf(fail: boolean, none: boolean) {
  const facts: TrackerFacts | null = fail
    ? null
    : none
      ? { verified: true, completedEvents: 0, trusted: { trusted_avg_rating: null, trusted_review_count: 0 }, inBusinessSinceYear: null, awards: [], nowYear: 2026, unreviewed: 0 }
      : { verified: true, completedEvents: 120, trusted: { trusted_avg_rating: 4.8, trusted_review_count: 38 }, inBusinessSinceYear: 2020, awards: [], nowYear: 2026, unreviewed: 2 };
  const counts: BadgeRewardFacts | null = fail
    ? null
    : none
      ? { verified: true, completedEvents: 0, trustedReviews: 0, firstSourcedBooking: false, branchIds: ['hq'], serviceCards: 1, inspirationPhotos: 0, awards: [], bookedLoops: 0, completedBookings: 0, fiveStarReviews: 0, giftPoints: 0, trustedBy: 0, invites: 0 }
      : { verified: true, completedEvents: 120, trustedReviews: 38, firstSourcedBooking: true, branchIds: ['hq'], serviceCards: 4, inspirationPhotos: 18, awards: [], bookedLoops: 3, completedBookings: 63, fiveStarReviews: 38, giftPoints: 820, trustedBy: 3, invites: 0 };
  // 🏅 The approved shelf on lab counts — one Gold, one Silver, one Bronze, two not yet (or all unread on ?fail).
  const input: ShelfInput | null = fail ? null : { counts, verified: facts?.verified ?? null, granted: [], names: FALLBACK_REWARD_NAMES };
  const tiles = input ? shopBadgeShelf(input) : null;

  return { facts, tiles, input };
}

/**
 * 🏆 The lab shop's awards (Your awards · the Shop tab's Awards card) — the same model the page reads
 * (`awardsModel`), on the lab shelf plus last year's Top 10 seal and six of Verified Partner's ten rules.
 * null on ?fail (the read refused — "Couldn't load", never "0 earned").
 */
export function labAwards(fail: boolean, none: boolean): AwardsModel | null {
  const { input } = labShelf(fail, none);
  if (!input) return null;
  const partner = judgeVerifiedPartner({
    verified: true,
    bookedTotalPhp: none ? 0 : 1_250_000,
    findBookings: none ? 0 : 12,
    websiteBookings: none ? 0 : 3,
    qrImportBookings: 0,
    bookingQrEvents: 0,
    trustedAvgRating: none ? null : 4.8,
    trustedReviewCount: none ? 0 : 38,
    recommenders: none ? 0 : 2,
    invites: null,
  }).rules;
  return awardsModel({
    shelf: input,
    seals: none ? [] : [{ seal: 'top10', award_year: 2025, awarded_at: '2025-12-18T04:00:00Z' }],
    partner,
  });
}

function shopLab(fail: boolean, none: boolean) {
  // 🏪 Five tabs (owner 1 Dec 2026): the Shop face — the page edited in place, three numbers, View my page · Share and
  // the six tools — on fixtures. `none` = a new shop (dashed slots), `fail` = every number "Couldn't read".
  const uploadFacts: PortfolioUploadFacts = { vendorProfileId: 'lab-shop', storedRefs: none ? [] : [...PHOTOS] };
  const fields: ProfileFieldData = {
    business_name: 'SetnaProd', business_owner_name: none ? '' : 'Ana Cruz', hq_address: none ? '' : 'Batangas City', location_city: 'Batangas', hq_latitude: null, hq_longitude: null,
    contact_phone: none ? '' : '+639171234567', contact_email: none ? '' : 'hello@setnaprod.ph', in_business_since_year: none ? '' : '2019', venue_width_m: '', venue_length_m: '', capacity_min: '', capacity_max: '',
    logo_url: null, logoDisplayMap: {}, services: ['live_band'], serviceCategoryCount: 1, extraServiceLeaves: [], vendorProfileId: 'lab-shop',
  };
  const item = (key: string, label: string, ok: boolean) => ({ key, label, ok, surface: 'profile' as const });
  const face: FaceData = {
    name: 'SetnaProd',
    initials: 'SP',
    logoUrl: null,
    logoFrame: { x: 50, y: 50, zoom: 100 } as FaceData['logoFrame'],
    logoUnavailable: false,
    coverUrl: none ? null : PHOTOS[0]!,
    isVerified: !none,
    categories: ['Live Band'],
    city: 'Batangas',
    since: none ? null : 2019,
    about: none ? '' : 'Live strings and a band for weddings and debuts, from Batangas.',
    numbers: fail ? { views: null, inquiries: null, cardsLive: null } : none ? { views: 0, inquiries: 0, cardsLive: 0 } : { views: 48, inquiries: 3, cardsLive: 2 },
    checklist: [
      item('logo', 'Logo', false),
      item('business_name', 'Shop name', true),
      item('business_owner_name', 'Business owner', !none),
      item('maps_pin', 'Company address', !none),
      item('contact_phone', 'Contact number', !none),
      item('contact_email', 'Company email', !none),
      item('in_business_since_year', 'In business since', !none),
      item('services', 'Services covered', true),
    ],
    checklistComplete: !none,
    fields,
    asks: { requestOnly: [], pending: [] },
    publicPath: '/setnaprod',
    shareUrl: 'https://www.setnayan.com/setnaprod',
    slug: 'setnaprod',
    websiteLive: !none,
    uploadFacts,
    fairWords: null,
    awards: labAwards(fail, none),
  };
  return (
    <div className="min-h-screen bg-cream pb-40 text-ink" data-shop-tab-lab="">
      <ShopFace d={face} />
      {bar}
    </div>
  );
}

function portfolioLab(fail: boolean, none: boolean) {
  // ONE SOURCE draws both the counts and the albums, as `collections-data.ts` does (its `albums` count and its
  // `groups.events` are the same `albumsRead`). The lab used to hold fixed counts (180 album photos · 4 cards …) beside
  // `none`'s empty albums, so a new shop read "0 photos" and "about 216 photos" on one screen (Build 3, 9 Nov).
  const albumPhotos = none
    ? []
    : [
        ...PHOTOS.map((url, i) => ({ eventId: 'ev-santos', url, createdAt: `2026-11-07T0${i}:00:00Z` })),
        ...PHOTOS.slice(2, 8).map((url, i) => ({ eventId: 'ev-cruz', url, createdAt: `2026-10-18T0${i}:00:00Z` })),
        ...PHOTOS.slice(4, 9).map((url, i) => ({ eventId: 'ev-reyes', url, createdAt: `2026-09-27T0${i}:00:00Z` })),
      ];
  const serviceCards = none
    ? []
    : [
        { id: 'svc-photo', title: 'Wedding photo & video', urls: PHOTOS.slice(0, 8), total: 8 },
        { id: 'svc-booth', title: 'Photo booth', urls: PHOTOS.slice(5, 9), total: 4 },
      ];
  const looks = none
    ? []
    : [
        ...PHOTOS.slice(0, 5).map((url, i) => ({ id: `l${i}`, url, part: 'Reception styling' })),
        ...PHOTOS.slice(5, 8).map((url, i) => ({ id: `m${i}`, url, part: 'Bridal portraits' })),
      ];
  const input: CollectionsInput = {
    page: { photos: none ? 0 : 38, videos: none ? 0 : 12, shown: true },
    cards: fail ? null : { cards: serviceCards.length, photos: serviceCards.reduce((a, c) => a + c.total, 0), videos: 0 },
    albums: fail ? null : { photos: albumPhotos.length, events: new Set(albumPhotos.map((p) => p.eventId)).size },
    own: fail ? null : { items: none ? 0 : 18 },
    delivered: fail ? null : none ? { couples: 0, items: 0 } : { couples: 6, items: 6 },
    instagram: { configured: false, connected: false, posts: 0, shown: 0 },
    moodboard: fail ? null : { allowed: true, looks: looks.length, declined: 0 },
  };
  const saved = { sections: { portfolio: true } } as unknown as PageSaved;
  // Build 2 §10 #35 — v118's own sample groups, through the SAME pure builders the loader uses.
  const groups: PortfolioGroups = fail
    ? { events: null, services: null, inspiration: null, stories: null }
    : none
      ? { events: [], services: [], inspiration: [], stories: [] }
      : {
        events: eventAlbums(
          albumPhotos,
          [
            { eventId: 'ev-santos', eventName: 'Santos – Dela Cruz wedding', bookedDate: '2026-11-07' },
            { eventId: 'ev-cruz', eventName: 'Cruz debut', bookedDate: '2026-10-18' },
            { eventId: 'ev-reyes', eventName: 'Reyes christening', bookedDate: '2026-09-27' },
          ],
          {
            thisYear: 2026,
            albumHref: (id) => `/vendor-dashboard/on-the-day/live/${id}/papic#portfolio`,
            // 📍 Sample venues (fixtures) — so Search by place can be tried here: type "tagaytay".
            facts: new Map([
              ['ev-santos', { venue: 'Taal Vista Hotel', address: 'Tagaytay City, Cavite', services: ['Wedding photo & video', 'Photo booth'] }],
              ['ev-cruz', { venue: 'Club Punta Fuego', address: 'Nasugbu, Batangas', services: ['Photo booth'] }],
            ]),
          },
        ),
        services: serviceAlbums(serviceCards, new Map([['svc-photo', 'Taal Vista Hotel · Tagaytay City, Cavite'], ['svc-booth', 'Taal Vista Hotel · Tagaytay City, Cavite · Club Punta Fuego · Nasugbu, Batangas']])),
        inspiration: inspirationAlbums(looks, new Map([['l0', 'Wedding · Taal Vista Hotel · Nov 2026']])),
        stories: [
          { eventId: 'ev-santos', slug: 'santos-delacruz', hostNames: 'Ana & Miguel', line: 'Tagaytay · Nov 2026' },
          { eventId: 'ev-cruz', slug: 'bea-cruz-18', hostNames: 'Bea Cruz', line: 'Batangas · Oct 2026' },
        ],
      };
  return (
    <div className="min-h-screen bg-cream pb-40 text-ink" data-portfolio-tab-lab="">
      <div className="mx-auto w-full max-w-3xl tab:max-w-none">
        <LabPortfolioChats unread={fail}>
        <PortfolioView
          vendorId="lab"
          input={input}
          saved={saved}
          showAlbums={none ? {} : { page: { title: 'Photos on my page', urls: PHOTOS }, cards: { title: 'Service card photos', urls: PHOTOS.slice(3, 9) } }}
          photos={none ? 0 : 38}
          moodboard={fail || none ? null : { looks: looks.length, declined: 0 }}
          songs={fail ? null : { count: none ? 0 : 24, withVideo: none ? 0 : 9 }}
          igFlash={null}
          groups={groups}
          allPhotos={none ? [] : [...PHOTOS].reverse()}
          libraryOpen={!fail}
          videoLinkUrls={fail || none ? [] : ['https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'https://vimeo.com/76979871', 'https://www.facebook.com/watch/?v=10153231379946729']}
          uploadFacts={{ vendorProfileId: 'lab', storedRefs: [] }}
          gallery={<p className="py-3 text-[13px] text-ink/60">The shipped uploader (GalleryMedia) mounts here on the real page.</p>}
          // 🖼 Row 1's numbers — sample figures (fixtures, never measured); `&unread=1` = every count refused.
          // ✋ Long-press select from fixtures (`lab: true` — a press answers here, no database): every sample picture is a
          // page / card photo, and one of them is filed into the Santos – Dela Cruz wedding's files, so it stays.
          select={
            fail || none
              ? null
              : {
                  refByUrl: Object.fromEntries(PHOTOS.map((u, i) => [u, `r2://setnayan-media/vendors/lab/portfolio/lab-${i}.jpg`])),
                  filed: { 'r2://setnayan-media/vendors/lab/portfolio/lab-2.jpg': { eventId: 'ev-santos', name: 'Santos – Dela Cruz wedding' } },
                  targets: moveTargets('On my page', serviceCards.map((c) => ({ id: c.id, title: c.title }))),
                  lab: true,
                }
          }
          albumStats={fail ? { serviceOpens: null, pageViews: null, opened: null } : { serviceOpens: Object.fromEntries((groups.services ?? []).map((a, i) => [a.key, [212, 41, 12][i] ?? 0])), pageViews: none ? 0 : 96, opened: {} }}
        />
        </LabPortfolioChats>
      </div>
      {bar}
    </div>
  );
}

export function ShopTabLab({ state, fail = false, none = false }: { state: ShopTabState; fail?: boolean; none?: boolean }) {
  if (state === 'shop-tab') return shopLab(fail, none);
  if (state === 'portfolio-tab') return portfolioLab(fail, none);
  return <StoreLab state={state as StoreLabState} fail={fail} none={none} tiles={labShelf(fail, none).tiles} awards={labAwards(fail, none)} bar={bar} />;
}
