'use client';

import './analytics-growing.css';
import { graphsWaiting, graphsWaitingLine } from '@/lib/graphs-waiting';
import { useMemo, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { SnapCarousel, type CarouselCard } from '@/components/snap-carousel';
import { PillSelector } from '@/app/_components/pill-selector';
import { formatCount } from '@/lib/format-number';
import { GROWTH_WINDOWS, type GrowthWindow } from '@/lib/analytics-growing';
import type { NewGraphs } from '@/lib/vendor-analytics-graphs';
import type { GrowthRec, GrowthRecKey } from '@/lib/vendor-growth-recs';
import { graphSpecsFor, type GraphKey } from './analytics-growing';
import { GraphCard, type GraphSpec } from './graph-tile';
import { CountPic, type CountKey } from './new-graph-pics';
import { ThreeYears } from './three-years';
import { drawsLastYearLine, pctWord, vsLastYear, vsLastYearWords, type VsLastYear } from '@/lib/analytics-vs-last-year';
import { ordinal } from '@/lib/analytics-growing';
import { AnalyticsLock } from './analytics-lock';
import { HeldCount } from './growth-motion';
import { DEFAULT_INSTALLED_GRAPHS, FIXED_WINDOW, type CardKey } from './analytics-cards';
import type { GrowthView, Totals } from './growth-view';
import { BRONZE_LINES, LOCKED_HEAD, lockedLine, type GiftsRecFacts, type GiftsToBookings, type LockedBadge, type UnlockBadge } from '@/lib/graph-unlocks';
import { COULDNT_LOAD } from '@/lib/shop-badge-row';
import { giftsSpec } from './gifts-graph';
import { invitesSpec } from './invites-graph';
import { STORE_GRAPHS, graphWindowWords } from '@/lib/supplier-store';
import { ArrangeEdit } from '@/app/vendor-dashboard/shop/store/_components/store-client';
import { GraphArt } from '@/app/vendor-dashboard/shop/store/_components/graph-art';
import type { InviteMonth } from '@/lib/graph-unlocks';
import { NewThingTile } from '@/app/_components/collection-card';
import type { StoreGraphs } from '@/lib/vendor-store-graphs';
import { storeGraphSpecs } from './store-graphs';

/**
 * 📊🎠 SHOP › ANALYTICS — ONE LONG CAROUSEL, AND IT IS THE ONLY ANALYTICS (owner 11 Nov 2026: *"Analytics should be the
 * carousel."* → *"we want one long carousel"* → the window *"inside each card"* → *"Sliding switch"*; also *"they see
 * graph analysis fully animated"*; DECISION_LOG 2026-11-11 🎠 · 📊✅ · 🎚✅ · 📈; prototype
 * `prototypes/analytics_option_b_2026-11-11/analytics-option-b.html`, option 3).
 *
 *   · Every graph once, in the prototype's order: Opened · Asked · Booked (three cards of their own) · Where couples found
 *     you · Which card sells · How fast you answer · Reply speed vs bookings · Quotes waiting · Setnayan vs your own book ·
 *     The next 13 weeks · Dates you lost · Slow months ahead · What couples say · Compared with similar suppliers · Where
 *     your price sits.
 *   · Nothing sits above the carousel. Each card carries its OWN 30 days / 12 months sliding switch beside its number; a
 *     card with a fixed window shows the window as a label instead (`FIXED_WINDOW`).
 *   · Tap a card → it rises full screen (the one `RiseScreen`): the graph larger, the same switch in the head, then ONE
 *     recommendation from `buildGrowthRecs` (Problem → Solution → one door), or "Nothing to fix right now."
 *   · Each card animates when it is swiped into view (bars grow, lines draw); reduced motion keeps it still.
 *   · An unverified shop sees its three counts (each still switchable) and the graphs as ONE shared lock card
 *     (DECISION_LOG 2026-11-10 "FREE (UNVERIFIED): THE LAST SEVEN").
 * The badge row stays directly under this carousel (the Shop page's order).
 *
 * 🔒 shop/analytics-is-the-carousel.test.ts · performance/every-graph-is-a-tile.test.ts
 */

/** The switch's two buttons — the ONE window list (`GROWTH_WINDOWS`), its "Last …" dropped: "30 days" · "12 months". */
export const WINDOW_OPTIONS: readonly { key: GrowthWindow; label: string }[] = GROWTH_WINDOWS.map((w) => ({ key: w.key, label: w.label.replace(/^Last /, '') }));

/**
 * 📏 THE SWITCH FITS ITS CARD (supplier re-walk on live, 24 Nov 2026): on a computer the Shop's side column draws the
 * cards two across (~171 px), and "30 days · 12 months" ran past the card's edge, cut by the next card. Each button
 * carries its full words AND a short face; the card (a size container, `analytics-growing.css`) shows the short face
 * only when it is too narrow for the figure plus the full words. There the figure steps aside too: the line under the
 * graph already says the same number. A phone's 340-wide card is unchanged. The full words stay the button's name.
 * 🔒 app/vendor-dashboard/performance/the-window-switch-fits-its-card.test.ts
 */
const WINDOW_SHORT: Record<GrowthWindow, string> = { '30': 'Month', '12': 'Year' };
export const WINDOW_SWITCH_OPTIONS = WINDOW_OPTIONS.map((o) => ({
  key: o.key,
  ariaLabel: `Last ${o.label}`,
  label: (
    <>
      <span className="ag-wl">{o.label}</span>
      <span className="ag-ws">{WINDOW_SHORT[o.key]}</span>
    </>
  ),
}));

const WINDOW_WORD: Record<GrowthWindow, string> = { '30': 'in the last 30 days', '12': 'in the last 12 months' };

/** The rule each count card may show (the prototype's own). */
const COUNT_REC: Readonly<Record<'opened' | 'asked' | 'booked', GrowthRecKey>> = { opened: 'add_photos', asked: 'reply_faster', booked: 'requote_expired' };

type CountKind = 'opened' | 'asked' | 'booked';
const COUNT_COPY: Readonly<Record<CountKind, { title: string; word: string; src: string; door: { label: string; href: string } }>> = {
  opened: { title: 'Opened', word: 'opened', src: 'Counts · couples opening your page, by day (by month on 12 months)', door: { label: 'Share your shop link', href: '/vendor-dashboard/shop/promote' } },
  asked: { title: 'Asked', word: 'asked', src: 'Counts · inquiries, on the day they arrived', door: { label: 'Go to messages', href: '/vendor-dashboard/messages' } },
  booked: { title: 'Booked', word: 'booked', src: 'Counts · bookings confirmed', door: { label: 'Open your clients', href: '/vendor-dashboard/customers' } },
};

const countOf = (t: Totals | null, k: CountKind): number | null => (t === null ? null : k === 'opened' ? t.views : k === 'asked' ? t.inquiries : t.booked);

function countLine(k: CountKind, n: number, win: GrowthWindow, vs: VsLastYear): string {
  const w = WINDOW_WORD[win];
  const head =
    k === 'opened'
      ? `${formatCount(n)} ${n === 1 ? 'couple' : 'couples'} opened your page ${w}`
      : k === 'asked'
        ? `${formatCount(n)} ${n === 1 ? 'couple' : 'couples'} asked ${w}`
        : `${formatCount(n)} ${n === 1 ? 'booking' : 'bookings'} ${w}`;
  // 📈 vs last year (owner 21 Nov 2026): a percent joins the sentence; under 10, both counts follow it.
  const words = vsLastYearWords(vs, win);
  if (vs.show === 'pct') return `${head}, ${words}.`;
  return words ? `${head}. ${words}` : `${head}.`;
}

/** The axis words: first · middle · last bucket; on 12 months the last says how far the month runs ("Nov, to the 21st"). */
function axisOf(labels: readonly string[], win: GrowthWindow, todayIso: string): readonly [string, string, string] | null {
  if (labels.length === 0) return null;
  const last = labels[labels.length - 1]!;
  const day = Number(todayIso.slice(8, 10));
  return [labels[0]!, labels[Math.floor((labels.length - 1) / 2)]!, win === '12' && day ? `${last}, to the ${ordinal(day)}` : last];
}

function Figure({ n, word }: { n: number | null; word: string }) {
  return (
    <span className="ag-fig" data-analytics-figure={word}>
      {/* Counts up when the card is swiped into view, and old → new when its switch slides (reduced motion: at once). */}
      {n === null ? <b>—</b> : <HeldCount value={n} id={`ag:fig:${word}`} className="ag-fig-n" />}
      <small>{word}</small>
    </span>
  );
}

/** One count card's spec for a window — its number is the window's total; its picture the window's own series. */
function countSpec(k: CountKind, win: GrowthWindow, totals: Totals | null, view: GrowthView | null): GraphSpec {
  const copy = COUNT_COPY[k];
  const n = countOf(totals, k);
  const w = view ? view.windows[win] : null;
  const series = w ? (k === 'opened' ? w.lanes.views : k === 'asked' ? w.lanes.asked : w.lanes.booked) : null;
  const rec: GrowthRec | null = w ? (w.recs.find((r) => r.key === COUNT_REC[k]) ?? null) : null;
  const empty = n === 0;
  // 📈 VS LAST YEAR (owner 21 Nov 2026; lib/analytics-vs-last-year.ts): the card's own number against the same window
  // last year, from the same read as its lane. A shop under a year old, or an example card, compares nothing.
  const ly = view ? view.lastYear.kinds[k] : null;
  const vs: VsLastYear = view && !empty ? vsLastYear(n, ly ? ly.total[win] : null, view.lastYear.yearOld) : { show: 'none' };
  const line = n === null ? 'Couldn’t load.' : empty ? `Nobody ${copy.word} ${WINDOW_WORD[win]} yet.` : countLine(k, n, win, vs);
  const sample = Array.from({ length: win === '30' ? 30 : 12 }, (_, i) => (k === 'opened' ? 3 + ((i * 7) % 6) : (i * 5) % 7 === 0 ? 1 : 0));
  const countKey: CountKey | null = vs.show === 'pct' ? { word: pctWord(vs), dir: vs.dir } : vs.show === 'unread' ? { unread: true } : null;
  const pic =
    view === null ? null : (
      <CountPic
        kind={k}
        values={series && !empty ? series : sample}
        lastYear={drawsLastYearLine(vs) && ly ? ly.lane[win] : null}
        axis={axisOf(w!.lanes.labels, win, view.ahead.todayIso)}
        countKey={countKey}
      />
    );
  return {
    k,
    title: copy.title,
    src: copy.src,
    state: n === null ? 'unread' : empty && view !== null ? 'empty' : 'ok',
    pic,
    line,
    problem: line,
    rec,
    door: copy.door,
    // Tap a count card → "Three years" (owner 21 Nov 2026): one line per season and its total — only for a shop that
    // has lived two seasons, and never on an example.
    years: view && !empty && n !== null && view.lastYear.yearOld && ly && ly.years.length >= 2 ? <ThreeYears kind={k} years={ly.years} word={copy.word} /> : null,
  };
}

/**
 * 🏅 J5 — which badge graphs this shop sees (lib/graph-unlocks.ts, decided on the server). `hidden` graphs are never
 * drawn, not even greyed; each `locked` badge leaves ONE plain line under the carousel instead (badge-unlock_v6).
 */
export type CarouselUnlocks = { hidden: readonly string[]; locked: readonly LockedBadge[]; unsure?: readonly UnlockBadge[] };

type Props =
  | {
      view: GrowthView;
      graphs: Record<GrowthWindow, NewGraphs>;
      unlocks?: CarouselUnlocks;
      /** The gifts graph, per window — present only once Gifts given Bronze has opened it (null = a refused read). */
      gifts?: Record<GrowthWindow, GiftsToBookings | null> | null;
      /** What the gifts recommendation reads besides the graph (gift points, the drawing's worked examples). */
      giftsRecFacts?: GiftsRecFacts;
      /** The Invites graph (a fixed 12 months) — present only once Invites Bronze has opened it; null = a refused read. */
      invites?: InviteMonth[] | null;
      /** 🛍 The Store's twelve new graphs, per window (lib/vendor-store-graphs.server.ts) — each `null` part = refused. */
      store?: Record<GrowthWindow, StoreGraphs>;
      locked?: undefined;
    }
  | { locked: { progress: string; totals: Record<GrowthWindow, Totals | null> }; view?: undefined; graphs?: undefined; unlocks?: undefined; gifts?: undefined; giftsRecFacts?: undefined; invites?: undefined; store?: undefined };

/**
 * 🛍 THE SHOP'S PICKS (owner 23 Nov 2026 — Store drawing v12, F0 + "Edit · Analytics"): `order` = the graphs the shop
 * picked, in its order (`analyticsGraphs`, lib/supplier-store.ts — open ones only); `addHref` = the dashed "Add a graph"
 * tile at the end, into the Store's Graphs shelf; the head's "Edit" opens "Arrange Analytics" (reorder · remove). With the Store, a shut graph lives on its shelf ("Unlocks free when you earn the … badge"), so the lines under the
 * carousel step aside. Without them (Performance), the carousel is exactly as before.
 */
type Picks = { order?: readonly CardKey[]; addHref?: string };

export function AnalyticsCarousel(props: Props & Picks) {
  const [wins, setWins] = useState<Partial<Record<CardKey, GrowthWindow>>>({});
  const winOf = (k: CardKey): GrowthWindow => wins[k] ?? '30';
  const setWin = (k: CardKey, w: GrowthWindow) => setWins((cur) => ({ ...cur, [k]: w }));

  // The graphs of BOTH windows, built once each from the same reads (no refetch when a switch slides).
  const base = useMemo(
    () =>
      props.view
        ? {
            '30': graphSpecsFor({ view: props.view, graphs: props.graphs['30'], win: '30', reviewTotals: props.store?.['30'].reviewTotals ?? null }),
            '12': graphSpecsFor({ view: props.view, graphs: props.graphs['12'], win: '12', reviewTotals: props.store?.['12'].reviewTotals ?? null }),
          }
        : null,
    [props.view, props.graphs],
  );
  // 🎁 The gifts graph (J5) joins the same per-window lookup, so the same one card builder below draws it.
  const specs = useMemo(
    () =>
      base
        ? {
            '30': { ...base['30'], gifts: props.gifts ? giftsSpec(props.gifts['30'], props.giftsRecFacts) : null, invites: props.invites !== undefined ? invitesSpec(props.invites) : null, ...(props.store ? storeGraphSpecs(props.store['30'], '30') : {}) },
            '12': { ...base['12'], gifts: props.gifts ? giftsSpec(props.gifts['12'], props.giftsRecFacts) : null, invites: props.invites !== undefined ? invitesSpec(props.invites) : null, ...(props.store ? storeGraphSpecs(props.store['12'], '12') : {}) },
          }
        : null,
    [base, props.gifts, props.giftsRecFacts, props.invites, props.store],
  );
  const hidden = useMemo(() => new Set(props.unlocks?.hidden ?? []), [props.unlocks]);

  const control = (k: CardKey, title: string): ReactNode =>
    FIXED_WINDOW[k] ? (
      <span className="ag-when" data-analytics-fixed-window={k}>
        {FIXED_WINDOW[k]}
      </span>
    ) : (
      <PillSelector label={`Window for ${title}`} value={winOf(k)} options={WINDOW_SWITCH_OPTIONS} onPick={(v) => setWin(k, v)} grow={false} data={`analytics-window-${k}`} />
    );

  const totalsOf = (win: GrowthWindow): Totals | null => {
    if (props.locked) return props.locked.totals[win];
    const f = props.view.windows[win].booking.funnel;
    return f ? { views: f[0]!.count, inquiries: f[1]!.count, quotes: f[2]!.count, booked: f[3]!.count } : null;
  };

  const cards: CarouselCard[] = [];
  // Never arranged = the graphs installed by default — an explicit list, so a new graph never lands here uninstalled.
  for (const k of props.order ?? DEFAULT_INSTALLED_GRAPHS) {
    if (k === 'opened' || k === 'asked' || k === 'booked') {
      const win = winOf(k);
      const g = countSpec(k, win, totalsOf(win), props.view ?? null);
      cards.push({ key: k, label: g.title, node: <GraphCard g={g} control={control(k, g.title)} figure={<Figure n={countOf(totalsOf(win), k)} word={COUNT_COPY[k].word} />} /> });
      continue;
    }
    if (!specs) continue;
    // 🏅 A graph its badge has not opened is never drawn — not greyed, not a placeholder card (badge-unlock_v6).
    if (hidden.has(k)) continue;
    const g = specs[winOf(k)][k as GraphKey];
    if (!g) continue;
    cards.push({ key: k, label: g.title, node: <GraphCard g={g} control={control(k, g.title)} /> });
  }
  const graphCount = cards.length;
  const waitingLine = props.view ? graphsWaitingLine(graphsWaiting(props.view, (props.order ?? DEFAULT_INSTALLED_GRAPHS).filter((k) => !hidden.has(k)))) : null;
  if (props.addHref && !props.locked) {
    cards.push({
      key: 'add',
      label: 'Add a graph',
      node: (
        <NewThingTile layout="ghost" href={props.addHref} label="Add a graph" className="ag-card-in flex h-full flex-col items-center justify-center gap-2 text-[color:var(--m-slate-2)]" data-analytics-add="">
          <Plus aria-hidden className="h-7 w-7" strokeWidth={1.8} />
          <b className="text-sn-lg font-semibold text-ink">Add a graph</b>
        </NewThingTile>
      ),
    });
  }
  if (props.locked) {
    cards.push({
      key: 'locked',
      label: 'Analytics, locked',
      node: (
        <div className="ag-card-in ag-lockcard" data-analytics-locked-card="">
          <AnalyticsLock progress={props.locked.progress} />
        </div>
      ),
    });
  }

  return (
    <section aria-labelledby="shop-analytics-h" data-shop-analytics="" data-tour="shop-analytics" id="analytics" className="scroll-mt-24" data-growth="" data-analytics-carousel={props.locked ? 'locked' : 'full'}>
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-5 sm:px-6">
        <span className="flex items-center gap-2">
          {/* On Shop › Business the page (and the full screen's head) already says "Business": the heading stays for a
              screen reader and the count says what it counts — never the same word twice, one under the other. */}
          <h2 id="shop-analytics-h" className={props.addHref ? 'sr-only' : 'home-k2 !my-0'}>
            Business
          </h2>
          {props.addHref ? (
            <span className="rounded-full bg-[color:var(--surface-soft)] px-2 py-0.5 text-sn-sm font-semibold text-[color:var(--m-slate-2)]" data-analytics-count="">
              {formatCount(graphCount)} {graphCount === 1 ? 'graph' : 'graphs'}
            </span>
          ) : null}
        </span>
        {props.addHref ? (
          <ArrangeEdit
            row="graphs"
            /* On this shop's page but not drawn now — its plan or badge has not opened it, or it could not be read.
               Arranging the ones on screen keeps it. */
            keep={(props.order ?? DEFAULT_INSTALLED_GRAPHS).filter((k) => !cards.some((c) => c.key === k))}
            items={cards.slice(0, graphCount).map((c) => {
              const k = c.key as CardKey;
              return { key: k, title: STORE_GRAPHS[k].title, sub: graphWindowWords(k), art: <GraphArt size={44} /> };
            })}
          />
        ) : (
          <span className="text-xs text-ink/70">
            {formatCount(cards.length)} {cards.length === 1 ? 'card' : 'cards'}
          </span>
        )}
      </div>
      {/* No auto-advance and no dots (spec §9 #4) — the loop stays (owner 27 Oct). */}
      <SnapCarousel cards={cards} label="Analytics" advanceMs={0} dots={false} />
      {waitingLine ? (
        <p className="px-4 pt-3 text-sn-base text-ink/70 sm:px-6" data-graphs-waiting="">
          {waitingLine}
        </p>
      ) : null}
      {/* 🏅 Under the carousel, as drawn (badge-unlock_v6 `.more`): the head, then one plain line per badge whose graphs
          are still shut — and, for a badge we could not read, its line says "Couldn’t load" (never "locked", never 0). */}
      {(() => {
        const shut = (props.unlocks?.locked ?? []).flatMap((l) => {
          const line = lockedLine(l);
          return line ? [{ key: l.badge, lead: line.lead, rest: `${line.rest}.` }] : [];
        });
        const unread = (props.unlocks?.unsure ?? []).flatMap((b) => {
          const line = BRONZE_LINES[b];
          return line ? [{ key: b, lead: line.lead, rest: `— ${COULDNT_LOAD}.` }] : [];
        });
        const rows = [...shut, ...unread];
        if (rows.length === 0 || props.addHref) return null;
        return (
          <div className="space-y-1 px-4 pt-3 text-sm text-ink/70" data-graph-unlock-lines="">
            <p className="font-semibold text-ink">{LOCKED_HEAD}</p>
            {rows.map((r) => (
              <p key={r.key} data-graph-unlock-line={r.key}>
                <b>{r.lead}</b> {r.rest}
              </p>
            ))}
          </div>
        );
      })()}
    </section>
  );
}
