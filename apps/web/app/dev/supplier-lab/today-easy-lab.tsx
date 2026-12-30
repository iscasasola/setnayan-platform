/**
 * /dev/supplier-lab?easy=<moment>&sup=<supplier> — THE SIMPLER TODAY on the prototype's own people and dates
 * (`Setnayan/prototypes/supplier_easy_dashboard_2026-10-14_fable.html`, today = Wed 14 Oct 2026), drawn by the SAME
 * assembly (`assembleSupplierToday`) and the SAME screen (`SupplierTodayScreen`) the Today page uses. DEV-ONLY.
 *
 *   sup     parish · caterer · studio · venue
 *   easy    normal · setup · ask · eventday · locked · hallask (venue) · agreed (the yes, the fee held)
 *           · findlock (🔎 2026-11-07: an unverified shop's first inquiry took it out of Find — the Verify notice)
 *
 * No peso is typed here: fees are the bills' own amounts and the forecast is `bookingFeeForecast` on the default
 * schedule (`BOOKING_FEE`) — the same function the page's forecast runs.
 */
import { Plus } from 'lucide-react';
import type { EventYouRun } from '@/lib/events-you-run';
import { assembleSupplierToday, type SupplierTodayInput } from '@/lib/supplier-today-view';
import type { UpcomingEventRow, WhatsNewCard } from '@/lib/vendor-overview';
import type { DueFeeBill, FeeDisclosure } from '@/lib/booking-fee-disclosure';
import { bookingFeeForecast } from '@/lib/booking-fee-disclosure';
import { BOOKING_FEE, bookingFeePhp } from '@/lib/booking-fee';
import { FREE_BOOKING_LIMIT } from '@/lib/booking-fee-lock';
import { buildFirstStepsRail } from '@/lib/vendor-first-steps';
import { giftDoorWords, giftShopLine, planGiftOf } from '@/lib/plan-gift';
import { splitDesk } from '@/lib/vendor-desk-disposition';
import { lockAgreeNotice } from '@/lib/lock-answer-notice';
import { SupplierTodayScreen, type TodayActions } from '@/app/vendor-dashboard/_components/supplier-today-screen';
import { assembleNextEvents, nextEventDay, type NextEventFacts } from '@/lib/supplier-today-next-events';
import { TodayNextEvents } from '@/app/vendor-dashboard/_components/today-next-events';
import { TodayCover } from '@/app/vendor-dashboard/_components/today-cover';
import { TodayStats } from '@/app/vendor-dashboard/_components/today-stats';
import { formatPhp } from '@/lib/php';
import { PaymentPage } from '@/app/vendor-dashboard/clients/[eventId]/_pages/payment';
import { FilesPage } from '@/app/vendor-dashboard/clients/[eventId]/_pages/files';
import { ClientDayAnswersBody } from '@/app/vendor-dashboard/_components/client-day-answers';
import type { TodayOutcome } from '@/app/vendor-dashboard/_components/supplier-today-first-screen';
import { SupplierSetupScreen } from '@/app/vendor-dashboard/_components/supplier-setup-screen';
import { TodaySettings } from '@/app/vendor-dashboard/_components/today-settings';
import { offerProgress, todaySetupRows } from '@/lib/supplier-setup';
import { businessProfileChecklist } from '@/lib/vendor-profile';
import { VENDOR_CATEGORIES } from '@/lib/vendors';
import { myPageUrl } from '@/lib/supplier-qr-codes';
import type { SpotlightScript } from '@/lib/tours';
import { labPaperPayload, labSetupDetails, type LabDocs } from './page-lab';
import { forYourServicePages, type EventLines } from '@/lib/supplier-event-lines';
import { findabilityNotice, shopFindability } from '@/lib/vendor-shop-findable';
import type { PortfolioUploadFacts } from '@/lib/portfolio-upload-facts';
import { REQUIRED_DOC_COUNT } from '@/lib/vendor-verification';
import { buildTodayV2 } from '@/app/vendor-dashboard/_components/today-v2-assemble';
import { readTodayAside } from '@/lib/today-aside';

/** The lab's Upload door: the real picker and uploader, on a lab shop with an empty portfolio (an upload here asks the
 *  dev server for a presign and is refused — the lab writes nothing). */

// 🧪 THE ONE BUILD A14 adds: `two` (two bookings tomorrow — the carousel), `empty` (nothing waiting), `unread` (the desk
// could not be read). `normal` = one next event; `eventday` = the photo card says Today with the day's chips.
// 🗂 + `payment` / `files` / `answers` — lane C1's picked-client page bodies and the two answers moved to Details (B2 §2.3 · §2.4), drawn on fixtures for the
// v113 side-by-side (the client page itself is L2's; the bodies are this lane's).
export const EASY_MOMENTS = ['normal', 'setup', 'ask', 'eventday', 'locked', 'hallask', 'agreed', 'findlock', 'two', 'empty', 'unread', 'payment', 'files', 'answers'] as const;
export type EasyMoment = (typeof EASY_MOMENTS)[number];
export const EASY_SUPPLIERS = ['parish', 'caterer', 'studio', 'venue'] as const;
export type EasySupplier = (typeof EASY_SUPPLIERS)[number];

const TODAY = '2026-10-14';
const NOW = Date.parse('2026-10-14T02:00:00Z'); // Wed 14 Oct, 10:00 in Manila
const ago = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const ahead = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const inDays = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86_400_000);

const up = (id: string, name: string, date: string, place: string, poolId: string, guests: number | null = null): UpcomingEventRow => ({
  id: `up-${id}`,
  eventId: id,
  eventName: name,
  date,
  place,
  category: null,
  inDays: inDays(date),
  href: `/vendor-dashboard/clients/${id}?tab=details`,
  threadHref: `/vendor-dashboard/messages/t-${id}`,
  opensCard: true,
  guests,
  poolId,
});
const out = (id: string, name: string, date: string, poolId: string) => ({ blockId: id, clientName: name, date, poolId });

const inquiry = (id: string, name: string, date: string, msg: string, hoursAgo: number): WhatsNewCard => ({
  kind: 'inquiry',
  id: `inq-${id}`,
  threadId: `t-${id}`,
  eventId: id,
  title: 'New inquiry — New customer',
  descriptor: name,
  eventDate: date,
  place: null,
  category: null,
  paxAtInquiry: null,
  messageExcerpt: msg,
  createdAt: ago(hoursAgo),
});
/**
 * 📋 Each lab inquiry's EVENT LINES (supplier dashboard v13) — what the page's `readSupplierEventLines` returns, on the
 * prototype's own people: the hosts with the one who asked marked, the service asked for, the shop's other services in
 * categories the event added, and the event's pages for this shop's service (`forYourServicePages`, the shipped rule).
 */
const lines = (
  id: string,
  o: { type: string; celebrant: string; hosts: Array<[string, boolean]>; location: string | null; date: string; pax: number; requested: string[]; offer?: Array<[string, string | null]>; services: string[]; booked?: Array<[string, string]>; first?: string },
): EventLines => ({
  eventId: id,
  threadId: `t-${id}`,
  stage: 'asking',
  read: true,
  type: o.type,
  celebrant: o.celebrant,
  location: o.location,
  date: o.date,
  pax: o.pax,
  hosts: o.hosts.map(([name, askedYou]) => ({ name, askedYou })),
  requested: o.requested.map((name) => ({ name })),
  alsoOffer: (o.offer ?? []).map(([name, from], i) => ({ serviceId: `${id}-o${i}`, name, from })),
  alsoBooked: (o.booked ?? []).map(([name, service]) => ({ name, service })),
  forYou: forYourServicePages({ eventId: id, stage: 'asking', shopServices: o.services, eventTiles: null }),
  firstEvent: o.first ? { title: o.first, href: `/vendor-dashboard/messages/t-${id}-first`, nth: 2 } : null,
});
export const LAB_EVENT_LINES: Readonly<Record<string, EventLines>> = {
  am: lines('am', {
    type: 'Wedding',
    celebrant: 'Ana & Miguel',
    hosts: [['Tita Mina Reyes', true], ['Ana Reyes', false], ['Miguel Santos', false]],
    location: 'Blue Leaf Filipinas, Pasay',
    date: 'Sat, Dec 12, 2026',
    pax: 150,
    requested: ['Photo & video · Full day'],
    offer: [['Same-day edit', null]],
    services: ['photo_video'],
    booked: [['Casa Alegria Events', 'Reception venue']],
  }),
  dc: lines('dc', {
    type: 'Wedding',
    celebrant: 'Dela Cruz',
    hosts: [['Bea Dela Cruz', true]],
    location: null,
    date: 'Sat, Dec 12, 2026',
    pax: 120,
    requested: ['Church wedding · 3 PM'],
    services: ['ceremony_venue'],
  }),
  ko: lines('ko', {
    type: 'Birthday',
    celebrant: 'Katrina Ocampo',
    hosts: [['Katrina Ocampo', true], ['Lito Ocampo', false]],
    location: 'Tagaytay',
    date: 'Sat, Dec 19, 2026',
    pax: 80,
    requested: ['Buffet catering'],
    offer: [['Grazing table', null]],
    services: ['catering', 'grazing_table'],
    first: 'Katrina Ocampo · Debut · Sat, Mar 14, 2026',
  }),
  sl: lines('sl', {
    type: 'Wedding',
    celebrant: 'Santos & Lim',
    hosts: [['Carla Santos', true], ['Paolo Lim', false]],
    location: 'Casa Alegria Events · Hall A + B',
    date: 'Sat, Dec 12, 2026',
    pax: 300,
    requested: ['Reception hall'],
    services: ['reception_venue'],
  }),
};

const ask = (id: string, name: string, date: string, hoursAgo: number): WhatsNewCard => ({
  kind: 'lock_request',
  id: `lockreq-ev-${id}`,
  eventId: id,
  eventVendorId: `ev-${id}`,
  coupleName: name,
  eventDate: date,
  requestedAt: ago(hoursAgo),
  expiresAt: ahead(48 - hoursAgo),
  threadId: `t-${id}`,
});
const DATE_CHANGE: WhatsNewCard = {
  kind: 'date_change',
  id: 'datechange-cruz',
  eventId: 'cruz',
  eventVendorId: 'ev-cruz',
  coupleName: 'Cruz',
  fromDate: '2026-10-18',
  fromPrecision: 'day',
  proposedDate: '2026-10-25',
  proposedPrecision: 'day',
  askedAt: ago(26),
  dueAt: ahead(46),
};
const del = (id: string, name: string, date: string): WhatsNewCard => ({
  kind: 'delete_request',
  id: `delreq-${id}`,
  eventId: id,
  eventVendorId: `ev-${id}`,
  eventDate: date,
  requestedAt: ago(30),
  coupleName: name,
});
const done = (id: string, name: string, date: string): WhatsNewCard => ({
  kind: 'mark_complete',
  id: `done-${id}`,
  eventVendorId: `ev-${id}`,
  eventId: id,
  eventName: name,
  eventDate: date,
  createdAt: ago(80),
});
const REVIEW: WhatsNewCard = { kind: 'review', id: 'rev-1', reviewId: 'r1', coupleName: 'Cruz', quote: 'They caught moments we never saw.', rating: 5, createdAt: ago(60) };
const QUOTE: WhatsNewCard = { kind: 'quote_draft', id: 'quote-1', proposalId: 'p1', publicId: null, eventId: 'rc', title: 'Rolando & Carmen', totalCentavos: 4_500_000, createdAt: ago(100) };
const CONTRACT: WhatsNewCard = { kind: 'contract_draft', id: 'contract-1', contractId: 'c1', eventId: 'lt', title: 'Lim & Tan', createdAt: ago(120) };
const LAPSED: WhatsNewCard = {
  kind: 'lock_request_lapsed',
  id: 'lockreq-lapsed-dp',
  eventId: 'dp',
  eventVendorId: 'ev-dp',
  coupleName: 'Dela Peña',
  eventDate: '2026-11-07',
  requestedAt: ago(200),
  expiresAt: ago(150),
};
const DISPUTE: WhatsNewCard = { kind: 'dispute', id: 'disp-1', eventId: 'perez', eventName: 'Perez', label: null, createdAt: ago(140), threadHref: '/vendor-dashboard/messages/t-perez' };

const bill = (id: string, name: string, amountPhp: number, dueOn: string): DueFeeBill => ({
  orderId: `S89O-LAB${id.toUpperCase().padEnd(7, '0').slice(0, 7)}`,
  amountPhp,
  eventId: id,
  coupleName: name,
  dueOn,
  introducedOn: '2026-10-12',
});

type Sup = {
  name: string;
  categoryWord: string;
  pools: Array<{ id: string; name: string; cap: number }>;
  upcoming: UpcomingEventRow[];
  outside: ReturnType<typeof out>[];
  desk: WhatsNewCard[];
  ask: { card: WhatsNewCard; price: number; freeUsed: number };
  bills: DueFeeBill[];
  lockedBill: DueFeeBill | null;
  owedPhp: number;
  credit: { creditPhp: number; tierExpiresAt: string } | null;
  payout: SupplierTodayInput['payoutReadiness'];
  details: { done: number; total: number; complete: boolean };
  views: number;
  asked: number;
  award: string | null;
  milestone: string | null;
  holds?: Record<string, string[]>;
};

/* The fee each bill names is the default schedule's own figure — `bookingFeePhp`, computed, never typed. */
const feeOf = (price: number) => bookingFeePhp(price, BOOKING_FEE);

const SUPS: Record<EasySupplier, Sup> = {
  studio: {
    name: 'Lumina Studio',
    categoryWord: 'Photo & video',
    pools: [
      { id: 'main', name: 'Main team', cap: 1 },
      { id: 'second', name: 'Second team', cap: 2 },
    ],
    upcoming: [
      up('reyes', 'Reyes debut', '2026-10-17', 'Tagaytay', 'main'),
      up('cruz', 'Cruz wedding', '2026-10-18', 'Makati Shangri-La', 'main', 150),
      up('bautista', 'Bautista christening', '2026-10-24', 'Quezon City', 'second'),
      up('santos', 'Santos wedding', '2026-12-05', 'Taal Vista', 'main'),
      up('lt', 'Lim & Tan wedding', '2026-12-12', 'Manila Cathedral', 'main'),
    ],
    outside: [out('o1', 'Tan corporate', '2026-12-05', 'second'), out('o2', 'Perez anniversary', '2026-12-12', 'second')],
    desk: [CONTRACT, QUOTE, DATE_CHANGE, del('dizon', 'Dizon debut', '2026-12-12'), done('rd', 'Reyes debut', '2026-10-10'), REVIEW, inquiry('am', 'Ana & Miguel', '2026-12-12', 'Hi! Are you free on Dec 12? We love your Tagaytay wedding. About 150 guests.', 2), DISPUTE],
    ask: { card: ask('rc', 'Rolando & Carmen', '2026-12-26', 20), price: 85_000, freeUsed: 5 },
    bills: [bill('lt', 'Lim & Tan wedding', feeOf(85_000), '2026-10-20')],
    lockedBill: bill('cruz', 'Cruz wedding', feeOf(85_000), '2026-10-10'),
    owedPhp: 186_000,
    credit: { creditPhp: 1_200, tierExpiresAt: '2026-10-17T15:59:00Z' },
    payout: 'ready',
    details: { done: 6, total: 6, complete: true },
    views: 312,
    asked: 14,
    award: "Setnayan's Top Pick · Makati",
    milestone: 'Since 2019',
  },
  parish: {
    name: 'San Agustin Parish',
    categoryWord: 'Church',
    pools: [
      { id: 'church', name: 'Church', cap: 2 },
      { id: 'chapel', name: 'Chapel', cap: 1 },
    ],
    upcoming: [up('mc', 'Mendoza & Cruz', '2026-10-17', 'Intramuros', 'church', 150), up('rs', 'Reyes & Santos', '2026-12-05', 'Intramuros', 'church')],
    outside: [out('o1', 'Ramos', '2026-10-24', 'chapel'), out('o2', 'Villanueva', '2026-12-12', 'church'), out('o3', 'Garcia', '2026-12-19', 'chapel')],
    desk: [inquiry('dc', 'Dela Cruz', '2026-12-12', 'Good morning po. Is the church free on 12 December, 3 PM? We are about 120 guests.', 49)],
    ask: { card: ask('dcz', 'Dela Cruz', '2026-12-12', 6), price: 15_000, freeUsed: 1 },
    bills: [],
    lockedBill: bill('mc', 'Mendoza & Cruz', feeOf(15_000), '2026-10-10'),
    owedPhp: 23_000,
    credit: null,
    payout: 'none',
    details: { done: 4, total: 6, complete: false },
    views: 48,
    asked: 6,
    award: null,
    milestone: null,
  },
  caterer: {
    name: "Tita Nena's Catering",
    categoryWord: 'Caterer',
    pools: [{ id: 'main', name: "Tita Nena's", cap: 2 }],
    upcoming: [up('bb', 'Bautista christening', '2026-10-18', 'Quezon City', 'main', 60), up('ow', 'Ocampo wedding', '2026-12-19', 'Tagaytay', 'main')],
    outside: [out('o1', 'Lim · 60 guests', '2026-10-31', 'main'), out('o2', 'Barangay Christmas party', '2026-12-12', 'main')],
    desk: [done('sb', 'Santos birthday', '2026-10-11'), inquiry('ko', 'Katrina Ocampo', '2026-12-19', 'Hi po! Do you have buffet for 80 on Dec 19 in Tagaytay? Budget around forty thousand.', 20), LAPSED],
    ask: { card: ask('kat', 'Katrina Ocampo', '2026-12-19', 8), price: 44_650, freeUsed: 2 },
    bills: [bill('bb', 'Bautista christening', feeOf(27_000), '2026-10-17')],
    lockedBill: null,
    owedPhp: 48_000,
    credit: null,
    payout: 'ready',
    details: { done: 6, total: 6, complete: true },
    views: 120,
    asked: 9,
    award: null,
    milestone: null,
  },
  venue: {
    name: 'Casa Alegria Events',
    categoryWord: 'Reception venue',
    pools: [
      { id: 'A', name: 'Hall A', cap: 1 },
      { id: 'B', name: 'Hall B', cap: 1 },
      { id: 'C', name: 'Hall C', cap: 1 },
    ],
    upcoming: [up('villar', 'Villar wedding', '2026-10-17', 'Grand Hall', 'A', 400), up('reyes', 'Reyes wedding', '2026-12-12', 'Hall A', 'A'), up('gt', 'Go & Tan wedding', '2026-12-19', 'A + B', 'A')],
    outside: [out('o1', 'Rotary lunch', '2026-10-24', 'C'), out('o2', 'Dizon christening', '2026-12-05', 'B')],
    desk: [done('rdb', 'Reyes debut', '2026-10-10'), inquiry('sl', 'Santos & Lim', '2026-12-12', 'Hi! Can we have Halls A and B joined on 12 December? Around 300 guests.', 1)],
    ask: { card: ask('slk', 'Santos & Lim', '2026-12-12', 1), price: 130_000, freeUsed: 5 },
    bills: [],
    lockedBill: bill('villar', 'Villar wedding', feeOf(200_000), '2026-10-12'),
    owedPhp: 260_000,
    credit: null,
    payout: 'ready',
    details: { done: 6, total: 6, complete: true },
    views: 410,
    asked: 22,
    award: null,
    milestone: null,
    holds: { 'ev-slk': ['A'] },
  },
};

/** 📥 The lab shop's own Setnayan page — what its step-6 code opens (`myPageUrl`, never the root slug). */
export const LAB_SHOP_QR_URL = myPageUrl('https://www.setnayan.com', 'titanena');

const LAB_CLIENT = {
  eventId: 'lab-rs',
  vendorProfileId: 'lab-shop',
  viewerUserId: 'lab-user',
  threadId: 'lab-thread',
  eventName: 'Reyes & Santos wedding',
  stage: 'booked' as const,
  isBooked: true,
  feeUnlocked: true,
  money: true,
  eventVendorId: 'lab-ev',
  eventDate: '2026-11-08',
};

/** 🗂 The two picked-client page bodies this lane owns, on v113's own sample (Reyes & Santos). */
function ClientPagesLab({ page }: { page: 'payment' | 'files' }) {
  if (page === 'payment') {
    const st = (seq: number, label: string, amount: number, due: string, state: 'paid' | 'pending' | 'due') =>
      ({ seq, label, amount_php: amount, due_date: due, amount_kind: 'fixed', percent_bps: null, state }) as const;
    return (
      <PaymentPage
        ctx={LAB_CLIENT}
        reservationAcknowledgedAt="2026-10-14T00:00:00Z"
        money={{
          steps: [st(1, 'Balance', 30000, '2026-11-01', 'pending'), st(2, 'Final payment', 8000, '2026-11-08', 'due')] as never,
          clearedAt: null,
          pending: [
            { paymentId: 'lab-p1', eventVendorId: 'lab-ev', amountPhp: 30000, paidAt: ago(2), method: 'GCash', reference: null, notes: null, installmentLabel: 'Balance', proofUrl: '#receipt', isDepositRecord: false, dispute: null },
          ],
          ledgerMoney: { rows: [], receivedPhp: 0, expectedPhp: 0 },
          ledgerUnreadable: false,
        }}
        asks={
          <p className="py-2 text-[14px] text-ink" data-lab-asks="">
            <b className="font-semibold">{formatPhp(30000)} · Balance</b>
            <span className="block text-[12.5px] text-ink/55">by 1 Nov · asked 28 Oct · the shipped panel, with Take it back, on the real page</span>
          </p>
        }
      />
    );
  }
  const f = (key: string, kind: 'contract' | 'chat' | 'handover' | 'gallery_link', name: string, origin: string, typeLabel: string, sizeLabel: string | null, at: string) => ({
    key, kind, name, origin, typeLabel, sizeLabel, at, href: '#open', isImage: typeLabel === 'Photo',
  });
  return (
    <FilesPage
      ctx={LAB_CLIENT}
      files={[
        f('c1', 'contract', 'Contract.pdf', 'From you', 'PDF', '1.2 MB', '2026-10-14T00:00:00Z'),
        f('c2', 'contract', 'Quote-WP40.pdf', 'From you', 'PDF', '0.4 MB', '2026-10-10T00:00:00Z'),
        f('m1', 'chat', 'Payment-proof-30k.jpg', 'From them', 'Photo', '2.1 MB', '2026-11-01T00:00:00Z'),
        f('m2', 'chat', 'Peg-photos.zip', 'From them', 'Archive', '48 MB', '2026-10-20T00:00:00Z'),
        f('h1', 'handover', 'Prenup selects', 'From you', '24 photos', '96 MB', '2026-11-02T00:00:00Z'),
        f('g1', 'gallery_link', 'Album link', 'From you', 'Link', null, '2026-10-21T00:00:00Z'),
      ]}
      chatFilesMeasured
      threadId="lab-thread"
      isBooked
    />
  );
}

export function TodayEasyLab({ sup: supKey, moment, v2: drawV2 = false, cards = null, library = false, rail = null, tomorrow = false, wrap = false, logoNext = false, gift: giftMode = null, eventsYouRun = [], docs = 'none', gbb = 2, coarse = false, qrSvg = null, tourScript = null, heroPhoto = false, oldSetup = false }: { /** 🗄 `&old=1` on setup — the retired setup screen (before five tabs, 1 Dec 2026), for comparison only; Today draws setup rows now. */ oldSetup?: boolean; /** ✓ `&wrap=1` — v3 part 3: each finished event has photos and reviews, so its row is the wrap-up card. */ wrap?: boolean; /** ⏭ `&tomorrow=1` — v3 part 2: the first task that is not red was put off with "Do it tomorrow". */ tomorrow?: boolean; /** 📋 `&v2=1` — Today v2, "one task" (owner 18 Nov 2026): the SAME `buildTodayV2` the Today page runs, on lab reads. */ v2?: boolean; /** ▦ `&cards=1-2` — the cards row's fixture: live and hidden cards on a plan of 3. */ cards?: { live: number; hidden: number } | null; /** 🖼 `&hero=1` — the hero wears a most-viewed photo (Lane E item 11); else the placeholder. */ heroPhoto?: boolean; /** 📥 step 6's code, drawn by the lab page (`renderUrlQrSvg`) — the shop's own page. */ qrSvg?: string | null; /** 🔦 the tour after step 6 (read by the lab page — `lib/tours.ts` stays on the server). */ tourScript?: SpotlightScript | null; /** 🔢 `&coarse=1` on setup — an /open-shop shop's [coarse, leaf] services (owner 2026-10-29). */ coarse?: boolean; /** 🧰 setup: how the papers stand (`&docs=some|checking|fix|unread`) and how many Buffet cards are made (`&gbb=0..3`). */ docs?: LabDocs; gbb?: number; sup: EasySupplier; moment: EasyMoment; /** Not drawn any more — Today answers nothing in place (THE ONE BUILD); the lab page still hands it. */ actions?: TodayActions; library?: boolean; /** 🗂 `?s=coord-today` — the events this supplier runs as a coordinator (owner 2026-10-28). */ eventsYouRun?: readonly EventYouRun[]; /** `setup` only — how far along the first steps are: `service` (details done) · `docs` (a service too) — prototype first_run S4 / S5. */ rail?: 'service' | 'docs' | null; /** `&logo=1` on setup: details done, no logo — the logo step is next (2026-10-22). */ logoNext?: boolean; /** 🎁 `&gift=running|soon` — a plan Setnayan gave (personal invite B6 · C2): Pro until 31 Jan 2027, or a week left. */ gift?: 'running' | 'soon' | null }) {
  if (moment === 'answers') {
    // 🗓 A8 — the date change and the delete request, as the client's Details draws them (the shipped bodies + Undo).
    const cards = SUPS.studio.desk.filter((c): c is Extract<WhatsNewCard, { kind: 'date_change' | 'delete_request' }> => c.kind === 'date_change' || c.kind === 'delete_request');
    return (
      <div className="min-h-screen bg-cream px-4 pb-32 pt-4 sm:px-6 lg:px-8" data-supplier-lab="client-answers">
        <ClientDayAnswersBody eventId="lab-rs" cards={cards} complete />
      </div>
    );
  }
  if (moment === 'payment' || moment === 'files') {
    return (
      <div className="min-h-screen bg-cream px-4 pb-32 pt-4 sm:px-6 lg:px-8" data-supplier-lab="client-page" data-client-page={moment}>
        <ClientPagesLab page={moment} />
      </div>
    );
  }
  // 🎁 The gift's end: 31 Jan 2027 23:59:59 Manila for `running`; seven days after the lab's now for `soon`.
  const giftRow = giftMode
    ? { tier_state: 'pro', tier_source: 'admin_comp', tier_expires_at: giftMode === 'soon' ? new Date(NOW + 7 * 86_400_000 - 60_000).toISOString() : '2027-01-31T15:59:59.000Z' }
    : null;
  const labGift = planGiftOf(giftRow, NOW);
  const labGiftDoor = labGift ? giftDoorWords(labGift) : null;
  const sup = SUPS[moment === 'hallask' ? 'venue' : supKey];
  const setup = moment === 'setup';
  const withAsk = moment === 'ask' || moment === 'hallask' || moment === 'agreed';
  // 🔎 `findlock`: a quiet desk (no asks, no bills) — a new shop whose news is its first inquiry, so the find-lock
  // notice is the Next card. On a busy day the same notice sits under "Also waiting" (`supplierWaitingDoors`).
  const quiet = setup || moment === 'findlock' || moment === 'empty' || moment === 'unread';
  const desk = quiet ? [] : withAsk && moment !== 'agreed' ? [sup.ask.card, ...sup.desk] : sup.desk;
  const { answer: needsAnswer, news: closed } = splitDesk(desk);

  // 🌑 Event day: the first booking is TODAY (its date moved to the lab's today).
  const upcoming = setup
    ? []
    : moment === 'eventday'
      ? [{ ...sup.upcoming[1]!, date: TODAY, inDays: 0 }, ...sup.upcoming.filter((_, i) => i !== 1)]
      : moment === 'two'
        ? // Two bookings on the next event day (tomorrow) — the carousel of two.
          [
            { ...sup.upcoming[0]!, date: '2026-10-15', inDays: 1 },
            { ...sup.upcoming[1]!, date: '2026-10-15', inDays: 1 },
            ...sup.upcoming.slice(2),
          ]
        : sup.upcoming;
  const bills = quiet ? [] : moment === 'locked' && sup.lockedBill ? [sup.lockedBill, ...sup.bills] : moment === 'agreed' ? [bill('rc', sup.ask.card.kind === 'lock_request' ? sup.ask.card.coupleName : 'Couple', feeOf(sup.ask.price), '2026-10-21'), ...sup.bills] : sup.bills;

  const labCards = [
    { id: 'c1', service: 'catering', title: 'Classic buffet', pricePhp: 450 },
    { id: 'c2', service: 'catering', title: 'Premium buffet', pricePhp: 650 },
    { id: 'c3', service: 'catering', title: 'Signature feast', pricePhp: 950 },
  ].slice(0, Math.max(0, Math.min(3, gbb)));
  // `&coarse=1` — 🔢 a shop opened through /open-shop ([coarse, leaf], owner 2026-10-29): ONE service, three cards.
  const labOffer = coarse
    ? offerProgress(['makeup_artist', 'bridal_hmua'], labCards.map((c) => ({ ...c, service: 'bridal_hmua' })), new Set(VENDOR_CATEGORIES))
    : offerProgress(['catering', 'grazing_table'], labCards, new Set(VENDOR_CATEGORIES));
  const firstSteps = setup
    ? buildFirstStepsRail({
        verified: false,
        profileDone: rail || logoNext ? 6 : 4,
        profileTotal: 6,
        // A `rail` moment has its logo in (its next step is the service or the papers); `&logo=1` has none.
        hasLogo: Boolean(rail) && !logoNext,
        serviceCount: labCards.length,
        docsStatus: docs === 'checking' ? 'pending_review' : docs === 'fix' ? 'rejected' : docs === 'some' ? 'draft' : 'none',
        docsIn: 0,
        docsTotal: REQUIRED_DOC_COUNT,
        submitMissing: rail ? [] : ['Finish your business profile'],
        customerCount: 0,
        // 🌱🖼 A trade that supplies a part counts the library as a step (personal invite B6).
        inspiration: library ? { count: 0 } : null,
        // 🧰 Good · Better · Best (owner 2026-10-28) — the prototype's own cards: Buffet catering, Grazing table.
        offer: labOffer,
      })
    : null;

  const view = assembleSupplierToday({
    needsAnswer,
    closed,
    deskIncomplete: moment === 'unread',
    upcoming,
    schedules: { pools: setup ? [] : sup.pools, outside: setup ? [] : sup.outside, complete: true },
    firstSteps,
    verified: !setup && moment !== 'findlock',
    findable: !setup && moment !== 'findlock',
    // 🔎 The SAME two functions the Today page runs (shopFindability → findabilityNotice), on a locked lock state.
    findability: moment === 'findlock' ? labFindLockNotice() : null,
    feeBills: bills,
    feeEnforced: true, // production measured 2026-10-14: the fee lock IS enforced
    earnings: {
      confirmedPhp: 0,
      expectedPhp: setup ? 0 : sup.owedPhp,
      paydayMeasured: true,
      // 💰 Who owes it — the same total, cut per booking (the "to come in" count's list, 2026-10-28).
      owed: !setup && sup.owedPhp > 0 && sup.upcoming[0]
        ? [{ eventId: sup.upcoming[0].eventId, eventName: sup.upcoming[0].eventName, owedPhp: sup.owedPhp, nextDue: '2026-10-30', overdue: false }]
        : [],
    },
    credit: setup || !sup.credit ? null : { ...sup.credit, href: '/vendor-dashboard/subscription' },
    gift: labGiftDoor ? { ...labGiftDoor, href: '/vendor-dashboard/subscription' } : null,
    payoutReadiness: setup ? 'unreadable' : sup.payout,
    payoutHref: '/vendor-dashboard/shop?open=payments#shop-folds',
    shop: {
      name: sup.name,
      categoryWord: sup.categoryWord,
      details: setup ? { done: 4, total: 6, complete: false } : sup.details,
      awardWord: setup ? null : sup.award,
      milestoneWord: setup ? 'Since 2021' : sup.milestone,
      giftLine: labGift ? giftShopLine(labGift) : null,
    },
    views: setup ? null : sup.views,
    inquiries28: setup ? null : sup.asked,
    askDayHolds: sup.holds,
    dayFacts:
      moment === 'eventday'
        ? { startedAt: '12:00', next: { time: '3:30', label: 'Reception' }, line: '12:00 Ceremony · 3:30 Reception · 6:30 First dance', checkedIn: 118 }
        : null,
    // 📄 A9 — the permit row: inside its 60 days on an ordinary day (the prototype's "expires in 21 days").
    setupDrawn: setup,
    bookedThisMonth: setup ? null : 6,
    portfolio: undefined,
    todayIso: TODAY,
    now: NOW,
    since: (c) => new Date(sinceOf(c)),
  });

  // 📸 Next events — the same picker and words as the page, on fixture facts (what the page reads in one round).
  const day = nextEventDay(upcoming, TODAY);
  const labFacts: Record<string, NextEventFacts> = Object.fromEntries(
    day.map((r, i) => [
      r.eventId,
      {
        callTime: i === 0 ? '1:00 PM' : '4:00 PM',
        programme: i === 0 ? 'Ceremony 3:00 PM' : 'Program 7:00 PM',
        hubReady: i === 0,
        owedPhp: i === 0 ? 0 : 12000,
        ...(moment === 'eventday' && i === 0 ? { dayNext: '3:30 Reception', checkedIn: 118 } : {}),
      } satisfies NextEventFacts,
    ]),
  );
  const nextEvents = setup ? null : assembleNextEvents(day, labFacts, TODAY);


  // 📋 `&v2=1` — Today v2 through the page's own builder; the reads are the lab's (two replies done, a Trending card,
  // Bronze 2 to go, grow lines set at 20 / 2). Fees are `bookingFeeForecast` on the default schedule, as above.
  const built = drawV2 || setup
    ? buildTodayV2({
        view,
        needsAnswer,
        closed,
        deskIncomplete: moment === 'unread',
        billsUnread: false,
        events: upcoming,
        now: NOW,
        reads: moment === 'unread' ? null : {
          done: { replies: 2, payments: 0, delivered: 0, bookings: 0, dates: 0, inquiries: 0, meetings: 0, cancels: 0 },
          noCover: null,
          coversUnread: false,
          trendingCard: { title: sup.categoryWord },
          completedBookings: 3,
          radar: null,
          cutoffs: { fewInquiries: 20, fewBookings: 2, soonAskHours: 24, soonEventDays: 7 },
          inspirationPhotos: 4,
          // The plans rebuild's Verified total (#7975: 1 · 3 · 10 · 20 · 80 · 200) — a lab number; the page reads it.
          // ▦ `&cards=<live>-<hidden>` sets the cards row's state on a plan of 3 (a fixture): 1-2 room · 3-4 the lock · 3-0 no row.
          cardRoom: { allowed: 3, live: cards?.live ?? 1, hidden: cards?.hidden ?? 2 },
          // ⏭ A put-off record (a fixture): the first desk task that is not a date change, back tomorrow.
          putOffs: tomorrow ? needsAnswer.filter((c) => c.kind !== 'date_change').slice(0, 1).map((c) => ({ task_key: c.id, until_day: '2099-12-31' })) : [],
        },
        aside: readTodayAside(null, TODAY),
        // ✓ The wrap-up facts (a fixture): six photos (the app's own art), two guest reviews, Ultra, 7 days.
        wrapUps: wrap
          ? Object.fromEntries(
              needsAnswer
                .filter((c) => c.kind === 'mark_complete')
                .map((c) => [
                  c.id,
                  {
                    eventId: c.kind === 'mark_complete' ? c.eventId : '',
                    eventName: c.kind === 'mark_complete' ? c.eventName : '',
                    eventDate: c.kind === 'mark_complete' ? c.eventDate : null,
                    photos: ['drape', 'fan', 'chandelier', 'corner-floral', 'wax-seal', 'rsvp-ornament'].map((n, k) => ({ fileId: `00000000-0000-4000-8000-00000000000${k}`, url: `/art-kits/vintage/${n}.webp`, serviceTitle: 'Full-day photo' })),
                    reviews: [
                      { reviewId: 'g1', name: 'Gabriel D.', rating: 5, line: 'The photographer was everywhere and never in the way.', replied: false },
                      { reviewId: 'g2', name: 'T. B.', rating: 4, line: 'Lovely shots of the 18 roses.', replied: false },
                    ],
                    parts: [{ slotKey: 'debut_portraits', label: 'Debut portraits' }],
                    ultra: true,
                    silenceDays: 7,
                  },
                ]),
            )
          : {},
        feeForecasts: Object.fromEntries(
          needsAnswer.flatMap((c) =>
            c.kind === 'lock_request'
              ? [[c.eventVendorId, bookingFeeForecast({ kind: 'billable', ordinal: sup.ask.freeUsed + 1, ordinalIsFrozen: false, schedule: BOOKING_FEE }, sup.ask.price)]]
              : [],
          ),
        ) as Record<string, FeeDisclosure | null>,
        payoutReadiness: sup.payout,
        todayIso: TODAY,
        // 🩺 + 🧰 Five tabs (1 Dec 2026): the shop's health (none in the lab) and, on `setup`, its setup rows.
        health: [],
        setup: firstSteps
          ? todaySetupRows({
              rail: firstSteps,
              checklist: businessProfileChecklist(null).items.map((it) => ({ ...it, ok: it.key === 'logo' ? !logoNext && Boolean(rail) : Boolean(rail || logoNext) })),
              alertsOn: false,
              pay: sup.payout,
            })
          : null,
      })
    : null;

  // The yes, said back: `vendorAgreeToLock` redirected with `lock_agree=ok&fee=held` — the shipped sentence + door.
  const agreed = moment === 'agreed' ? lockAgreeNotice('ok', { feeHeld: true }) : null;
  const outcome: TodayOutcome | null = agreed ? { text: agreed.text, tone: 'ok', door: agreed.door ?? null } : null;

  return (
    <div className="min-h-screen bg-cream px-4 pb-32 pt-4 sm:px-6 lg:px-8" data-supplier-lab="today-easy" data-easy-moment={moment} data-easy-sup={supKey}>
      <SupplierTodayScreen
        view={built?.view ?? view}
        v2={built?.v2 ?? null}
        outcome={outcome}
        todayIso={TODAY}
      />
      {/* 🗄 Five tabs (owner 1 Dec 2026): Today is one list. The parts it retired (the cover, the five stats, Next
          events, the six-fold setup screen) are kept here, behind `&old=1`, only to compare against while their new
          homes (Shop › Business, Clients, the setup rows) land. */}
      {oldSetup ? (
        <div className="mx-auto mt-10 max-w-xl space-y-4" data-lab-old-today="">
          <TodayCover shopName={sup.name} tasks={(built?.view ?? view).needsCount} todayIso={TODAY} now={NOW} gear={<TodaySettings />} />
          <TodayStats stats={(built?.view ?? view).stats} />
          <TodayNextEvents next={nextEvents} />
        </div>
      ) : null}
      {oldSetup && firstSteps ? (
        <div className="mx-auto mt-10 max-w-xl" data-lab-old-setup="">
          <SupplierSetupScreen
            d={labSetupDetails(docs, rail || logoNext ? 'details' : 'fresh')}
            rail={firstSteps}
            maker={<p className="py-6 text-center text-sn-md text-ink/65" data-lab-maker="">The service maker opens here on the old screen.</p>}
            qr={{ svg: qrSvg, url: LAB_SHOP_QR_URL }}
            tour={tourScript ? { script: tourScript, seen: false, lab: true } : null}
            paperPayload={labPaperPayload(docs)}
            today={TODAY}
            lab
            gear={<TodaySettings />}
          />
        </div>
      ) : null}
    </div>
  );
}

/** When a lab card started waiting — the page uses `cardTimestamp`; the lab reads each fixture's own stamp. */
function sinceOf(c: WhatsNewCard): string {
  switch (c.kind) {
    case 'inquiry':
    case 'review':
    case 'quote_draft':
    case 'contract_draft':
    case 'dispute':
    case 'mark_complete':
      return c.createdAt;
    case 'lock_request':
    case 'lock_request_lapsed':
    case 'delete_request':
      return c.requestedAt;
    case 'date_change':
    case 'change_order':
      return c.askedAt;
    case 'lock':
    case 'later_payment':
      return c.recordedAt;
    case 'message':
      return c.lastMessageAt;
    case 'meeting':
      return c.proposedAt;
  }
}

/** 🔎 15 Nov ("Verified only"): no find lock speaks any more — the `findlock` moment now shows no notice. */
function labFindLockNotice() {
  const n = findabilityNotice(
    shopFindability({
      publicVisibility: 'hidden',
      railShowing: false,
      findLock: { state: 'until_verified' },
    }),
  );
  return n ? { title: n.title, body: n.body, cta: n.cta ?? null } : null;
}
