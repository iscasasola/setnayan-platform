/**
 * /dev/supplier-lab — the supplier dashboard redesign on fixture data: no
 * sign-in, no database (corpus `SUPPLIER_DASHBOARD_REDESIGN_2026-10-08_fable.md`,
 * prototype `prototypes/supplier_dashboard_2026-10-08_fable.html`). DEV-ONLY:
 * production builds 404 this route, the same kill-switch as `/dev/home-lab`.
 * It draws the REAL supplier components, so what it shows is what ships.
 *
 *   ?easy=setup&docs=none|checking|fix&gbb=0..3   🧰 a NEW SHOP's six steps done in place (owner 2026-10-28)
 *                     &coarse=1  🔢 an /open-shop shop ([coarse, leaf]) — ONE service, three cards (owner 2026-10-29)
 *   ?easy=<moment>&sup=<supplier>   THE SIMPLER TODAY (owner APPROVE 2026-10-14) on the prototype's own people —
 *                     moments normal · setup · ask · eventday · locked · hallask · agreed; suppliers parish · caterer ·
 *                     studio · venue (`today-easy-lab.tsx`; the same assembly + screen as the page)
 *   &shell=1          the REAL One Shell around the body (rail · the 72-px strip from 701 · the 440 panel), as the
 *                     dashboard draws it — `../_components/supplier-lab-shell.tsx` (desktop, 2026-10-23)
 *   ?s=today          Today — Next card "1 of 3", numbers, Coming up, Also waiting, Shop (frame 01)
 *   ?s=day            Today on an event day — the dark card, Run the day        (frame 02)
 *   ?s=fail           the desk and payday could not be read — said, never 0     (frame 15)
 *   ?s=datechange     the Next card is a date change — Move · Unlock            (frame 31)
 *   ?s=doors          the rules that are not a customer's ask, as rows — and two unpaid booking fees
 *   ?s=fees           one ask (the Next card) and two unpaid booking fees — the fees carry the "Also waiting" heading
 *   ?s=clear          nothing waiting
 *   &earned=verified|milestone   🏅 Today's "newly earned" line (`badge-earned-line.tsx`) above the screen, on lab
 *                     facts handed in as data: URIs — e.g. ?s=clear&earned=verified is the owner's 2026-10-28 phone shot
 *   &toast=1          the outcome: the shared top toast + the status line (&toast=refused · &toast=failed · &toast=note)
 *   ?thumb=people     the frosted thumb row: a search field (≥ 60 %) + Add     (frame 03)
 *   ?thumb=customer   Chat (main) · Quote · Payment · Call                     (frame 06)
 *   ?thumb=money      Log a payment — a form's submit through the button rule  (frame 05)
 *   ?s=couple-photos  📸 Photos couples shared — Approve · Decline · Take off, in place (`couple-photos-lab.tsx`);
 *                     &card=1 the service card with an approved couple photo and its credit line (owner 2026-10-30)
 *   ?s=chat-ask       💬 the chat on a couple's FIRST message — their ask at the top: the event's fixed lines, Decline ·
 *                     Ask a question · Accept (supplier dashboard v13, `chat-lab.tsx`)
 *   ?s=events         Customers › Events (People until 2026-10-30): the approved v13's own five events — one row per
 *                     event, Indalecio & Claire twice (their wedding and their lunch); &shell=1 for the rail + two columns
 *   ?s=people         Customers › Events on the older fixture set: rows, outside clients, kept notes, search + Add (frame 03)
 *     &q=ana · &lane=outside|waiting|… · &add=1 (the Add sheet) · &toast=added|removed|failed
 *   ?s=clash          two couples holding one Saturday — the warn row above the list
 *   ?s=empty          nobody yet       ?s=fail   payday + roster could not be read — said     ?s=nopools  Add with no schedule
 *   ?s=dates          Customers › Dates (S-PR3): the month in kind 31, the picked day's rows, Block days · Waitlist ·
 *                     Capacity, QR codes (frame 04)  &open=block|waitlist|capacity · &toast=blocked|failed
 *   ?s=dates-free     one calendar, no waiting list on the plan (frame 29)   ?s=dates-empty  no calendar yet ("Not set")
 *   ?s=dates-day      one day (frame 35)   ?s=dates-dayblocked  a blocked day with a hold and a waiting list
 *   ?s=qr · qr-booked · qr-issued · qr-fail   the one QR codes page (frames 10 · 40) &open=issued
 *                     &place=promote  the Shortlist code as Shop › Promote draws it (2026-11-05)
 *   ?s=qr-page · qr-dates                    My page / Check a date + the door sticker (2026-11-05)
 *   ?s=money          Customers › Money (S-PR4): Received · To come in · meter, Next in ▾ rows, Setnayan fee rows,
 *                     This year, Log a payment (frame 05)  &next=next|all · &open=log
 *   ?s=money-waived   every fee waived (frame 30)   ?s=money-locked  the year on a plan without it
 *   ?s=money-empty    no payment plan yet           ?s=money-fail    nothing could be read — said, never ₱0 (frame 15)
 *   &wallet=checking|resubmit|unread   the shop-wallet row's states   &open=wallet|wallet-unavailable|wallet-paused|wallet-empty  its sheet
 *   ?s=library        🌱🖼 the inspiration library (owner 2026-10-19) on a lab shop — upload · from your shop's photos · the
 *                     screen's refusal; &view=review the lab's Approve; then /dev/details-lab?look=1&studio=1&library=1
 *                     is the couple's Search ideas on the same memory (`library-lab-server.ts`). &library=1 on ?easy=…
 *                     draws Today's "Add to the inspiration library" row.
 *   ?s=suggest        🤝🖼 a booked florist on a lab couple's Palette (owner 2026-10-19, prototype
 *                     `supplier_inspiration_suggestions_2026-10-19.html` frames 1–2): "＋ Suggest a photo" on its own parts
 *                     only · upload or "Choose from your shop's photos" · &sent=1 one waiting · &sup=stylist|gown
 *                     (`suggest-lab.tsx`, stand-in writes; /dev/details-lab?look=1&studio=1&suggest=1 is the couple's side)
 *   ?s=coord-today · coord-events · coord-customer  🗂 the coordinator's door (owner 2026-10-28, `coord-lab.tsx`);
 *                     &none=1 the no-access case   &cohost=1 👥 a supplier who is only a co-host (owner 2026-10-29)
 *   ?s=hub            🗓 the supplier's Hub, set up (v13, `hub-lab.tsx`): &seg=setup|crew|pages · &ev=ic (today, you run
 *                     it) · rf (your service only) · lk (locked by its booking fee) · mj (run, no day of yours)
 *   ?s=event-hub      🧭 the supplier's Event Hub (the live page, v13 frame, `event-hub-lab.tsx`): &view=day|scanner|announce
 *                     · &state=moved|skipped (the run of show after a Change the schedule, 2026-11-04) · asks (the crew's
 *                     skip asks waiting on the floor, 2026-11-05)
 *                     🎟 &scan=on|two|fresh|unread the supplier claim scanner · &answer=claimed|already|souvenir-desk|not|
 *                     nosignal|name its result line (2026-11-04) · 📷 &cam=1|checking|offline|sent|listening|iphone|nocam the
 *                     scanner's full-screen camera (drawing `supplier_scan_camera_2026-12-07_fable.html`, 8 Dec)
 *   ?s=scan-guest     🎟 the guest's claim stubs, as tickets (&stubs=all|arrival|unread|book|me|used|tear) · ?s=scan-couple the couple's Suppliers' scans
 *                     (&state=empty|unread) — `scan-lab.tsx`
 *   ?s=schedule       🤝 the supplier's part of the schedule (Step 4b, `schedule-lab.tsx`): + My moment · My times · Suggest ·
 *                     Take back · Seen · Confirm my times; &state=week|confirmed|auto|seen|unlinked|fail · 🏛 venue|held (venue hours) · 🚗 clash|clashfail
 *   ?s=crew-phone     📱 the crew phone (`hub-lab.tsx` CrewPhoneLab): &state=name|waiting|member|helper|helper-shop|ended
 *                     · &skip=locked|asked (a Member's Ask to skip, 2026-11-05: a locked part · a part already asked)
 *   ?s=details · page · collections  &who=parish|caterer|studio — Your details · Your page · Your collections (step 5,
 *                     `page-lab.tsx`; &draft=1 on page seeds a waiting change)
 *
 * ⚠ The Today states mount the SHIPPED answer actions, exactly as the page
 * does — the lab adds no server action of its own for them (the library state's one dev-only stand-in, `library-lab-server.ts`, holds no database). With no session every one
 * of them refuses; nothing is written from here.
 */
import type { ReactNode } from 'react';
// 📷 The scanner's camera wears the Papic camera's sheet and the supplier's blue look (`&cam=` on the Scanner view).
import '@/app/papic/guest/_components/papic-challenges.css';
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { notFound } from 'next/navigation';
import { SupplierLabShell, type SupplierLabMeasure } from '../_components/supplier-lab-shell';
import { ScheduleLab } from './schedule-lab';
import { Check, MessageSquare, Phone, Plus, Send, Wallet } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { SupplierSubmit } from '@/app/vendor-dashboard/_components/supplier-submit';
import { SupplierTodayScreen } from '@/app/vendor-dashboard/_components/supplier-today-screen';
import { assembleSupplierToday } from '@/lib/supplier-today-view';
import { SupplierToast } from '@/app/vendor-dashboard/_components/supplier-toast';
import { cardTimestamp, type UpcomingEventRow, type WhatsNewCard } from '@/lib/vendor-overview';
import { acceptInquiry, declineInquiry } from '@/lib/chat-actions';
import {
  vendorAcknowledgeDeposit,
  vendorMarkServiceComplete,
  vendorRejectDeposit,
  vendorAgreeToLock,
  vendorDeclineLock,
  vendorAgreeToDeletion,
  vendorDeclineDeletion,
  vendorAnswerDateChange,
} from '@/app/vendor-dashboard/clients/[eventId]/actions';
import { postVendorReply } from '@/app/vendor-dashboard/reviews/actions';
import { respondAppointment } from '@/app/_components/appointments-actions';
import type { TodayActions } from '@/app/vendor-dashboard/_components/supplier-today-screen';
import { splitDesk } from '@/lib/vendor-desk-disposition';
import type { DueFeeBill } from '@/lib/booking-fee-disclosure';
import { PeopleLab } from './people-lab';
import { ChatAskLab } from './chat-lab';
import { COORD_STATES, CoordLab, type CoordState } from './coord-lab';
import { CrewPhoneLab, HubLab } from './hub-lab';
import { EventHubLab } from './event-hub-lab';
import { ScanLab } from './scan-lab';
import { PhotoMarkLab } from './photo-mark-lab';
import { shopMarkFromRow } from '@/lib/supplier-mark-spec.server';
import { renderUrlQrSvg } from '@/lib/qr';
import { TOURS } from '@/lib/tours';
import { SETUP_TOUR_KEY } from '@/lib/supplier-setup';
import { LAB_SHOP_QR_URL } from './today-easy-lab';
import { EASY_MOMENTS, EASY_SUPPLIERS, TodayEasyLab, type EasyMoment, type EasySupplier } from './today-easy-lab';
import { DATES_STATES, DatesLab, type DatesState } from './dates-lab';
import { MONEY_STATES, MoneyLab, type MoneyState } from './money-lab';
import { LabEarnedLine, PAGE_LAB_STATES, PageLab, type PageLabState } from './page-lab';
import { LibraryLab } from './library-lab';
import { libraryLab, type LabLibraryAsset } from './library-lab-server';
import { LAB_LIBRARY_CARDS, LAB_LIBRARY_SHOP, LAB_SHOP_PHOTOS } from './library-lab-fixture';
import { cardChoicesByPart } from '@/lib/inspiration-card-link';
import { formatPhpRounded } from '@/lib/php';
import { canonicalServicesForSlot } from '@/lib/moodboard-gallery';
import { uploadableSlotsForShop } from '@/lib/moodboard-gallery-upload';
import { slotForShopKind } from '@/lib/moodboard-library-access';
import { SuggestLab } from './suggest-lab';
import { CouplePhotosLab } from './couple-photos-lab';
import { LAB_SUGGEST_COUPLE, LAB_SUGGEST_FIVE } from './suggestion-lab-fixture';
import { buildSupplierBoard, firstOwnPart, ownLaneWords } from '@/lib/supplier-suggest-board';
import { suggestablePartsForShop, supplierTradeWord } from '@/lib/inspiration-suggestion-parts';
import { fallbackInspirationParts } from '@/lib/inspiration-parts';
import { supplierRoleLine } from '@/lib/inspiration-suggestions';
import { canonicalServicesForTile } from '@/lib/vendor-counts';
import { MyQrsLab } from './my-qrs-lab';

/** `events` — the approved v13's own five events (Customers › Events); `people` stays a working address for older links. */
const PEOPLE_STATES = ['events', 'people', 'clash', 'empty', 'fail', 'nopools'] as const;

export const dynamic = 'force-dynamic';

const ICON = { 'aria-hidden': true, strokeWidth: 1.9 } as const;

/* ── Today's fixtures — the prototype's own people and dates (frame 01). ── */
const NOW = Date.parse('2026-10-02T02:00:00Z'); // Fri Oct 2, 10:00 in Manila
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

const up = (id: string, eventName: string, date: string, place: string, inDays: number, thread = true): UpcomingEventRow => ({
  id: `up-${id}`,
  eventId: id,
  eventName,
  date,
  place,
  category: 'photo_video',
  inDays,
  href: `/vendor-dashboard/clients/${id}?tab=details`,
  threadHref: thread ? `/vendor-dashboard/messages/t-${id}` : null,
  opensCard: true,
});

const COMING = [
  up('reyes', 'Reyes debut', '2026-10-03', 'Tagaytay', 1),
  up('cruz', 'Cruz wedding', '2026-10-04', 'Makati', 2),
  up('bautista', 'Bautista christening', '2026-10-10', 'Quezon City', 8),
];

const REPLY: WhatsNewCard = {
  kind: 'message',
  id: 'msg-1',
  threadId: 't-ana',
  eventId: 'ana',
  coupleName: 'Ana & Miguel',
  excerpt: 'Are you free on March 13? About 150 guests in Tagaytay.',
  lastMessageAt: ago(2),
};
const BOOKING: WhatsNewCard = {
  kind: 'lock_request',
  id: 'ask-1',
  eventId: 'rolando',
  eventVendorId: 'ev-rolando',
  coupleName: 'Rolando & Carmen',
  eventDate: '2026-11-21',
  requestedAt: ago(20),
  expiresAt: new Date(NOW + 5 * 86_400_000).toISOString(),
};
const QUOTE: WhatsNewCard = {
  kind: 'quote_draft',
  id: 'quote-1',
  proposalId: 'p1',
  publicId: null,
  eventId: 'katrina',
  title: 'Katrina Ocampo · debut',
  totalCentavos: 4_500_000,
  createdAt: ago(40),
};
const DATE_CHANGE: WhatsNewCard = {
  kind: 'date_change',
  id: 'dc-1',
  eventId: 'cruz',
  eventVendorId: 'ev-cruz',
  coupleName: 'The Cruz wedding',
  fromDate: '2026-10-04',
  fromPrecision: 'day',
  proposedDate: '2026-10-11',
  proposedPrecision: 'day',
  askedAt: ago(20),
  dueAt: new Date(NOW + 2 * 86_400_000 - 3_600_000).toISOString(),
};
const LAPSED: WhatsNewCard = {
  kind: 'lock_request_lapsed',
  id: 'lapsed-1',
  eventId: 'old',
  eventVendorId: 'ev-old',
  coupleName: 'Jo & Sam',
  eventDate: '2026-12-05',
  requestedAt: ago(200),
  expiresAt: ago(30),
};

type TodayState = {
  whatsNew: WhatsNewCard[];
  upcoming: UpcomingEventRow[];
  deskIncomplete: boolean;
  owedPhp: number | null;
  extras?: boolean;
  /** Two unpaid booking fees, and nothing else under Also waiting. */
  bills?: boolean;
};

const TODAY: Record<string, TodayState> = {
  today: { whatsNew: [REPLY, BOOKING, QUOTE], upcoming: COMING, deskIncomplete: false, owedPhp: 48_000 },
  day: {
    whatsNew: [BOOKING],
    upcoming: [up('cruz', 'Cruz wedding', '2026-10-02', 'Makati Shangri-La', 0), COMING[2]!],
    deskIncomplete: false,
    owedPhp: 48_000,
  },
  fail: { whatsNew: [], upcoming: COMING, deskIncomplete: true, owedPhp: null },
  datechange: { whatsNew: [REPLY, DATE_CHANGE, BOOKING, LAPSED], upcoming: COMING, deskIncomplete: false, owedPhp: 48_000 },
  doors: { whatsNew: [REPLY], upcoming: COMING, deskIncomplete: false, owedPhp: 48_000, extras: true },
  fees: { whatsNew: [REPLY], upcoming: COMING, deskIncomplete: false, owedPhp: 48_000, bills: true },
  clear: { whatsNew: [], upcoming: [], deskIncomplete: false, owedPhp: 0 },
};

/* Two unpaid booking fees (`?s=doors`): the Next card shows the first, the hairline rows the second. */
const LAB_TODAY = '2026-10-02';
/** Production measured 2026-10-14: the fee lock IS enforced (platform_settings switch) — the lab says what it says. */
const LAB_FEE_ENFORCED = true;
const FEE_BILLS: DueFeeBill[] = [
  { orderId: 'S89O-LAB0000001', amountPhp: 750, eventId: 'ana', coupleName: 'Ana & Miguel', dueOn: '2026-10-09' },
  { orderId: 'S89O-LAB0000002', amountPhp: 1200, eventId: 'rolando', coupleName: 'Rolando & Carmen', dueOn: '2026-10-01' },
];

const TOASTS: Record<string, { text: string; tone: 'ok' | 'note' | 'bad'; retry?: boolean }> = {
  '1': { text: 'Done — you told them you can move. Your held day moves with the date when they apply it.', tone: 'ok' },
  note: { text: 'You had already agreed to this one — nothing changed.', tone: 'note' },
  refused: {
    text: 'This request ran out of time before it was answered, so it has closed. If the couple still wants you, ask them to send it again.',
    tone: 'bad',
  },
  failed: { text: 'That did not go through. Nothing changed — please try again.', tone: 'bad', retry: true },
};

/* The SHIPPED answers, exactly as the page mounts them — with no session every one refuses; nothing is written. */
const ACTIONS: TodayActions = {
  acceptInquiry,
  declineInquiry,
  confirmLock: vendorAcknowledgeDeposit,
  rejectLock: vendorRejectDeposit,
  agreeLock: vendorAgreeToLock,
  declineLock: vendorDeclineLock,
  agreeDeletion: vendorAgreeToDeletion,
  declineDeletion: vendorDeclineDeletion,
  answerDateChange: vendorAnswerDateChange,
  postReviewReply: postVendorReply,
  respondMeeting: respondAppointment,
  markServiceComplete: vendorMarkServiceComplete,
};

function TodayLab({ state, toast, earned }: { state: TodayState; toast: string | undefined; earned?: string }) {
  const { answer: needsAnswer, news: closed } = splitDesk(state.whatsNew);
  const findability = state.extras
    ? { title: 'Couples can’t find you yet.', body: 'Your shop is approved, but it is not showing in the marketplace.', cta: { label: 'Ask us to list your shop', href: '/help#contact' } }
    : null;
  const bills = state.extras || state.bills ? FEE_BILLS : [];
  // The same assembly and the same screen as the Today page (`assembleSupplierToday` · `SupplierTodayScreen`).
  const view = assembleSupplierToday({
    needsAnswer,
    closed,
    deskIncomplete: state.deskIncomplete,
    upcoming: state.upcoming,
    schedules: { pools: [], outside: [], complete: true },
    firstSteps: null,
    verified: true,
    findable: !state.extras,
    findability,
    feeBills: bills,
    feeEnforced: LAB_FEE_ENFORCED,
    earnings: state.owedPhp === null ? null : { confirmedPhp: 0, expectedPhp: state.owedPhp, paydayMeasured: true },
    // The shipped sentence's two figures — a credit that ends in three days. The lab types no peso figure of its
    // own (`public-price-literals`): the amount is the shipped notice's own fixture.
    credit: state.extras ? { creditPhp: 2500, tierExpiresAt: new Date(NOW + 3 * 86_400_000).toISOString(), href: '/vendor-dashboard/subscription' } : null,
    payoutReadiness: state.extras ? 'none' : 'unreadable',
    payoutHref: '/vendor-dashboard/profile#pay',
    shop: { name: 'Lumina Studio', categoryWord: 'Photo & video', details: { done: 6, total: 6, complete: true }, awardWord: null, milestoneWord: null },
    views: 312,
    inquiries28: 14,
    dayFacts: null,
    todayIso: LAB_TODAY,
    now: NOW,
    since: cardTimestamp,
  });
  const t = toast ? TOASTS[toast] : undefined;
  return (
    <div className="min-h-screen bg-cream px-4 pb-32 pt-4" data-supplier-lab="today">
      {t ? <SupplierToast {...t} line={false} /> : null}
      {earned ? <LabEarnedLine which={earned} /> : null}
      <SupplierTodayScreen
        view={view}
        outcome={t ? { text: t.text, tone: t.tone } : null}
        todayIso={LAB_TODAY}
      />
    </div>
  );
}

export default async function SupplierLabPage({
  searchParams,
}: {
  searchParams: Promise<{ hero?: string; shop?: string; win?: string; thumb?: string; s?: string; toast?: string; q?: string; lane?: string; add?: string; open?: string; next?: string; mpage?: string; easy?: string; sup?: string; who?: string; draft?: string; library?: string; view?: string; sent?: string; rail?: string; logo?: string; gift?: string; invited?: string; shell?: string; wallet?: string; port?: string; spot?: string; none?: string; unread?: string; cohost?: string; asked?: string; coarse?: string; at?: string; docs?: string; gbb?: string; earned?: string; door?: string; block?: string; gear?: string; fail?: string; seg?: string; ev?: string; state?: string; skip?: string; card?: string; domains?: string; scan?: string; answer?: string; two?: string; stubs?: string; review?: string; numbers?: string; cam?: string; place?: string; code?: string; verified?: string; locked?: string; v2?: string; cards?: string; tomorrow?: string; wrap?: string; old?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const q = await searchParams;
  /* &shell=1 — the REAL One Shell around the body, as the dashboard draws it (rail · strip from 701 · the 440 panel). */
  /* 📌 The address each state draws, so the pinned row's page menu ▾ names it (v13 frame, 2026-10-29). */
  const labPage = (() => {
    const s = q.s ?? '';
    if (/^(events|people|clash|empty|fail|nopools)$/.test(s)) return '/vendor-dashboard/customers';
    if (s === 'chat-ask') return '/vendor-dashboard/customers';
    if ((s.startsWith('qr') && q.place === 'promote') || s === 'qr-page' || s === 'qr-dates') return '/vendor-dashboard/shop/promote';
    if (s.startsWith('dates') || s.startsWith('qr')) return '/vendor-dashboard/customers?seg=dates';
    if (s.startsWith('money')) return '/vendor-dashboard/customers?seg=money';
    if (s === 'page') return '/vendor-dashboard/website';
    if (s === 'collections') return '/vendor-dashboard/collections';
    if (s === 'services' || s.startsWith('my-qr')) return '/vendor-dashboard/shop';
    if (s === 'analytics') return '/vendor-dashboard/shop';
    if (s === 'details') return '/vendor-dashboard/profile';
    if (s === 'hub') return '/vendor-dashboard/on-the-day';
    if (s === 'event-hub') return '/vendor-dashboard/on-the-day/live/ic';
    return '/vendor-dashboard';
  })();
  const wrap = (node: ReactNode, measure: SupplierLabMeasure) =>
    q.shell === '1' ? (
      <SupplierLabShell measure={measure} page={labPage}>
        {node}
      </SupplierLabShell>
    ) : (
      node
    );
  if (q.easy && (EASY_MOMENTS as readonly string[]).includes(q.easy)) {
    // 🧰 `?easy=setup` defaults to the CATERER: its six steps draw `labSetupDetails` (Tita Nena's Catering · /caterer) and
    // its offer step counts catering cards, so the SHOP row under them must be that same shop. It defaulted to the
    // studio and drew "Lumina Studio · Photo & video" under Tita Nena's steps — two shops on one screen, which the real
    // page cannot do (both read the one `profile`) (Build 3 empty modes, 9 Nov).
    const sup = (EASY_SUPPLIERS as readonly string[]).includes(q.sup ?? '') ? (q.sup as EasySupplier) : q.easy === 'setup' ? 'caterer' : 'studio';
    return wrap(<TodayEasyLab sup={sup} moment={q.easy as EasyMoment} actions={ACTIONS} cards={/^\d+-\d+$/.test(q.cards ?? '') ? { live: Number(q.cards!.split('-')[0]), hidden: Number(q.cards!.split('-')[1]) } : null} library={q.library === '1'} rail={q.rail === 'service' || q.rail === 'docs' ? q.rail : null} logoNext={q.logo === '1'} tomorrow={q.tomorrow === '1'} wrap={q.wrap === '1'} gift={q.gift === 'running' || q.gift === 'soon' ? q.gift : null} docs={q.docs === 'checking' || q.docs === 'fix' || q.docs === 'some' || q.docs === 'unread' ? q.docs : 'none'} gbb={q.gbb ? Number(q.gbb) : 2} coarse={q.coarse === '1'} qrSvg={q.easy === 'setup' ? await renderUrlQrSvg(LAB_SHOP_QR_URL, 220).catch(() => null) : null} tourScript={TOURS[SETUP_TOUR_KEY].spotlight ?? null} heroPhoto={q.hero === '1'} v2={q.v2 === '1'} oldSetup={q.old === '1'} />, 'today');
  }
  if (q.s === 'my-qrs' || q.s === 'my-qr') {
    /* 🔳 Shop › My QRs (owner 23 Nov 2026) — `my-qrs-lab.tsx`; &code=page|reviews|shortlist|dates · &state=fail|no-address. */
    return wrap(<MyQrsLab s={q.s} code={q.code} state={q.state} />, 'own');
  }
  if (q.s === 'hub') {
    /* 🗓 The supplier's Hub, set up (v13, owner 2026-10-29) — `hub-lab.tsx`; &seg=setup|crew|pages · &ev=ic|rf|lk|mj. */
    return wrap(<HubLab seg={q.seg} ev={q.ev} />, 'own');
  }
  if (q.s === 'event-hub') {
    /* 🧭 The supplier's Event Hub (the live page) in its v13 frame — `event-hub-lab.tsx`; &view=day|scanner|announce. */
    return wrap(<EventHubLab view={q.view} scan={q.scan} answer={q.answer} numbers={q.numbers} state={q.state} cam={q.cam} />, 'own');
  }
  if (q.s === 'photo-mark') {
    /* 🔏 The Seal and plate + the Frame step on the REAL uploader (#7246 · #7247) — `photo-mark-lab.tsx`; &verified=1. */
    // 🔏 The lab's two sample shops, their marks built on the server the way the app builds them (QR grid included).
    const sampleRow = { business_name: 'Liwanag Lights & Sound', business_slug: 'liwanag-lights', logo_url: 'r2://setnayan-media/vendors/lab/logo.png', next_renewal_due_at: null };
    const specs = {
      verified: shopMarkFromRow({ ...sampleRow, verification_state: 'verified' }).spec,
      unverified: shopMarkFromRow({ ...sampleRow, verification_state: 'unverified' }).spec,
    };
    return <PhotoMarkLab verified={q.verified === '1'} specs={specs} />;
  }
  if (q.s === 'scan-guest' || q.s === 'scan-couple') {
    /* 🎟 The supplier claim scanner's guest card and the couple's list (2026-11-04) — `scan-lab.tsx`; &stubs=… · &state=… */
    return <ScanLab side={q.s === 'scan-couple' ? 'couple' : 'guest'} stubs={q.stubs} state={q.state} review={q.review} />;
  }
  if (q.s === 'crew-phone') {
    /* 📱 The crew phone's screens (owner 2026-10-29) — no shell: crew never see the supplier's frame. */
    return <CrewPhoneLab state={q.state} skip={q.skip} />;
  }
  if (q.s && (COORD_STATES as readonly string[]).includes(q.s)) {
    /* 🗂 The coordinator's door (owner 2026-10-28) — `coord-lab.tsx`; `&none=1` = no live coordinator access. */
    return <CoordLab state={q.s as CoordState} none={q.none === '1'} unread={q.unread === '1'} cohost={q.cohost === '1'} at={q.at} actions={ACTIONS} />;
  }
  if (q.s === 'couple-photos') {
    /* 📸 Photos couples shared, waiting for Approve (owner 2026-10-30) — `&card=1` the service card with an approved
       one and its credit line. Stand-in writes only (`couple-photos-lab.tsx`). */
    return <CouplePhotosLab card={q.card === '1'} />;
  }
  if (q.s === 'schedule') {
    /* 🤝 The supplier's part of the schedule (Step 4b) — `schedule-lab.tsx`; &state=week|confirmed|auto|seen|unlinked|fail. */
    return wrap(<ScheduleLab state={q.state} />, 'own');
  }
  if (q.s === 'suggest') {
    /* 🤝🖼 A booked florist on a lab couple's Palette (prototype frames 1–2) — `&sent=1` one photo already waiting;
       `&sup=stylist|gown` the same board for a stylist or a gown maker. Stand-in writes only (`suggest-lab.tsx`). */
    const services = canonicalServicesForTile(q.sup === 'stylist' ? 'stylist_decorator' : q.sup === 'gown' ? 'brides_attire' : 'florist');
    const parts = suggestablePartsForShop(services, fallbackInspirationParts());
    const board = buildSupplierBoard({
      palette: { reception: LAB_SUGGEST_FIVE },
      five: LAB_SUGGEST_FIVE,
      /* Prototype frame 1: the couple has no photos on these parts yet. */
      photosBySlot: {},
      suggestable: new Set(parts.map((p) => p.key)),
    });
    return (
      <SuggestLab
        board={board}
        couple={LAB_SUGGEST_COUPLE}
        eventLine="Sat, Mar 13, 2027 · Tagaytay"
        roleLine={supplierRoleLine(supplierTradeWord(services, firstOwnPart(board), fallbackInspirationParts()), ownLaneWords(board))}
        sent={q.sent === '1'}
        cardsByPart={labCardsByPart(parts.map((p) => p.key))}
      />
    );
  }
  if (q.s === 'library') {
    /* 🌱🖼 The inspiration library on a lab shop — its writes kept in this dev server's memory (`library-lab-server.ts`). */
    const state = (await libraryLab({ op: 'state' })) as { assets: LabLibraryAsset[]; shopPhotos: typeof LAB_SHOP_PHOTOS };
    return (
      <div className="min-h-screen bg-cream text-ink">
        <LibraryLab
          view={q.view === 'review' ? 'review' : 'supplier'}
          assets={state.assets}
          shopPhotos={[...state.shopPhotos]}
          gallerySlots={uploadableSlotsForShop(LAB_LIBRARY_SHOP.services, fallbackInspirationParts())}
          shopName={LAB_LIBRARY_SHOP.business_name}
          cardsByPart={labCardsByPart(uploadableSlotsForShop(LAB_LIBRARY_SHOP.services, fallbackInspirationParts()).map((s) => s.key))}
          startSlot={slotForShopKind(uploadableSlotsForShop(LAB_LIBRARY_SHOP.services, fallbackInspirationParts()), LAB_LIBRARY_SHOP.services, fallbackInspirationParts(), (t) => canonicalServicesForTile(t as Parameters<typeof canonicalServicesForTile>[0]))}
        />
      </div>
    );
  }
  if (q.s === 'chat-ask') {
    /* 💬 The chat on a couple's first message — their ask at the top (supplier dashboard v13, `chat-lab.tsx`). */
    return wrap(<ChatAskLab />, 'own');
  }
  if (q.s && (PEOPLE_STATES as readonly string[]).includes(q.s)) {
    return wrap(<PeopleLab variant={q.s} q={q.q} lane={q.lane} toast={q.toast} add={q.add === '1'} door={q.door} block={q.block} gear={q.gear === '1'} />, 'own');
  }
  if (q.s && (DATES_STATES as readonly string[]).includes(q.s)) {
    return wrap(<DatesLab state={q.s as DatesState} toast={q.toast} open={q.open} gear={q.gear === '1'} place={q.place === 'promote' ? 'promote' : 'customers'} />, 'wide');
  }
  if (q.s && (PAGE_LAB_STATES as readonly string[]).includes(q.s)) {
    return wrap(<PageLab state={q.s as PageLabState} who={q.who} draft={q.draft === '1'} invited={q.invited === '1'} asked={q.asked === '1'} port={q.port} fail={q.fail === '1'} gear={q.gear === '1'} domains={q.domains === '1'} shop={q.shop} win={q.win} locked={q.locked === '1'} none={q.none === '1'} />, 'own');
  }
  if (q.s && (MONEY_STATES as readonly string[]).includes(q.s)) {
    return wrap(<MoneyLab state={q.s as MoneyState} next={q.next} open={q.open} mpage={q.mpage} wallet={q.wallet} />, 'reading');
  }
  const today = q.s ? TODAY[q.s] : undefined;
  if (today)
    return wrap(
      <>
        <TodayLab state={today} toast={q.toast} earned={q.earned} />
      </>,
      'today',
    );
  const thumb = q.thumb ?? 'people';
  return (
    <div className="min-h-screen bg-cream px-4 pb-40 pt-3" data-supplier-lab={thumb}>
      {/* Rows to scroll under the glass, so the frost has something to blur. */}
      <ul>
        {Array.from({ length: 14 }, (_, i) => (
          <li key={i} className="border-t border-ink/10 py-3 text-[15px] text-ink first:border-t-0">
            Customer {i + 1}
            <span className="block text-[13px] text-ink/60">Wedding · Mar 13, 2027 · Tagaytay</span>
          </li>
        ))}
      </ul>

      {thumb === 'customer' ? (
        <SupplierThumbRow name="customer" label="Customer actions">
          <ActionButton tone="brand" main icon={<MessageSquare {...ICON} />} label="Chat" href="/dev/supplier-lab?thumb=customer" />
          <ActionButton tone="neutral" icon={<Send {...ICON} />} label="Quote" href="/dev/supplier-lab?thumb=customer" />
          <ActionButton tone="neutral" icon={<Wallet {...ICON} />} label="Payment" href="/dev/supplier-lab?thumb=customer" />
          <ActionButton tone="neutral" icon={<Phone {...ICON} />} label="Call" href="/dev/supplier-lab?thumb=customer" />
        </SupplierThumbRow>
      ) : thumb === 'money' ? (
        <SupplierThumbRow name="money" label="Money actions">
          {/* A GET form back to the lab: the submit is real, nothing is written. */}
          <form action="/dev/supplier-lab" className="contents">
            <input type="hidden" name="thumb" value="money" />
            <SupplierSubmit tone="brand" main icon={<Check {...ICON} />} label="Log a payment" pendingLabel="Saving…" overlay={false} />
          </form>
        </SupplierThumbRow>
      ) : (
        <SupplierThumbRow name="people" label="Customer tools">
          <input type="search" placeholder="Search a customer" aria-label="Search a customer" />
          <ActionButton tone="brand" main icon={<Plus {...ICON} />} label="Add" href="/dev/supplier-lab?thumb=people" />
        </SupplierThumbRow>
      )}
    </div>
  );
}

/** 🔗🖼 The lab shop's cards per part — the REAL `cardChoicesByPart` over the lab cards (no database). */
function labCardsByPart(slots: readonly string[]) {
  const parts = fallbackInspirationParts();
  return cardChoicesByPart({
    slots,
    shopCards: [...LAB_LIBRARY_CARDS],
    servicesForSlot: (slot) => canonicalServicesForSlot(slot, parts),
    labelOf: (r) => r.title ?? 'Service',
    priceOf: (r) => (r.starting_price_php ? `from ${formatPhpRounded(r.starting_price_php)}` : null),
  });
}
