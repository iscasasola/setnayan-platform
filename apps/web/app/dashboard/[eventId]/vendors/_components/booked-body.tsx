/**
 * THE BOOKED BODY — the third mode of the Suppliers page (owner 2026-10-07;
 * corpus `SUPPLIERS_BUILD_PLAN_2026-10-07_fable.md` § PR4; the prototype's
 * Booked mode).
 *
 *   Waiting for their yes   ⓘ   N asked · nothing opens until they agree
 *   N booked · N without a price      (no "Booked" heading — the pinned row says it; K1 2026-11-12)
 *   (one collapsed row each — ONE open at a time, `BookedRowList`)
 *
 * 🧹 BOOKED IS JUST THE TEAM (owner 2026-11-02, *"and booked-team will just be booked."*): the Team · Budget ·
 * Schedule parts and their `Team ▾` row are gone — Budget and Schedule are Home's own pages — and the shell's one row
 * names "Booked" with its count. The small Budget block is not drawn under the rows — `children` is drawn only where
 * a caller still hands one in (a lab).
 *
 * A SERVER component: headings, counts and the sentences are plain HTML; only
 * a row is a client island (`booked-row.tsx`), because a row folds open and its
 * verbs call actions. Everything it says is decided in `lib/booked-rows.ts`.
 *
 * Three states of the list, never confused for each other:
 *   · `unreadable` — the team read was refused → "Couldn't load your suppliers".
 *   · nothing booked — a real, measured empty list → the prototype's own line.
 *   · rows.
 */
import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';
import {
  BOOKED_EMPTY,
  WAITING_HEADING,
  WAITING_INFO,
  type BookedView,
} from '@/lib/booked-rows';
import { BookedRowList, WaitingRowItem } from './booked-row';
import { BOOK_STATUS_PAY } from '@/lib/your-team-rows';
import { BookedTie } from './booked-tie';
import type { ServiceCounts } from '@/lib/supplier-count';
import { WhereAsk } from './booked-where';
import { GoToFind } from './go-to-find';
import { SuppliersFace } from './suppliers-face';
import type { StillNeededRow } from '@/lib/suppliers-face';

/** Hairline rows, no boxes; a row's details fold open in place. */
const BOOKED_CSS =
  '[data-booked-body] .bk-row{border-top:1px solid rgb(var(--color-ink)/.1);padding:12px 0;min-width:0}' +
  '[data-booked-body] .bk-rows>.bk-row:first-child{border-top:0}' +
  '[data-booked-body] .bk-row>button{min-height:44px}' +
  '[data-booked-body] .bk-exp{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s cubic-bezier(.2,.7,.2,1)}' +
  // min-height:0 is what lets the 0fr track close: `clip` makes no scroll container, so without it a grid item's
  // automatic minimum is its full content height and WebKit (every iPhone) keeps the row OPEN while `inert` makes it
  // untappable — owner 2026-10-30 "All buttons do not work" / "Booked does not collapse".
  '[data-booked-body] .bk-exp>div{overflow:clip;min-width:0;min-height:0}' +
  '[data-booked-body] .bk-row[data-open] .bk-exp{grid-template-rows:1fr}' +
  // The verbs WRAP and keep their words (owner 2026-10-12, look call 2: "buttons
  // keep their words on narrow cards; only Remove may shrink"). With a wrap the
  // row never overflows, so `useFitRow` leaves every word in place.
  '[data-booked-body] .bk-verbs{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}' +
  '[data-booked-body] .bk-slot{display:contents}' +
  // ONE ROW OF EQUAL TILES (owner 2026-10-30, "i was hoping this would be a single row"; the prototype's
  // `.bk-exp .verbs`): equal columns, icon over word, never wrapped — Pay · Chat · Workspace · Report/Cancel.
  '[data-booked-body] .bk-tiles{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:6px;max-width:520px;min-width:0}' +
  '[data-booked-body] .bk-tiles :is(button,a).ab{flex-direction:column;justify-content:center;gap:3px;width:100%;height:auto;min-height:56px;padding:7px 2px;border-radius:var(--m-r-md);font-size:12px;letter-spacing:-.005em;min-width:0;white-space:normal;text-align:center;line-height:1.15}' +
  '[data-booked-body] .bk-tiles :is(button,a).ab svg{width:18px;height:18px}' +
  '[data-booked-body] .bk-tiles .lbl{max-width:100%;overflow:hidden;text-overflow:ellipsis}' +
  // ONE button height: 44 px, the floor (owner 2026-10-12, look call 3 — "44 px
  // minimum, no 40 px rows"). A <button> picks up the app's 44 px touch floor and
  // an <a> does not, so a row of both stood at two heights (measured in the lab
  // at 375: Pay 44, Chat 40) — every one is set to the floor here.
  '[data-booked-body] :is(button,a).ab{height:44px;min-height:44px}' +
  // A main verb that does not shout: the tone as a wash and a word, not a fill.
  '[data-booked-body] :is(button,a).ab.ab-main.bk-soft{background:color-mix(in srgb,rgb(var(--ab-tone)) 12%,transparent);color:rgb(var(--ab-word))}' +
  '[data-booked-body] .bk-verbs .bk-said{position:absolute;left:0;right:0;top:100%;margin-top:4px}' +
  '[data-booked-body] .bk-verbs:has(.bk-said){margin-bottom:22px}' +
  '@media (prefers-reduced-motion:reduce){[data-booked-body] .bk-exp{transition:none}}';

const H2 = 'text-[17px] font-semibold leading-snug text-ink';
const SUB = 'mt-0.5 text-[14px] text-ink/70';

export type BookedBodyState =
  | { kind: 'unreadable'; retryHref: string }
  | { kind: 'view'; view: BookedView };

export function BookedBody({
  eventId,
  state,
  dateChangeUnread = false,
  firstOpen = null,
  counts = null,
  face = null,
  children,
}: {
  /**
   * 🧭 The Suppliers face (owner 1 Dec 2026): given → booked and still needed, one list by date (`SuppliersFace`).
   * Absent (a lab, the flag-off bench) → the shipped Booked list, unchanged.
   */
  face?: { stillNeeded: readonly StillNeededRow[] | null; categoriesTotal: number } | null;
  /** 🧮 Each per-head service's "Who they count" (`readEventServiceCounts`); null = no rows drawn. */
  counts?: ServiceCounts | null;
  eventId: string;
  state: BookedBodyState;
  /** A row open on arrival (a lab's `&open=`) — the rest stay closed. */
  firstOpen?: string | null;
  /** The date-change read was refused — said once, never drawn as "no request". */
  dateChangeUnread?: boolean;
  /** The Budget section, under the rows. */
  children?: ReactNode;
}) {
  if (state.kind === 'unreadable') {
    return (
      <div data-booked-body="unreadable" role="alert" className="py-2">
        <p className="text-sm font-semibold text-ink">Couldn’t load your suppliers</p>
        <p className="mt-1 text-[12.5px] text-ink/70">This is a loading problem — not an empty list.</p>
        <ActionButton
          href={state.retryHref}
          tone="neutral"
          icon={<RotateCcw aria-hidden strokeWidth={1.9} />}
          label="Try again"
          className="mt-3"
        />
      </div>
    );
  }

  const { waiting, booked, unpriced, needWhere = 0 } = state.view;
  return (
    <div data-booked-body="view">
      <style>{BOOKED_CSS}</style>
      <div className="space-y-7">

      {waiting.length > 0 ? (
        <section data-booked-section="waiting" aria-labelledby="bk-waiting-h">
          <InfoTip label={WAITING_HEADING} labelAs="h2" labelId="bk-waiting-h" labelClassName={H2} align="start">
            {WAITING_INFO}
          </InfoTip>
          <p className={SUB}>{formatCount(waiting.length)} asked · nothing opens until they agree</p>
          <ul className="bk-rows mt-2">
            {waiting.map((r) => (
              <WaitingRowItem key={r.vendorId} eventId={eventId} row={r} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* 🧭 THE FACE (owner 1 Dec 2026, drawing `event_dashboard_simpler_2026-12-01` S1): booked and still needed, one
          list by date. The count line stays first; the rows are the shipped rows, ordered and filtered by the face. */}
      {face ? (
        <section data-booked-section="booked" aria-label="Your suppliers">
          {booked.length > 0 ? (
            <p className={SUB}>
              {formatCount(booked.length)} booked
              {booked.some((r) => r.pill.text === BOOK_STATUS_PAY) ? (
                <>
                  {' · '}
                  <span className="font-medium text-[rgb(var(--color-warn))]" data-booked-owed="">
                    {formatCount(booked.filter((r) => r.pill.text === BOOK_STATUS_PAY).length)} waiting for your first payment
                  </span>
                </>
              ) : null}
              {needWhere > 0 ? (
                <>
                  {' · '}
                  <span className="font-medium text-[rgb(var(--color-warn))]" data-booked-need-where="">
                    {formatCount(needWhere)} {needWhere === 1 ? 'needs' : 'need'} a chapter
                  </span>
                </>
              ) : null}
            </p>
          ) : null}
          {dateChangeUnread ? (
            <p className="mt-1 text-sn-md text-ink/70" role="status" data-booked-date-unread="">
              We couldn’t check whether a date change is waiting.
            </p>
          ) : null}
          <BookedTie eventId={eventId} bookings={booked.map((r) => ({ id: r.vendorId, name: r.name, sub: r.service }))} />
          <div className="mt-5">
            <SuppliersFace
              eventId={eventId}
              booked={booked}
              stillNeeded={face.stillNeeded}
              categoriesTotal={face.categoriesTotal}
              firstOpen={firstOpen}
              counts={counts}
            />
          </div>
          {/* 📖 "Which chapters will they serve?" — unchanged (brief: the sheet stays as it is; it remembers "Not now"). */}
          <WhereAsk eventId={eventId} rows={booked} />
        </section>
      ) : (
      /* K1 (owner 2026-11-12, "Yes, build it"): no "Booked" heading — the pinned row already says Booked and its
          count, so the sub-line is the first line under it. Waiting for their yes keeps its heading: another state. */
      <section data-booked-section="booked" aria-label="Booked">
        {booked.length === 0 ? (
          <div data-booked-empty="">
            <p className={SUB}>{BOOKED_EMPTY}</p>
            {/* The empty state gives the first action (2026-10-12 look sweep). */}
            <GoToFind className="mt-3" />
          </div>
        ) : (
          <>
            <p className={SUB}>
              {/* 📌 BOOKED IS ONE SET (walkthrough 29 Nov, item 4): every booked row counts — Home and Build count the
                  same `isBookedStatus` set, and "3 booked · 9 waiting" read as 3 when Home said 12. A yes still owed its
                  first payment keeps its own pill (owner 2026-11-17, Q10) and is said beside the count, not left out. */}
              {formatCount(booked.length)} booked
              {booked.some((r) => r.pill.text === BOOK_STATUS_PAY) ? (
                <>
                  {' · '}
                  <span className="font-medium text-[rgb(var(--color-warn))]" data-booked-owed="">
                    {formatCount(booked.filter((r) => r.pill.text === BOOK_STATUS_PAY).length)} waiting for your first payment
                  </span>
                </>
              ) : null}
              {unpriced > 0 ? (
                <>
                  {' · '}
                  <span className="font-medium text-sn-accent">{formatCount(unpriced)} without a price</span>
                </>
              ) : (
                ' · every price set'
              )}
              {needWhere > 0 ? (
                <>
                  {' · '}
                  <span className="font-medium text-[rgb(var(--color-warn))]" data-booked-need-where="">
                    {formatCount(needWhere)} {needWhere === 1 ? 'needs' : 'need'} a chapter
                  </span>
                </>
              ) : null}
            </p>
            {dateChangeUnread ? (
              <p className="mt-1 text-[12.5px] text-ink/70" role="status" data-booked-date-unread="">
                We couldn’t check whether a date change is waiting.
              </p>
            ) : null}
            {/* 🕯 The Tie (motion standard § 9 ①) — once per booking, for the first one this device has not seen booked. */}
            <BookedTie eventId={eventId} bookings={booked.map((r) => ({ id: r.vendorId, name: r.name, sub: r.service }))} />
            <BookedRowList eventId={eventId} rows={booked} firstOpen={firstOpen} counts={counts} />
            {/* 📖 "Which chapters will they serve?" — for the first booked supplier on no chapter yet (2026-11-04). */}
            <WhereAsk eventId={eventId} rows={booked} />
          </>
        )}
      </section>
      )}

      {children}
      </div>
    </div>
  );
}
