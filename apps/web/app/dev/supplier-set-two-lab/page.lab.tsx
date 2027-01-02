/**
 * /dev/supplier-set-two-lab — the eight supplier pages of "set two" on the November look (owner-approved 21 Nov 2026,
 * drawing `prototypes/supplier_pages_set2_2026-11-21/supplier_pages_set2_v2_fable.html`), each state the drawing draws,
 * inside the REAL supplier shell (`SupplierLabShell`) with the blue look on. No sign-in, no database: the page BODIES are
 * the shipped components, handed fixtures in place of the reads. DEV-ONLY: production builds 404 this route first thing.
 *
 *   (no params)   the list of states
 *   ?s=<state>    one state — e.g. `contract-draft`, `contract-failed`, `upload`, `upload-failed`
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import type { VendorContractRow } from '@/lib/contracts';
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { SupplierLabShell } from '../_components/supplier-lab-shell';
import { ContractBody, ContractReadFailed } from '@/app/vendor-dashboard/contracts/[contractId]/contract-body';
import { UploadContractBody } from '@/app/vendor-dashboard/contracts/new/upload-body';
import { BookingFeesBody } from '@/app/vendor-dashboard/booking-fees/booking-fees-body';
import { FEE_FREE_RULE_IN_APP } from '@/lib/booking-fee-who-words';
import { BookingFeeBody, BookingFeeReadFailed } from '@/app/vendor-dashboard/booking-fees/[orderId]/fee-body';
import { BOOKING_FEE } from '@/lib/booking-fee';
import { qrWords } from '@/lib/qr-amount-truth';
import { payAmount } from '@/lib/pay-amount';
import type { OrderRow, PaymentRow } from '@/lib/orders';
import type { PlatformSettingsRow } from '@/lib/platform-settings';
import { carryOnTheBill } from '@/lib/booking-fee-carry';
import type { WaivedFeeCharge } from '@/lib/booking-fee-disclosure';
import { CocktailBody, CocktailReadFailed } from '@/app/vendor-dashboard/clients/[eventId]/cocktail/cocktail-body';
import type { CocktailEditorData } from '@/app/vendor-dashboard/clients/[eventId]/cocktail/cocktail-editor';
import { EditorialMediaBody } from '@/app/vendor-dashboard/clients/[eventId]/editorial-media/editorial-media-body';
import { ChallengePhotosBody } from '@/app/vendor-dashboard/clients/[eventId]/challenge-photos/challenge-photos-body';
import { SeatPlanBody, SeatPlanReadFailed, type Plan } from '@/app/vendor-dashboard/clients/[eventId]/seat-plan/seat-plan-body';
import { ProductionSheetBody, ProductionSheetReadFailed } from '@/app/vendor-dashboard/clients/[eventId]/production-sheet/production-sheet-body';
import type { Metrics, PortionRule } from '@/app/vendor-dashboard/clients/[eventId]/production-sheet/production-sheet-model';
import { EventLockedByFee } from '@/app/vendor-dashboard/_components/event-locked-by-fee';


const CONTRACT: VendorContractRow = {
  contract_id: '00000000-0000-4000-8000-00000000c001',
  public_id: 'S89K-LAB0000001',
  vendor_profile_id: '00000000-0000-4000-8000-00000000v001',
  event_id: '00000000-0000-4000-8000-00000000e001',
  event_vendor_id: null,
  order_id: null,
  uploaded_by_user_id: '00000000-0000-4000-8000-00000000u001',
  title: 'Catering package — Dec 12',
  description: 'Plated dinner for 150, two buffet stations. Final count by Dec 1.',
  file_url: '#lab-file',
  file_name: 'catering-claire-indalecio.pdf',
  file_size_bytes: 1_258_291,
  mime_type: 'application/pdf',
  status: 'draft',
  sent_for_signature_at: null,
  fully_signed_at: null,
  cancelled_at: null,
  cancelled_by_user_id: null,
  cancelled_reason: null,
  created_at: '2026-11-20T07:40:00Z',
  updated_at: '2026-11-20T07:40:00Z',
};
const EVENT = { display_name: 'Claire & Indalecio', event_date: '2026-12-12' };
const EVENTS = [
  { id: '00000000-0000-4000-8000-00000000e001', title: 'Claire & Indalecio' },
  { id: '00000000-0000-4000-8000-00000000e002', title: 'Reyes & Santos' },
];


/* ── part 2 · inside a client ─────────────────────────────────────────────────────────────────── */
const EV = '00000000-0000-4000-8000-00000000e001';
const NAME = 'Claire & Indalecio';
const tables = (n: number, x0: number, y0: number) =>
  Array.from({ length: n }, (_, i) => ({
    table_id: `t${x0}-${i}`,
    label: `T${i + 1 + (x0 > 70 ? 4 : 0)}`,
    table_type: 'round_10',
    x: x0 + (i % 2) * 14,
    y: y0 + Math.floor(i / 2) * 18,
    rotation_deg: 0,
    seated: 8 + (i % 3),
  }));
const COCKTAIL: CocktailEditorData = {
  can_arrange: true,
  can_booth: true,
  venue: { width_m: 32, length_m: 24 },
  cocktail: { label: 'Cocktail Area', linked: false, x: 31, y: 35, w: 52, h: 56 },
  entrance: null,
  stage: { x: 81, y: 12, w: 30, h: 12 },
  dance: null,
  tables: [...tables(6, 68, 32), ...tables(2, 30, 80).map((t, i) => ({ ...t, x: 30 + i * 16, y: 80, label: `T${7 + i}` }))],
  booths: [
    { booth_id: 'b1', booth_type: 'dessert_station', label: 'Dessert Station', offerings: null, x: 22, y: 30, is_mine: true, vendor_name: null },
    { booth_id: 'b2', booth_type: 'photo_booth', label: 'Photo Booth', offerings: null, x: 40, y: 47, is_mine: false, vendor_name: 'Lumina' },
    { booth_id: 'b3', booth_type: 'mobile_bar', label: 'Mobile Bar', offerings: null, x: 18, y: 52, is_mine: false, vendor_name: 'Bar Co' },
  ],
  signs: [{ sign_id: 's1', label: 'Restrooms', x: 47, y: 20, rotation_deg: 0 }],
} as unknown as CocktailEditorData;
/** 🚪 A Cale-Ice-like plan (lab sample): hall 54 × 18 m, a full-width Foyer 54 × 8 m BELOW it, booths, a sign, standing
 *  pieces and doors in the foyer — the room the supplier's editor used to clip. Percent of the hall, sizes in metres. */
const FOYER_Y = 100 + (4 / 18) * 100;
const COCKTAIL_FOYER: CocktailEditorData = {
  ...COCKTAIL,
  venue: { width_m: 54, length_m: 18 },
  cocktail: { label: 'Foyer', linked: false, x: 50, y: FOYER_Y, w: 100, h: (8 / 18) * 100 },
  stage: { x: 50, y: 8, w: (10 / 54) * 100, h: (3 / 18) * 100 },
  tables: [...tables(6, 20, 30), ...tables(6, 66, 30)],
  booths: [
    { booth_id: 'f1', booth_type: 'mobile_bar', label: 'Tipsy Fella', offerings: null, x: 26.5, y: 106.9, is_mine: false, vendor_name: 'Tipsy Fella', shape: 'rect', width_m: 3.5, length_m: 1 },
    { booth_id: 'f2', booth_type: 'dessert_station', label: 'Latte Bar', offerings: null, x: 60, y: 108, is_mine: true, vendor_name: null, shape: 'round', width_m: 2, length_m: null },
    { booth_id: 'f3', booth_type: 'registration_desk', label: 'Front Desk', offerings: null, x: 84, y: 136, is_mine: false, vendor_name: null },
  ],
  signs: [{ sign_id: 'fs1', label: 'Restrooms', x: 12, y: 132, rotation_deg: 270 }],
  doors: [
    { id: 'q3-door', kind: 'main', room: 'hall', wall: 'bottom', at: 16.2, width_m: 2 },
    { id: 'q2-door-a', kind: 'main', room: 'hall', wall: 'bottom', at: 44.1, width_m: 2 },
    { id: 'q1-door-a', kind: 'main', room: 'hall', wall: 'bottom', at: 83.5, width_m: 2 },
    { id: 'foyer-west', kind: 'main', room: 'second', wall: 'left', at: 50, width_m: 2 },
    { id: 'svc', kind: 'service', room: 'hall', wall: 'top', at: 92, width_m: 2 },
  ],
  standing: [
    { id: 's1', x: 36, y: 118 },
    { id: 's2', x: 40, y: 128 },
    { id: 'c1', x: 70, y: 128, kind: 'coffee' },
    { id: 'ch1', x: 67, y: 132, kind: 'chair' },
    { id: 'ch2', x: 73, y: 132, kind: 'chair' },
  ],
} as unknown as CocktailEditorData;
/** Two flat sample photos (4×5 PNGs) — a warm one and a cool one, standing in for real shots. */
const P1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAFCAIAAADtz9qMAAAAFElEQVR4nGPcMK+NAQaYGJAAkRwAdNwB3i2pS2oAAAAASUVORK5CYII=';
const P2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAFCAIAAADtz9qMAAAAFElEQVR4nGNsmLSGAQaYGJAAkRwAbxwByKHL0xAAAAAASUVORK5CYII=';
const SEAT: Plan = {
  published_at: '2026-11-18T00:00:00Z',
  venue: { width_m: 32, length_m: 24 },
  stage: { x: 50, y: 8, w: 30, h: 10 },
  dance: { x: 50, y: 30, w: 26, h: 16 },
  entrance: { x: 50, y: 97 },
  service_entrance: { x: 96, y: 60 },
  cocktail: { label: 'Cocktail Area', x: 16, y: 72, w: 26, h: 34, venue: { width_m: null, length_m: null }, window: { label: 'Cocktails', start_at: '2026-12-12T18:00:00', end_at: '2026-12-12T19:00:00' } },
  dietary_included: true,
  tables: Array.from({ length: 8 }, (_, i) => ({
    table_id: `st${i}`, label: `Table ${i + 1}`, table_type: i % 3 === 0 ? 'long_banquet_10' : 'round_10', capacity: 10,
    x: i < 7 ? 38 + (i % 4) * 15 : null, y: i < 7 ? 52 + Math.floor(i / 4) * 20 : null, rotation_deg: 0, sort_order: i,
    seated: 8 + (i % 3), meal_counts: { chicken: 4, beef: 3, fish: 1 + (i % 2) },
    // A7-16: Tables 5 and 6 are joined by the hosts — one row under the group's name, one chain on the map.
    removed_seats: i === 1 ? [9] : [],
    link_group_id: i === 4 || i === 5 ? 'lab-family' : null,
    link_group_label: i === 4 || i === 5 ? 'Family table' : null,
  })),
  objects: [
    { object_id: 'o1', zone: 'cocktail', object_type: 'dessert_station', label: 'Dessert Station', x: 12, y: 70, is_mine: true, vendor_name: null },
    { object_id: 'o2', zone: 'reception', object_type: 'photo_booth', label: 'Photo Booth', x: 88, y: 30, is_mine: false, vendor_name: 'Lumina' },
  ],
};
const METRICS: Metrics = {
  as_of: '2026-11-20T13:14:00Z',
  event_date: '2026-12-12',
  finality: { is_provisional: true, responded_pct: 88, pending: 12, maybe: 8 },
  headcount_scenarios: { confirmed: 142, expected: 150, ceiling: 162 },
  invited: 186,
  declined: 24,
  meal_counts: { chicken: 61, beef: 42, fish: 23, vegetarian: 9, kids: 5, unspecified: 2 },
  per_block_headcount: {
    ceremony: { confirmed: 120, expected: 128, ceiling: 140 },
    cocktails: { confirmed: 138, expected: 146, ceiling: 158 },
    reception: { confirmed: 142, expected: 150, ceiling: 162 },
  },
  dietary_restriction_count: 6,
};
const RULES: PortionRule[] = [
  { rule_id: 'r1', label: 'Rice', unit: 'kg', qty_per_guest: 0.35, applies_to_meals: null, applies_to_block: null, headcount_basis: 'expected', waste_factor_pct: 10 },
  { rule_id: 'r2', label: 'Lechon', unit: 'kg', qty_per_guest: 0.25, applies_to_meals: null, applies_to_block: 'reception', headcount_basis: 'confirmed', waste_factor_pct: 5 },
  { rule_id: 'r3', label: 'Fish fillet', unit: 'kg', qty_per_guest: 0.2, applies_to_meals: ['fish'], applies_to_block: null, headcount_basis: 'confirmed', waste_factor_pct: 0 },
  { rule_id: 'r4', label: 'Canapés', unit: 'pcs', qty_per_guest: 6, applies_to_meals: null, applies_to_block: 'cocktails', headcount_basis: 'expected', waste_factor_pct: 10 },
];
const CREW = [
  { name: 'Lumina Studio', category: 'photo', meals: 4, fromListing: false },
  { name: 'Kuwerdas Band', category: 'band', meals: 6, fromListing: true },
  { name: 'Bloom & Twig', category: 'florist', meals: 3, fromListing: false },
  { name: 'Ilaw Lights', category: 'lights', meals: 5, fromListing: false },
];

/* ── part 4 · booking fees ────────────────────────────────────────────────────────────────────── */
const FEE_DUE: OrderRow = {
  order_id: '00000000-0000-4000-8000-00000000f001',
  public_id: 'S89O-7K2M9QX4TB',
  event_id: null,
  user_id: 'lab',
  service_key: 'vendor_booking_fee_lock:00000000-0000-4000-8000-00000000c0f1',
  description: 'Setnayan booking fee — up for verification, confirmation within 24 hrs',
  requested_total_php: 837.5,
  confirmed_total_php: null,
  status: 'awaiting_payment',
  reference_code: 'SNM51BN2RX',
  admin_notes: null,
  created_at: '2026-11-18T02:00:00Z',
  updated_at: '2026-11-18T02:00:00Z',
};
const FEE_PAID: OrderRow = { ...FEE_DUE, order_id: '00000000-0000-4000-8000-00000000f002', public_id: 'S89O-2PAIDLAB01', status: 'paid', reference_code: 'SN7QK2M4TX', requested_total_php: 1250, description: 'Setnayan booking fee', created_at: '2026-10-02T02:00:00Z' };
const WAIVED: WaivedFeeCharge[] = [
  { chargeId: 'w1', reason: 'free5', eventId: null, coupleName: 'Reyes & Santos', computedPhp: 612.5, ordinal: 1, waivedOn: '2026-10-20' },
];
const COVERED: WaivedFeeCharge = { chargeId: 'w2', reason: 'carry', eventId: null, coupleName: 'Cruz & Lim', computedPhp: 1000, ordinal: null, waivedOn: '2026-12-20' };
const SETTINGS = {} as PlatformSettingsRow;
const LOGGED: PaymentRow[] = [];
const feeView = (order: OrderRow, extra: Partial<Parameters<typeof BookingFeeBody>[0]> = {}) => (
  <BookingFeeBody
    orderId={order.order_id}
    order={order}
    headlineTotal={order.requested_total_php}
    payable={order.status === 'awaiting_payment'}
    foundLine="Found you on Setnayan · from Search, 3 Nov"
    topUp={null}
    pointer={qrWords(true, payAmount(order.requested_total_php), { reference: order.reference_code }).pointer}
    settings={SETTINGS}
    disputeStatus={null}
    disputeViewCount={null}
    decisionNote={null}
    canDispute={order.status === 'awaiting_payment'}
    loggedPayments={LOGGED}
    screenshots={{}}
    search={{}}
    {...extra}
  />
);

const STATES: Record<string, { label: string; draw: () => ReactNode }> = {
  'fees-list': {
    label: 'Booking fees · due, paid, waived',
    draw: () => <BookingFeesBody orders={[FEE_DUE, FEE_PAID]} due={[FEE_DUE]} settled={[FEE_PAID]} closed={[]} totalDue={837.5} waived={WAIVED} schedule={BOOKING_FEE} launchLine={null} />,
  },
  'fees-carry': {
    label: 'Booking fees · a paid fee carried over (24 Dec 2026)',
    draw: () => <BookingFeesBody orders={[FEE_PAID]} due={[]} settled={[FEE_PAID]} closed={[]} totalDue={0} waived={[COVERED, ...WAIVED]} schedule={BOOKING_FEE} launchLine={null} carryWaiting={150000} />,
  },
  'fees-empty': {
    label: 'Booking fees · nothing to pay yet',
    draw: () => <BookingFeesBody orders={[]} due={[]} settled={[]} closed={[]} totalDue={0} waived={[]} schedule={BOOKING_FEE} launchLine={null} freeRule={FEE_FREE_RULE_IN_APP} />,
  },
  'fees-unread': {
    label: 'Booking fees · the read failed (kept words)',
    draw: () => <BookingFeesBody orders={null} due={[]} settled={[]} closed={[]} totalDue={0} waived={[]} schedule={BOOKING_FEE} launchLine={null} />,
  },
  'fees-waived-unread': {
    label: 'Booking fees · the waived fees could not be read (honest state · new)',
    draw: () => <BookingFeesBody orders={[FEE_DUE, FEE_PAID]} due={[FEE_DUE]} settled={[FEE_PAID]} closed={[]} totalDue={837.5} waived={null} schedule={BOOKING_FEE} launchLine={null} />,
  },
  fee: { label: 'Booking fee · one fee to pay', draw: () => feeView(FEE_DUE) },
  'fee-carry': {
    label: 'Booking fee · part paid by a carried-over fee (24 Dec 2026)',
    draw: () => feeView(FEE_DUE, { carryLine: carryOnTheBill({ feeCentavos: 333750, carriedCentavos: 250000 }) }),
  },
  'fee-maya': {
    label: 'Booking fee · Maya is the route (plan #8939 § 8 item 4 · new)',
    draw: () => feeView(FEE_DUE, { mayaOpen: true }),
  },
  'fee-lock': {
    label: 'An event waiting on its fee · One step left (plan #8939 § 8 item 5, drawing E · new)',
    draw: () => (
      <EventLockedByFee
        stage="booked_fee_due"
        access={{ unlocked: false, reason: 'fee_due', owed: { amountPhp: 837.5, dueAt: null, orderId: FEE_DUE.order_id, referenceCode: FEE_DUE.reference_code } }}
        withheld={['venue', 'timeline', 'seat_plan', 'dietary']}
        threadId="lab-thread"
        eventId="lab-event"
      />
    ),
  },
  'fee-top-up': {
    label: 'Booking fee · a top-up, before the event day',
    draw: () => feeView(FEE_DUE, { topUp: { stage: 'held', dueOn: '2026-12-12' } }),
  },
  'fee-paid': { label: 'Booking fee · paid', draw: () => feeView(FEE_PAID) },
  'fee-failed': {
    label: 'Booking fee · the fee could not be read (honest state · new)',
    draw: () => <BookingFeeReadFailed orderId={FEE_DUE.order_id} />,
  },
  upload: { label: 'Contracts › upload a contract', draw: () => <UploadContractBody eventOptions={EVENTS} defaultEventId="" /> },
  'upload-none': { label: 'Upload · no couple to pick yet', draw: () => <UploadContractBody eventOptions={[]} defaultEventId="" /> },
  'upload-failed': {
    label: 'Upload · your conversations could not be read (honest state · new)',
    draw: () => <UploadContractBody eventOptions={null} defaultEventId="" />,
  },
  'contract-draft': { label: 'Contract · draft', draw: () => <ContractBody fileHref="#lab-file" contract={CONTRACT} event={EVENT} eventFailed={false} /> },
  'contract-visible': {
    label: 'Contract · visible to the couple',
    draw: () => <ContractBody fileHref="#lab-file" contract={{ ...CONTRACT, status: 'sent_for_signature' }} event={EVENT} eventFailed={false} />,
  },
  'contract-cancelled': {
    label: 'Contract · cancelled',
    draw: () => (
      <ContractBody
        fileHref="#lab-file" contract={{ ...CONTRACT, status: 'cancelled', cancelled_at: '2026-11-20T07:40:00Z', cancelled_reason: 'Couple changed terms' }}
        event={EVENT}
        eventFailed={false}
      />
    ),
  },
  cocktail: { label: 'Cocktail area · arranging the room', draw: () => <CocktailBody eventId={EV} eventName={NAME} plan={COCKTAIL} /> },
  'cocktail-foyer': { label: 'Cocktail area · a foyer below the hall (the venue’s room)', draw: () => <CocktailBody eventId={EV} eventName={NAME} plan={COCKTAIL_FOYER} /> },
  'cocktail-booth': {
    label: 'Cocktail area · your booth only',
    draw: () => <CocktailBody eventId={EV} eventName={NAME} plan={{ ...COCKTAIL, can_arrange: false } as CocktailEditorData} />,
  },
  'cocktail-failed': { label: 'Cocktail area · could not be read (honest state · new)', draw: () => <CocktailReadFailed eventId={EV} eventName={NAME} /> },
  story: {
    label: 'From your camera · two on, nothing staged',
    draw: () => (
      <EditorialMediaBody
        eventId={EV}
        eventName={NAME}
        vendorProfileId="lab"
        view={{
          kind: 'open',
          existingUnread: false,
          existing: [
            { mediaId: 'm1', type: 'photo', stillUrl: P1, boomerangUrl: null, caption: 'Dessert table, before the doors', moderationState: 'clean', hiddenByCouple: false, mayRemove: true, chosen: 'in' },
            { mediaId: 'm2', type: 'photo', stillUrl: P2, boomerangUrl: null, caption: null, moderationState: 'unscreened', hiddenByCouple: false, mayRemove: true, chosen: 'waiting' },
          ],
        }}
      />
    ),
  },
  'story-almost': { label: 'From your camera · almost there', draw: () => <EditorialMediaBody eventId={EV} eventName={NAME} vendorProfileId="lab" view={{ kind: 'almost', disputed: false }} /> },
  'story-not': { label: 'From your camera · not the recommended pick', draw: () => <EditorialMediaBody eventId={EV} eventName={NAME} vendorProfileId="lab" view={{ kind: 'not-recommended' }} /> },
  'production-sheet': {
    label: 'Production sheet',
    draw: () => (
      <ProductionSheetBody eventId={EV} eventName={NAME} metrics={METRICS} locked={null} rules={RULES} rulesMeasured crewMeals={CREW} crewTotal={18} ruleFlag={undefined} />
    ),
  },
  'production-sheet-rules-unread': {
    label: 'Production sheet · rules could not be read',
    draw: () => (
      <ProductionSheetBody eventId={EV} eventName={NAME} metrics={METRICS} locked={null} rules={[]} rulesMeasured={false} crewMeals={null} crewTotal={0} ruleFlag={undefined} />
    ),
  },
  'production-sheet-failed': {
    label: 'Production sheet · live counts could not be read (honest state · new)',
    draw: () => <ProductionSheetReadFailed eventId={EV} eventName={NAME} />,
  },
  'challenge-photos': {
    label: 'Challenge photos · two challenges',
    draw: () => (
      <ChallengePhotosBody
        eventId={EV}
        eventName={NAME}
        sections={[
          { prompt: 'Snap the dessert table', tiles: Array.from({ length: 6 }, (_, i) => ({ captureId: `c${i}`, isClip: i === 1 || i === 5, tileUrl: i % 2 ? P2 : P1, openUrl: '#' })) },
          { prompt: 'Toast with the couple', tiles: Array.from({ length: 3 }, (_, i) => ({ captureId: `d${i}`, isClip: false, tileUrl: i % 2 ? P1 : P2, openUrl: '#' })) },
        ]}
      />
    ),
  },
  'challenge-photos-unread': { label: 'Challenge photos · could not be read', draw: () => <ChallengePhotosBody eventId={EV} eventName={NAME} sections={null} /> },
  'seat-plan': { label: 'Seats · view only (frame d)', draw: () => <SeatPlanBody eventId={EV} eventName={NAME} plan={SEAT} /> },
  'seat-plan-failed': { label: 'Seats · the floor plan could not be read (honest state · new)', draw: () => <SeatPlanReadFailed eventId={EV} eventName={NAME} /> },
  'contract-failed': {
    label: 'Contract · the contract could not be read (honest state · new)',
    draw: () => <ContractReadFailed contractId={CONTRACT.contract_id} />,
  },
};

export default async function SupplierSetTwoLabPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { s } = await searchParams;
  const state = s ? STATES[s] : undefined;
  if (!state) {
    return (
      <main className="min-h-dvh px-4 py-8" data-supplier-set-two-lab="list">
        <h1 className="text-xl font-semibold text-ink">Supplier pages, set two</h1>
        <ul className="mt-4 divide-y divide-ink/10 border-y border-ink/10">
          {Object.entries(STATES).map(([key, st]) => (
            <li key={key}>
              <Link href={`/dev/supplier-set-two-lab?s=${key}`} className="flex min-h-11 items-center py-3 text-[15px] text-ink">
                {st.label}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  return (
    <div data-supplier-look="" data-supplier-set-two-lab={s}>
      <SupplierLabShell measure="own" page={s!.startsWith('fee') ? '/vendor-dashboard/booking-fees' : s!.startsWith('contract') || s!.startsWith('upload') ? '/vendor-dashboard/contracts' : '/vendor-dashboard/customers'}>
        {state.draw()}
      </SupplierLabShell>
    </div>
  );
}
