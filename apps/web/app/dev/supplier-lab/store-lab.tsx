/**
 * 🧪 THE STORE + THE BADGES PAGE, from fixtures (drawing `supplier_store_graphs_badges_2026-11-23` v12).
 * `/dev/supplier-lab?s=store` · `store-tools` · `store-cake` · `store-graphs` · `store-graph` · `store-badges` ·
 * `badges-page` · 🧩 `store-plans` · `store-av` · `store-plan` (installed, the plan editor) · `store-plan-new` ·
 * `store-av-item` (dispatched through `shop-tab-lab.tsx`). No database: the SAME screens the Store pages mount
 * (`store-screens.tsx`, `badges-list.tsx`), handed the shop-tab lab's sample shop.
 *   default     the shop bought the Cake Maker (Owned); the other paid tools have no catalog price in the lab — "Price
 *               not set yet" (never ₱0).
 *   `&none=1`   a new shop: nothing bought, the default tools.
 *   `&unread=1` every read refused — the honest words.
 * The lab holds no price: a price is the catalog row's, and the lab has no catalog — EXCEPT the three maker states below,
 * which carry SAMPLE prices (labelled as such, never read by a real page) so the month/year layout can be seen:
 *   `store-cake-buy`    a Pro shop with no paid term: the month price, the year price, Pay for a month · Pay for a year.
 *   `store-cake-plus`   a Plus shop: the prices, "Works only while your shop is on Pro or Ultra", See plans.
 *   `store-cake-owned`  a Pro shop in a paid term: "Runs to <date>", Add a month · Add a year.
 * (owner 2026-12-01, specs DECISION_LOG e3d4af51.)
 * 🆓 The free week (owner 2026-12-01, 723109bc; drawing maker_free_trial_card_on_file_2026-12-01):
 *   `store-cake-trial`        never tried: "7 days free", Start 7 days free (frame 1).
 *   `store-cake-trial-run`    running, 5 days left (frame 2).
 *   `store-cake-trial-ended`  ended 2 days ago, paused, Keep it → the sheet (frames 4, 6).
 * 💳 Kept by card (owner 2026-12-01, 723109bc · f22db349; same drawing). SAMPLE card and dates — never a real one:
 *   `store-cake-card`          paused, the Vault switch ON: Keep it → the sheet offers Card (frame 5).
 *   `store-cake-renews`        paid by card, renews by itself, a receipt (frame 7).
 *   `store-cake-renewal-off`   renewal turned off: Open to …, Remove, Turn renewal back on (frame 8).
 *   `store-cake-price-notice`  renews, and a price rise is 30 days off (frame 11).
 * 🔁 A declined renewal (owner f22db349; frames 9, 10). SAMPLE dates:
 *   `store-cake-declined`  tried today, open through grace, Try again · Use another card · Pay another way (frame 9).
 *   `store-cake-paused`    tried three days running, grace over: paused, the same three ways (frame 10).
 * Dev only (the lab page 404s in production).
 */
import type { ReactNode } from 'react';
import { ToolPage } from '@/app/vendor-dashboard/_components/tool-page';
import { toolkitShopTools } from '@/app/vendor-dashboard/shop/shop-tool-shelves';
import { BadgesShelf, StoreFront, StoreItemScreen, StoreShelfScreen } from '@/app/vendor-dashboard/shop/store/_components/store-screens';
import type { StoreData } from '@/app/vendor-dashboard/shop/store/_components/store-data';
import { AwardsList } from '@/app/vendor-dashboard/shop/_components/badges-list';
import type { AwardsModel } from '@/lib/shop-awards';
import { ToolPin } from '@/app/vendor-dashboard/_components/tool-page';
import type { CardKey } from '@/app/vendor-dashboard/performance/_components/analytics-cards';
import type { ShelfTile } from '@/lib/shop-badge-shelf';
import type { MakerSubscription } from '@/lib/maker-subscription';

export const STORE_LAB_STATES = ['store', 'store-tools', 'store-cake', 'store-cake-buy', 'store-cake-plus', 'store-cake-owned', 'store-cake-trial', 'store-cake-trial-run', 'store-cake-trial-ended', 'store-cake-card', 'store-cake-renews', 'store-cake-renewal-off', 'store-cake-price-notice', 'store-cake-declined', 'store-cake-paused', 'store-cake-card-left', 'store-cake-card-left-grace', 'store-graphs', 'store-graph', 'store-badges', 'badges-page', 'badges-page-stage', 'badges-page-tier', 'badges-page-seal', 'store-plans', 'store-av', 'store-plan', 'store-plan-new', 'store-av-item'] as const;

/** 🧩 The lab's installed template: "Reserve with 20%", saved as the shop's plan, on two cards. */
const LAB_PLAN_ID = '0f000000-0000-4000-8000-000000000020';
export type StoreLabState = (typeof STORE_LAB_STATES)[number];


/** 🧪 SAMPLE maker prices for the three maker lab states only — never a real price; a real page reads the catalog. */
const LAB_SAMPLE_MAKER = { month: 499, year: 4990 } as const;

/** 00:00 Manila, `days` from today's Manila date — a lab trial's end (the SQL stamps the real one). */
function labManilaMidnight(days: number): string {
  const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
  return new Date(Date.parse(`${today}T00:00:00+08:00`) + days * 86_400_000).toISOString();
}

const TRIAL_LAB_STATES: readonly StoreLabState[] = ['store-cake-trial', 'store-cake-trial-run', 'store-cake-trial-ended', 'store-cake-card'];
const CARD_LAB_STATES: readonly StoreLabState[] = ['store-cake-renews', 'store-cake-renewal-off', 'store-cake-price-notice', 'store-cake-card-left'];
const DECLINED_LAB_STATES: readonly StoreLabState[] = ['store-cake-declined', 'store-cake-paused', 'store-cake-card-left-grace'];

/** 🧪 SAMPLE card path for the lab: the sandbox host and a placeholder key — a press here reaches nothing real. */
const LAB_RAIL = { open: true as const, endpoint: 'https://pg-sandbox.paymaya.com/checkout/v1/checkouts', publicKey: 'pk-lab-sample' };

/** 🧪 The card of a sample teammate who left. */
const LAB_LEFT = { standing: 'gone' as const, name: 'Sample Teammate' };

/** A lab "kept by card" row: sample card, the agreed price, renewal on or off, a price rise to come or none. */
function labSub(state: StoreLabState): MakerSubscription {
  if (DECLINED_LAB_STATES.includes(state)) {
    const paused = state === 'store-cake-paused';
    const from = labManilaMidnight(paused ? -3 : 0);
    if (state === 'store-cake-card-left-grace') return { period: 'month', autoRenew: true, agreedPrice: LAB_SAMPLE_MAKER.month, card: 'Visa ·· 4242', cardState: 'verified', holder: LAB_LEFT, graceUntil: labManilaMidnight(3), renewalOffAt: null, notice: null };
    const tries = (paused ? [0, 1, 2] : [0]).map((d, i) => ({ attemptNo: i + 1, startedBy: 'job' as const, status: 'declined', attemptedAt: new Date(Date.parse(from) + d * 86_400_000 + 5 * 60_000).toISOString() }));
    return { period: 'month', autoRenew: true, agreedPrice: LAB_SAMPLE_MAKER.month, card: 'Visa ·· 4242', cardState: 'verified', graceUntil: paused ? labManilaMidnight(0) : labManilaMidnight(3), renewalOffAt: null, notice: null, tries, renewingFrom: from };
  }
  return {
    period: 'month',
    autoRenew: state !== 'store-cake-renewal-off',
    agreedPrice: LAB_SAMPLE_MAKER.month,
    card: 'Visa ·· 4242',
    cardState: 'verified',
    holder: state === 'store-cake-card-left' ? LAB_LEFT : { standing: 'ok', name: 'Sample Owner' },
    graceUntil: null,
    renewalOffAt: state === 'store-cake-renewal-off' ? labManilaMidnight(-1) : null,
    notice: state === 'store-cake-price-notice' ? { sku: 'vendor_tool_cake_tool', oldPrice: LAB_SAMPLE_MAKER.month, newPrice: LAB_SAMPLE_MAKER.month + 100, effectiveAt: labManilaMidnight(40) } : null,
  };
}

function labStore(fail: boolean, none: boolean, tiles: ShelfTile[] | null, state: StoreLabState = 'store'): StoreData {
  const trialState = TRIAL_LAB_STATES.includes(state) ? state : null;
  const declinedState = DECLINED_LAB_STATES.includes(state) ? state : null;
  const cardState = CARD_LAB_STATES.includes(state) ? state : null;
  const makerState = state === 'store-cake-buy' || state === 'store-cake-plus' || state === 'store-cake-owned' || trialState || cardState || declinedState ? state : null;
  const trialEnds = trialState === 'store-cake-trial-run' ? labManilaMidnight(5) : labManilaMidnight(-2);
  const on: CardKey[] = fail ? ['opened', 'asked', 'booked'] : none ? ['opened', 'asked'] : ['opened', 'asked', 'booked', 'reply', 'slow'];
  return {
    layout: fail
      ? null
      : {
          graphs: on,
          badges: null,
          tools: none ? null : ['scanner', 'headcount', 'run_of_show'],
          toolsOff: [],
          qrs: null,
          templates: none ? { pay: {}, av: [] } : { pay: { reserve_20: LAB_PLAN_ID }, av: ['order_14'] },
        },
    tools: {
      // "none" doubles as the shop that is not Verified yet: its free widgets say "Free once you’re Verified".
      freeOpen: fail ? null : none ? false : true,
      owned: fail ? null : none || makerState === 'store-cake-buy' || makerState === 'store-cake-plus' || state === 'store-cake-trial' || state === 'store-cake-trial-ended' || state === 'store-cake-card' || declinedState ? new Set() : new Set(['cake_tool']),
      pending: fail ? null : new Set(),
      subscribed: true,
      prices: fail ? null : makerState ? { cake_tool: LAB_SAMPLE_MAKER.month } : {},
      // 🛠 The makers' plan half (Pro or Ultra) and term (owner 2026-12-01): Plus in `store-cake-plus` only.
      makerPlan: fail ? null : makerState !== 'store-cake-plus',
      yearPrices: fail ? null : makerState ? { cake_tool: LAB_SAMPLE_MAKER.year } : {},
      heldUntil: fail || none ? {} : trialState === 'store-cake-trial-run' ? { cake_tool: trialEnds.slice(0, 10) } : cardState ? { cake_tool: labManilaMidnight(30).slice(0, 10) } : { cake_tool: '2027-01-01' },
      trials: fail ? null : trialState === 'store-cake-trial' || !trialState ? {} : { cake_tool: { ends: trialEnds, running: trialState === 'store-cake-trial-run' } },
      makerSubs: fail ? null : cardState || declinedState ? { cake_tool: labSub(state) } : {},
      cardRail: state === 'store-cake-card' || cardState || declinedState ? LAB_RAIL : { open: false },
      receipts: cardState ? { cake_tool: [{ reference: 'LABRCPT1', amount: LAB_SAMPLE_MAKER.month, on: labManilaMidnight(-1) }] } : {},
      picked: fail ? null : none ? null : ['scanner', 'headcount', 'run_of_show'],
      toolsOff: [],
      categoryLabels: ['Live Band', 'Photo Booth'],
      services: ['live_band'],
      cards: fail ? null : makerState ? ['live_band', 'photo_booth', 'wedding_cake'] : ['live_band', 'photo_booth'],
    },
    badges: tiles,
    // 🧰 The Shop tools (moved from Settings › More tools, 19 Dec 2026) — a music act with the Moodboard library.
    shopTools: toolkitShopTools({ hasMoodboardLibraryAccess: true, hasMusicRepertoireAccess: true, storeShell: false }),
    unlocks: { hidden: new Set(['gifts', 'invites']), locked: [], unsure: [] },
    on,
    plans: fail
      ? { status: 'unread' }
      : {
          status: 'ok',
          plans: none
            ? []
            : [
                {
                  id: LAB_PLAN_ID,
                  name: 'Reserve with 20%',
                  cardCount: 2,
                  items: [
                    { seq: 0, label: 'Reservation', amount_kind: 'percent', percent: 20, amount_php: null, due_anchor: 'on_lock', due_offset_days: 0, cancellation_terms: null, downpayment_non_refundable: false, refund_window_days: null, no_show_forfeit: false },
                    { seq: 1, label: 'Final balance', amount_kind: 'percent', percent: 80, amount_php: null, due_anchor: 'before_event', due_offset_days: 7, cancellation_terms: null, downpayment_non_refundable: false, refund_window_days: null, no_show_forfeit: false },
                  ],
                },
              ],
        },
  };
}

export function StoreLab({ state, fail, none, tiles, awards, bar }: { state: StoreLabState; fail: boolean; none: boolean; tiles: ShelfTile[] | null; awards: AwardsModel | null; bar: ReactNode }) {
  const d = labStore(fail, none, tiles, state);
  const body =
    state === 'store' ? (
      <StoreFront d={d} />
    ) : state === 'store-tools' ? (
      <StoreShelfScreen shelf="tools" d={d} />
    ) : state === 'store-graphs' ? (
      <StoreShelfScreen shelf="graphs" d={d} />
    ) : state === 'store-badges' ? (
      <StoreShelfScreen shelf="badges" d={d} />
    ) : state === 'store-cake' || state === 'store-cake-buy' || state === 'store-cake-plus' || state === 'store-cake-owned' || TRIAL_LAB_STATES.includes(state) || CARD_LAB_STATES.includes(state) || DECLINED_LAB_STATES.includes(state) ? (
      <StoreItemScreen shelf="tools" itemKey="cake_tool" d={d} />
    ) : state === 'store-graph' ? (
      <StoreItemScreen shelf="graphs" itemKey="replyvs" d={d} />
    ) : state === 'store-plans' ? (
      <StoreShelfScreen shelf="payment_plans" d={d} />
    ) : state === 'store-av' ? (
      <StoreShelfScreen shelf="availability" d={d} />
    ) : state === 'store-plan' ? (
      <StoreItemScreen shelf="payment_plans" itemKey="reserve_20" d={d} />
    ) : state === 'store-plan-new' ? (
      <StoreItemScreen shelf="payment_plans" itemKey="deposit_monthly" d={d} />
    ) : state === 'store-av-item' ? (
      <StoreItemScreen shelf="availability" itemKey="order_14" d={d} />
    ) : (
      <>
        <ToolPin route="/vendor-dashboard/shop/badges" title="Badges" sub="Your badges and seals, and what is next." />
        {/* 🏆 `badges-page-stage` opens an earned badge on the dark stage, `-tier` a tier not reached, `-seal` a seal. */}
        <AwardsList
          model={awards}
          shopName="SetnaProd"
          open={state === 'badges-page-stage' ? { id: 'completed_bookings', tier: null } : state === 'badges-page-tier' ? { id: 'completed_bookings', tier: 5 } : state === 'badges-page-seal' ? { id: 'top10', tier: null } : null}
          picker={<BadgesShelf d={d} />}
        />
      </>
    );
  return (
    <div className="min-h-screen bg-cream pb-40 text-ink" data-store-lab={state}>
      {/* The front takes the body's width, as the page does (final check B12); the other screens keep the column. */}
      {state === 'store' ? <div className="mx-auto w-full px-4 pb-16 sm:px-6" data-tool-page="store">{body}</div> : <ToolPage name={state}>{body}</ToolPage>}
      {bar}
    </div>
  );
}
