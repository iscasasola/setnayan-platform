'use client';

/**
 * <BudgetScreen> — the simplest Budget (owner-approved 3 Dec 2026, `prototypes/budget_simplest_2026-12-03/`; DECISION_LOG
 * "THE SIMPLEST BUDGET"). One page, four jobs, one home each:
 *
 *   Set the target ............ press the Target in the totals (`BudgetSummary`)
 *   See where the money goes .. By category — from 1600 px it sits beside the list, no switch to press
 *   Record money .............. the ONE ＋ Record, one sheet: "For ▾" lists the booked suppliers, then "Something else"
 *   See what is due next ...... Due next — rests in the right pane on a computer, leads the list on a phone
 *   Share and files ........... all behind ⋯
 *
 * ── One source ────────────────────────────────────────────────────────────────
 * Every row is a reading of `EventMoney.lines` (`buildBudgetList`, `pickDueNext`), By category is `buildBudgetLedger`'s
 * rows (`categoryBars`), and the totals are the resolver's own sums. Nothing here adds money up from a second read.
 *
 * ── A group nobody could read is not an empty group ───────────────────────────
 * `null` means the read was refused: it says "Couldn't read …" with Try again. Never ₱0, never "nothing yet".
 *
 * ── One pane, one sheet ───────────────────────────────────────────────────────
 * A row opens in the right pane on a computer and in the one `Sheet` on a phone — the SAME content (`BudgetSheets`).
 * The pane is never empty: with nothing open it rests on Due next. A supplier on Setnayan is paid through Suppliers'
 * Pay sheet (20 Sep, #5717: one door for a payment to a supplier on Setnayan), opened from the pane's Record a payment.
 *
 * ── Coordinators stay view-only (21 Nov) ──────────────────────────────────────
 * No ＋ Record, no Target pencil, no Pay. Due next carries "Remind the hosts" when the seat opens Payments.
 */

import { PAYMENTS_NOT_TRACKED, WORKED_YOUR_EVENT } from '@/lib/registered-after';
import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ChevronRight, MoreHorizontal, Plus, Search, X } from 'lucide-react';
import { ActionButton, useFitRow } from '@/components/action-button';
import { PageLayer } from '@/components/page-layer';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { PillSelector } from '@/app/_components/pill-selector';
import { Sheet } from '@/app/_components/sheet';
import type { PaymentDoor } from '@/lib/accepted-quote-terms';
import { SUPPLIERS_NOT_SHARED } from '@/lib/budget-tile-committed';
import {
  LIST_FILTERS,
  dueDayWords,
  filterBudgetList,
  filterLine,
  groupTotals,
  isListFilter,
  nothingDueWords,
  shortDate,
  whyEmpty,
  type BudgetList,
  type CategoryBar,
  type DueNextRow,
  type ExpenseRow,
  type ListFilter,
  type OrderRow,
  type PaymentStanding,
  type SupplierRow,
} from '@/lib/budget-page-view';
import type { CostCategoryOption } from '@/lib/event-costs';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import { useIsDesktop } from '@/lib/use-responsive';
import { BudgetSummary, Peso } from './budget-summary';
import { RemindTheHosts } from './payments-due';
import styles from './budget-page.module.css';
import { useRidingRow } from '@/app/_components/typing-band';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { UndoToastHost } from '../../guests/_components/undo-toast';
import { deleteEventCost } from '../cost-actions';
import { ADD_OWN_PARAM, ADD_OWN_VALUE, addYourselfWords } from '@/lib/find-grid';
import { SUPPLIERS_MODE_TAB } from '@/lib/suppliers-shell';

/** One payment already logged to a supplier — a row under "Paid so far" in their pane. */
export type SupplierPayment = {
  paymentId: string;
  /** ISO date, `YYYY-MM-DD`. */
  paidAt: string;
  amountPhp: number;
  /** How it was paid, as recorded. */
  method: string | null;
  /** Confirmed · waiting · refused · own (`paymentStanding`). A refused one does not count as Paid. */
  standing: PaymentStanding;
  /** The first payment, still waiting for the supplier: removing it stops asking them, so that is asked first. */
  asksTheSupplier: boolean;
  /** The receipt document (`routes.receipts.payment`) — a supplier on Setnayan only; null elsewhere. */
  receiptHref: string | null;
};

/** What a supplier's pane needs that the money lines do not carry. */
export type SupplierExtras = {
  payments: SupplierPayment[];
  /**
   * Which door a payment to this supplier goes through (`paymentDoor`). `'log'` records it here; `'amount_to_pay'` is a
   * supplier on Setnayan, paid through Suppliers' Pay sheet (one door); `'unknown'` could not be checked, and never
   * becomes a blind log.
   */
  door: PaymentDoor;
  /** Kept for the Pay sheet's own deep link; Budget opens the sheet in place. */
  amountToPayHref: string;
  /** A supplier on Setnayan opens their conversation; anyone else, Messages. */
  chat: { kind: 'thread' } | { kind: 'link'; href: string };
  /** Priced by the head: the guests the booking's price is for. Null = it isn't, or the booking holds no count. */
  pricedForGuests: number | null;
};

/** What the pane (a computer) or the sheet (a phone) holds. `null` = the pane rests on Due next. */
export type BudgetOpen =
  | { kind: 'supplier'; vendorId: string }
  | { kind: 'expense'; costId: string }
  /** ＋ Record — `forKey` a booked supplier's `vendorId`, `'else'` for an expense, or null for "what is due first". */
  | { kind: 'record'; forKey: string | null }
  | null;

/** Due next as the page read it. `null` = the ledger could not be read (said, never "nothing is due"). */
export type DueNextView = {
  rows: DueNextRow[];
  /** `EventMoney.due.overduePhp`. */
  overduePhp: number;
  /** `EventMoney.due.dueSoonPhp` — inside `TRIGGER_THRESHOLDS.paymentDueWindowDays`. */
  dueSoonPhp: number;
  windowDays: number;
} | null;

const BudgetSheets = dynamic(() => import('./budget-sheets').then((m) => m.BudgetSheets), { ssr: false });
/**
 * Suppliers › Booked's Pay sheet — the supplier's own payment plan and the payment card (`vendors/_components/
 * pay-sheet.tsx`). The one door for a payment to a supplier on Setnayan. Loaded on the first press, never with the page.
 */
const PaySheet = dynamic(() => import('../../vendors/_components/pay-sheet').then((m) => m.PaySheet), { ssr: false });

/** The shipped Guests / Find search waits the same 250 ms after the last keystroke. */
const SEARCH_DEBOUNCE_MS = 250;
/** On a phone Due next shows its first three rows, then "Show all" (P1). */
const PHONE_DUE_ROWS = 3;

const VIEWS = [
  { key: 'list', label: 'List' },
  { key: 'category', label: 'By category' },
] as const;
type BudgetView = (typeof VIEWS)[number]['key'];

export function BudgetScreen({
  eventId,
  canEdit,
  remind = false,
  suppliersClosed = false,
  summary,
  due,
  bars,
  list,
  supplierExtras,
  categories,
  targetNote,
  more,
  initialPayVendorId = null,
}: {
  eventId: string;
  /** Writing money is the hosts' alone; a delegate who may read sees the same rows without the verbs. */
  canEdit: boolean;
  /** The booked coordinator whose seat opens Payments: Due next carries "Remind the hosts" (21 Nov). */
  remind?: boolean;
  /** 🔒 This seat's Suppliers are closed (`BudgetVisibility.suppliersClosed`): no zero and no "nobody" is claimed for them. */
  suppliersClosed?: boolean;
  summary: {
    targetPhp: number | null;
    agreedPhp: number | null;
    paidPhp: number | null;
    owedPhp: number | null;
    /** `EventMoney.overpaid` — said under Paid when above zero. */
    overpaidPhp?: number;
    notTrackedPhp?: number;
    /** A source was refused — the totals say they couldn't be read. */
    partial?: boolean;
    /** 🔌 The target read was refused (audit #44). */
    targetUnread?: boolean;
  };
  due: DueNextView;
  /** By category (`categoryBars`); `null` when the ledger could not be read. */
  bars: { booked: CategoryBar[]; others: CategoryBar[] } | null;
  list: BudgetList;
  supplierExtras: Record<string, SupplierExtras>;
  categories: CostCategoryOption[];
  /** More words in the Target's ⓘ — the tradition notes, for the event types that have one. */
  targetNote?: ReactNode;
  /** ⋯ — share and files (Share as PDF with Paper, the spreadsheet, the calendar file, the price-range switch). */
  more?: ReactNode;
  /** 🔗 `?pay=<line_item_id>` resolved to its supplier (`payTargetVendor`): that supplier opens on arrival. */
  initialPayVendorId?: string | null;
}) {
  const desktop = useIsDesktop('lg');
  const [open, setOpen] = useState<BudgetOpen>(initialPayVendorId ? { kind: 'supplier', vendorId: initialPayVendorId } : null);
  const [paying, setPaying] = useState<string | null>(null);
  const [view, setView] = useState<BudgetView>('list');
  const [filter, setFilter] = useState<ListFilter>('all');
  const [query, setQuery] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const moreTitleId = useId();
  const shown = useMemo(() => filterBudgetList(list, filter, query), [list, filter, query]);
  const totals = useMemo(() => groupTotals(list), [list]);
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  // one-render: keep (retry) — the person's Try again on a budget that could not be read; no write came before it.
  const retry = () => startRetry(() => router.refresh());
  const line = filterLine(filter);
  // Once a row has been opened its code stays mounted, so the next open is instant.
  const [sheetsWanted, setSheetsWanted] = useState(Boolean(initialPayVendorId));
  const nameOf = (vendorId: string) => list.suppliers?.find((s) => s.vendorId === vendorId)?.name ?? 'your supplier';

  const openRow = (next: BudgetOpen) => {
    setSheetsWanted(true);
    setOpen(next);
  };
  const record = () => openRow({ kind: 'record', forKey: null });
  const onPay = (r: DueNextRow) => {
    if (r.vendorId) openRow({ kind: 'supplier', vendorId: r.vendorId });
    else if (r.costId && canEdit) openRow({ kind: 'expense', costId: r.costId });
  };
  const openKey = open?.kind === 'supplier' ? open.vendorId : open?.kind === 'expense' ? open.costId : null;

  const dueNext = (compact: boolean) => (
    <DueNext
      eventId={eventId}
      due={due}
      canEdit={canEdit}
      remind={remind}
      suppliersClosed={suppliersClosed}
      owedPhp={summary.owedPhp}
      onPay={onPay}
      onRetry={retry}
      retrying={retrying}
      limit={compact ? PHONE_DUE_ROWS : null}
    />
  );
  const categoryView = <Categories bars={bars} suppliersClosed={suppliersClosed} onRetry={retry} retrying={retrying} />;

  const opened =
    sheetsWanted && open ? (
      <BudgetSheets
        mode={desktop ? 'pane' : 'sheet'}
        eventId={eventId}
        canEdit={canEdit}
        open={open}
        onChange={setOpen}
        onPay={setPaying}
        list={list}
        supplierExtras={supplierExtras}
        categories={categories}
      />
    ) : null;

  return (
    <div className={styles.page} data-budget-screen="">
      {/* ↩ The Undo a swiped-away expense or payment leaves (owner 2026-11-03). */}
      <UndoToastHost />
      <BudgetSummary
        eventId={eventId}
        canEdit={canEdit}
        targetPhp={summary.targetPhp}
        agreedPhp={summary.agreedPhp}
        paidPhp={summary.paidPhp}
        owedPhp={summary.owedPhp}
        overpaidPhp={summary.overpaidPhp}
        notTrackedPhp={summary.notTrackedPhp}
        partial={summary.partial}
        suppliersClosed={suppliersClosed}
        targetUnread={summary.targetUnread}
        targetNote={targetNote}
      />

      <div className={styles.cols}>
        <section className={styles.main} data-view={view} aria-label="Your budget">
          {/* 📱 On a phone Due next leads the list (P1); on a computer it rests in the pane instead. */}
          <div className={styles.phoneDue} data-budget-due-phone="">
            {dueNext(true)}
          </div>

          <div className={styles.lhead} data-budget-tools="">
            <span className={styles.viewSwitch}>
              <PillSelector
                label="Budget view"
                value={view}
                options={VIEWS}
                onPick={(k) => setView(k)}
                grow={false}
                data="budget-view"
              />
            </span>
            {/* On a computer Show ▾ and search sit in the page, not floating (3 Dec fault: the row hung off the window). */}
            <span className={styles.deskOnly}>
              <PickMenu
                label="Show"
                value={filter}
                options={LIST_FILTERS}
                onPick={(k) => {
                  if (isListFilter(k)) setFilter(k);
                }}
                dataAttr="data-budget-filter"
              />
            </span>
            <span className={styles.deskOnly}>
              <SearchToggle onSearch={setQuery} />
            </span>
            <span className={styles.grow} aria-hidden="true" />
            {more ? (
              <ActionButton
                tone="neutral"
                iconOnly
                icon={MoreHorizontal}
                label="More: share and files"
                onClick={() => setMoreOpen(true)}
                data-budget-more=""
              />
            ) : null}
            {canEdit ? (
              <span className={styles.deskOnly}>
                <ActionButton tone="brand" main icon={Plus} label="Record" onClick={record} data-budget-record="" />
              </span>
            ) : null}
          </div>

          {line ? (
            <div className={styles.filterline} data-budget-filterline={filter}>
              {line}
            </div>
          ) : null}

          <div className={styles.catInMain} data-budget-categories="main">
            {categoryView}
          </div>
          <div
            className={`${styles.list} ${styles.listRoom} ${styles.listWrap}`}
            id="budget-payments"
            data-budget-list=""
            data-tour="budget-list"
            data-search-results=""
          >
            <SupplierGroup
              eventId={eventId}
              rows={list.suppliers}
              shown={shown.suppliers}
              owedPhp={totals.suppliersOwedPhp}
              why={whyEmpty('suppliers', filter, query)}
              openKey={openKey}
              onOpen={(vendorId) => openRow({ kind: 'supplier', vendorId })}
              closed={suppliersClosed}
              onRetry={retry}
              retrying={retrying}
            />
            <OrderGroup
              rows={list.orders}
              shown={shown.orders}
              paidPhp={totals.ordersPaidPhp}
              why={whyEmpty('orders', filter, query)}
              onRetry={retry}
              retrying={retrying}
            />
            <ExpenseGroup
              eventId={eventId}
              rows={list.expenses}
              shown={shown.expenses}
              owedPhp={totals.expensesOwedPhp}
              why={whyEmpty('expenses', filter, query)}
              canEdit={canEdit}
              openKey={openKey}
              onOpen={(costId) => openRow({ kind: 'expense', costId })}
              onRetry={retry}
              retrying={retrying}
            />
          </div>
        </section>

        {/* 🖥 From 1600 px By category sits beside the list (answer 5, D2). */}
        <section className={styles.side} aria-label="Where the money goes" data-budget-categories="side">
          <div className={styles.colt}>Where the money goes</div>
          {categoryView}
        </section>

        {/* 🖥 The right pane: the opened row, or — never empty — Due next. */}
        <aside className={styles.paneCol} aria-label={open ? 'Opened' : 'Due next'} data-budget-pane-col="">
          <div className="sn-frame" data-budget-pane={desktop && opened ? open?.kind ?? 'due' : 'due'}>
            {desktop && opened ? opened : <div className={styles.pane}>{dueNext(false)}</div>}
          </div>
        </aside>
      </div>

      {/* 📱 The phone's thumb row: ＋ Record · Show ▾ · search. Portalled to <body> — inside the dashboard a transformed
          ancestor would capture a `position: fixed` child and it would scroll away with the page. */}
      <BodyPortal>
        <ThumbRow canEdit={canEdit} filter={filter} onFilter={setFilter} onSearch={setQuery} onAdd={record} />
      </BodyPortal>

      {/* 📱 A phone opens the same content in the one Sheet. */}
      {!desktop ? opened : null}

      {paying ? (
        <PaySheet
          eventId={eventId}
          vendorId={paying}
          vendorName={nameOf(paying)}
          version={JSON.stringify(list.suppliers?.find((s) => s.vendorId === paying) ?? null)}
          onClose={() => setPaying(null)}
        />
      ) : null}

      {more && moreOpen ? (
        <Sheet open onClose={() => setMoreOpen(false)} labelledById={moreTitleId} rise>
          <div className={`${styles.page} ${styles.sheet}`} data-budget-more-sheet="">
            <div className={styles.ph}>
              <h2 id={moreTitleId}>Share and files</h2>
            </div>
            {more}
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}

/**
 * Portals its children to `<body>` once the page has ARRIVED (`PageLayer`: after its entrance, then a Quick fade —
 * never on the first frame while the page is still entering; a server render has no `document`).
 * 🔂 The "am I mounted yet?" flag lives in that host, so only it renders twice, never the whole screen
 * (`lib/budget-and-seating-render-once.test.ts`).
 */
function BodyPortal({ children }: { children: ReactNode }) {
  return <PageLayer>{children}</PageLayer>;
}

// ── Due next ────────────────────────────────────────────────────────────────

function DueNext({
  eventId,
  due,
  canEdit,
  remind,
  suppliersClosed,
  owedPhp,
  onPay,
  onRetry,
  retrying,
  limit,
}: {
  eventId: string;
  due: DueNextView;
  canEdit: boolean;
  remind: boolean;
  suppliersClosed: boolean;
  owedPhp: number | null;
  onPay: (r: DueNextRow) => void;
  onRetry: () => void;
  retrying: boolean;
  /** Show this many, then "Show all" (a phone). `null` = every row (the pane). */
  limit: number | null;
}) {
  const [all, setAll] = useState(false);
  const rows = due?.rows ?? [];
  const cut = limit !== null && !all && rows.length > limit ? rows.slice(0, limit) : rows;
  const rest = rows.length - cut.length;
  const words =
    due === null
      ? null
      : [
          due.overduePhp > 0 ? (
            <span key="o" className={styles.bad}>
              <Peso value={due.overduePhp} /> overdue
            </span>
          ) : null,
          due.dueSoonPhp > 0 ? (
            <span key="s">
              <Peso value={due.dueSoonPhp} /> in the next {formatCount(due.windowDays)} days
            </span>
          ) : null,
        ].filter(Boolean);

  return (
    <div data-budget-due="">
      <div className={styles.ph}>
        <h2>Due next</h2>
        {due === null || (suppliersClosed && rows.length === 0) ? null : <span className={`${styles.cnt} ${styles.num}`}>{formatCount(rows.length)}</span>}
      </div>
      {due === null ? (
        <div className={styles.fail} role="status" data-budget-unread="due">
          <span className={styles.dot} aria-hidden="true" />
          Couldn&rsquo;t read what is due.
          <TryAgain onRetry={onRetry} retrying={retrying} />
        </div>
      ) : rows.length === 0 ? (
        <div className={styles.empty} data-budget-due-none="">
          {suppliersClosed ? 'Nothing is due that you can see.' : nothingDueWords(owedPhp)}
        </div>
      ) : (
        <>
          {words && words.length > 0 ? (
            <p className={`${styles.psub} ${styles.num}`}>
              {words.map((w, i) => (
                <span key={i}>
                  {i > 0 ? ' · ' : ''}
                  {w}
                </span>
              ))}
            </p>
          ) : null}
          {cut.map((r) => (
            <div key={r.key} className={styles.due} data-due-row={r.vendorId ?? r.costId ?? r.key}>
              <span className={styles.dueD} data-late={r.overdue}>
                {shortDate(r.dueDate)}
                <small>{dueDayWords(r.daysUntilDue)}</small>
              </span>
              <span className={styles.mid}>
                <span className={styles.name}>{r.name}</span>
                <span className={styles.svc}>{[r.label, r.service].filter(Boolean).join(' · ')}</span>
              </span>
              <span className={styles.dueEnd}>
                <b className={styles.num}>
                  <Peso value={r.amountPhp} />
                </b>
                {canEdit && (r.vendorId || r.costId) ? (
                  <button type="button" className={styles.go} onClick={() => onPay(r)} data-budget-pay="">
                    Pay ›
                  </button>
                ) : remind && !canEdit && r.vendorId ? (
                  <RemindTheHosts eventId={eventId} vendorId={r.vendorId} />
                ) : null}
              </span>
            </div>
          ))}
          {rest > 0 ? (
            <div className={styles.more}>
              <span>
                {formatCount(rest)} more, to {shortDate(rows[rows.length - 1]!.dueDate)}
              </span>
              <button type="button" className={styles.go} onClick={() => setAll(true)} data-budget-due-all="">
                Show all {formatCount(rows.length)} ›
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

// ── By category ─────────────────────────────────────────────────────────────

function Categories({
  bars,
  suppliersClosed,
  onRetry,
  retrying,
}: {
  bars: { booked: CategoryBar[]; others: CategoryBar[] } | null;
  suppliersClosed: boolean;
  onRetry: () => void;
  retrying: boolean;
}) {
  const [others, setOthers] = useState(false);
  if (bars === null) {
    return (
      <div className={styles.fail} role="status" data-budget-unread="categories">
        <span className={styles.dot} aria-hidden="true" />
        Couldn&rsquo;t read your categories.
        <TryAgain onRetry={onRetry} retrying={retrying} />
      </div>
    );
  }
  return (
    <div data-budget-bycategory="">
      {suppliersClosed ? (
        <div className={styles.empty}>{SUPPLIERS_NOT_SHARED}</div>
      ) : bars.booked.length === 0 ? (
        <div className={styles.empty}>Nothing agreed yet.</div>
      ) : null}
      {bars.booked.map((b) => (
        <CategoryRow key={b.bucketId} bar={b} />
      ))}
      {bars.others.length > 0 && !suppliersClosed ? (
        others ? (
          bars.others.map((b) => <CategoryRow key={b.bucketId} bar={b} />)
        ) : (
          <div className={styles.empty}>
            Nothing booked yet in the other categories.
            <button type="button" className={styles.go} onClick={() => setOthers(true)} data-budget-cat-others="">
              Show them
            </button>
          </div>
        )
      ) : null}
    </div>
  );
}

/** One category: agreed against its suggested share (answer 4), paid inside it, and the words under it. */
function CategoryRow({ bar }: { bar: CategoryBar }) {
  const share = bar.sharePhp;
  const agreedW = share === null ? 0 : Math.min(100, (bar.agreedPhp / share) * 100);
  const paidW = share === null ? 0 : Math.min(100, (bar.paidPhp / share) * 100);
  const over = share !== null && bar.agreedPhp > share;
  const counted =
    bar.count > 0 ? `${formatCount(bar.count)} ${bar.countWord}${bar.count === 1 ? '' : 's'}` : null;
  return (
    <div className={styles.cat} data-budget-cat={bar.bucketId}>
      <span>
        <span className={styles.catName}>{bar.label}</span>
        <span className={`${styles.pc} ${over ? styles.bad : ''}`}>
          {bar.ofSharePct === null ? 'no share set' : `${formatCount(bar.ofSharePct)}% of its share`}
        </span>
      </span>
      <b className={styles.num}>
        <Peso value={bar.agreedPhp} />
      </b>
      {share !== null ? (
        <span className={styles.cb} aria-hidden="true">
          <i className={over ? styles.cbOver : undefined} style={{ width: `${agreedW}%` }} />
          <i className={styles.cbPaid} style={{ width: `${paidW}%` }} />
        </span>
      ) : null}
      <span className={`${styles.cs} ${styles.num}`}>
        {counted ? `${counted} · ` : ''}
        {bar.untracked ? (
          <>
            <Peso value={bar.paidPhp} /> paid · <Peso value={bar.owedPhp} /> owed · some payments not tracked
          </>
        ) : bar.noAgreedTotal ? (
          <>
            <Peso value={bar.paidPhp} /> paid · {bar.count > 1 ? 'one has no agreed total yet' : 'no agreed total yet'}
          </>
        ) : bar.notBooked ? (
          <>
            <Peso value={bar.paidPhp} /> paid
          </>
        ) : bar.agreedPhp > 0 && bar.owedPhp === 0 ? (
          'paid in full'
        ) : (
          <>
            <Peso value={bar.paidPhp} /> paid · <Peso value={bar.owedPhp} /> owed
          </>
        )}
        {share !== null ? (
          <>
            {' · '}suggested share <Peso value={share} />
          </>
        ) : null}
      </span>
    </div>
  );
}

// ── the list ────────────────────────────────────────────────────────────────

/** A group's heading — its name, how many rows it holds, and its own total. No count when the read was refused. */
function GroupHead({ title, count, sum }: { title: string; count: number | null; sum?: ReactNode }) {
  return (
    <div className={styles.grp}>
      <h2>{title}</h2>
      {count === null ? null : <span className={`${styles.cnt} ${styles.num}`}>{formatCount(count)}</span>}
      {count !== null && count > 0 && sum ? <span className={`${styles.grpSum} ${styles.num}`}>{sum}</span> : null}
    </div>
  );
}

function TryAgain({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  return (
    <button
      type="button"
      className={styles.retry}
      onClick={onRetry}
      disabled={retrying}
      aria-busy={retrying || undefined}
      data-budget-retry=""
    >
      Try again
    </button>
  );
}

/** A group whose read was refused. Words — never a zero, never an empty state — and Try again. */
function GroupUnread({ what, onRetry, retrying }: { what: string; onRetry: () => void; retrying: boolean }) {
  return (
    <div className={styles.fail} role="status" data-budget-unread="">
      <span className={styles.dot} aria-hidden="true" />
      Couldn&rsquo;t read {what}.
      <TryAgain onRetry={onRetry} retrying={retrying} />
    </div>
  );
}

/** Why a group the filter or the search emptied has no rows. */
function GroupWhy({ text }: { text: string }) {
  return (
    <div className={styles.empty} data-budget-why="">
      {text}
    </div>
  );
}

/** The second line under an amount: what is still owed, or "paid ✓". */
function OwedLine({ owedPhp }: { owedPhp: number }) {
  if (owedPhp > 0) {
    return (
      <small className={`${styles.wine} ${styles.num}`}>
        <Peso value={owedPhp} /> owed
      </small>
    );
  }
  return <small className={styles.ok}>paid ✓</small>;
}

type GroupProps<R> = {
  /** Every row the read returned — `null` when it was refused. The count is of these. */
  rows: R[] | null;
  /** The rows the filter and the search leave. `null` exactly when `rows` is. */
  shown: R[] | null;
  /** What to say when `shown` is empty (`whyEmpty`); `null` = say nothing. */
  why: string | null;
  onRetry: () => void;
  retrying: boolean;
};

/** "next Dec 10" · "overdue since Nov 28" — a supplier's earliest dated payment still owed. */
function nextWords(s: SupplierRow): string | null {
  const d = s.dues[0];
  if (!d) return null;
  return d.overdue ? `overdue since ${shortDate(d.dueDate)}` : `next ${shortDate(d.dueDate)}`;
}

function SupplierGroup({
  eventId,
  closed,
  rows,
  shown,
  owedPhp,
  why,
  openKey,
  onOpen,
  onRetry,
  retrying,
}: GroupProps<SupplierRow> & {
  eventId: string;
  closed: boolean;
  owedPhp: number | null;
  openKey: string | null;
  onOpen: (vendorId: string) => void;
}) {
  return (
    <>
      <GroupHead
        title="Suppliers"
        count={rows === null || closed ? null : rows.length}
        sum={owedPhp !== null && owedPhp > 0 ? <><Peso value={owedPhp} /> owed</> : null}
      />
      {rows === null ? (
        <GroupUnread what="your suppliers" onRetry={onRetry} retrying={retrying} />
      ) : closed ? (
        <div className={styles.empty} data-budget-empty="suppliers-closed">
          {SUPPLIERS_NOT_SHARED}
        </div>
      ) : rows.length === 0 ? (
        <div className={styles.empty} data-budget-empty="suppliers">
          Nobody is booked yet.
          <a className={styles.go} href={routes.dashboard.vendors.index(eventId)} data-budget-find="">
            Find suppliers ›
          </a>
          <a className={styles.go} href={`${routes.dashboard.vendors.index(eventId)}?tab=${SUPPLIERS_MODE_TAB.find}&${ADD_OWN_PARAM}=${ADD_OWN_VALUE}`} data-budget-add-own="">
            {addYourselfWords('')} ›
          </a>
        </div>
      ) : (shown ?? []).length === 0 && why ? (
        <GroupWhy text={why} />
      ) : (
        (shown ?? []).map((s) => {
          const next = nextWords(s);
          return (
            <button
              key={s.vendorId}
              type="button"
              className={styles.row}
              onClick={() => onOpen(s.vendorId)}
              data-budget-row="supplier"
              data-open={openKey === s.vendorId}
              aria-pressed={openKey === s.vendorId}
            >
              <span className={styles.logo} aria-hidden="true">
                {s.initials}
              </span>
              <span className={styles.mid}>
                <span className={styles.name}>{s.name}</span>
                <span className={`${styles.svc} ${styles.num}`}>
                  {s.service} ·{' '}
                  {s.status === 'untracked' ? (
                    WORKED_YOUR_EVENT
                  ) : s.noAgreedTotal ? (
                    <span data-budget-no-total="">No agreed total yet</span>
                  ) : s.notBooked ? (
                    'not booked'
                  ) : s.owedPhp > 0 ? (
                    <>
                      <Peso value={s.paidPhp} /> paid
                      {s.givenBackPhp ? <> · <Peso value={s.givenBackPhp} /> given back</> : null}
                    </>
                  ) : (
                    'paid in full'
                  )}
                  {next ? <span className={s.dues[0]?.overdue ? styles.bad : undefined}> · {next}</span> : null}
                </span>
              </span>
              <span className={styles.end}>
                <span className={styles.amt}>
                  {s.noAgreedTotal ? (
                    <>
                      {s.paidPhp > 0 ? <b className={styles.num}><Peso value={s.paidPhp} /> paid</b> : null}
                      {(s.estimatePhp ?? 0) > 0 ? <small className={styles.num}>about <Peso value={s.estimatePhp!} /></small> : null}
                    </>
                  ) : (
                    <>
                      <b className={styles.num}>
                        <Peso value={s.agreedPhp} />
                      </b>
                      {s.status === 'untracked' ? <small>{PAYMENTS_NOT_TRACKED}</small> : <OwedLine owedPhp={s.owedPhp} />}
                    </>
                  )}
                </span>
                <ChevronRight className={`${styles.chev} h-4 w-4`} aria-hidden />
              </span>
            </button>
          );
        })
      )}
    </>
  );
}

function OrderGroup({
  rows,
  shown,
  paidPhp,
  why,
  onRetry,
  retrying,
}: GroupProps<OrderRow> & { paidPhp: number | null }) {
  return (
    <>
      <GroupHead
        title="Bought on Setnayan"
        count={rows === null ? null : rows.length}
        sum={paidPhp !== null ? <><Peso value={paidPhp} /> paid</> : null}
      />
      {rows === null ? (
        <GroupUnread what="your purchases" onRetry={onRetry} retrying={retrying} />
      ) : rows.length === 0 ? (
        <div className={styles.empty} data-budget-empty="orders">
          Nothing bought yet.
        </div>
      ) : (shown ?? []).length === 0 && why ? (
        <GroupWhy text={why} />
      ) : (
        (shown ?? []).map((o) => {
          const paid = o.owedPhp <= 0;
          const inner = (
            <>
              <span className={`${styles.logo} ${styles.logoS}`} aria-hidden="true">
                S
              </span>
              <span className={styles.mid}>
                <span className={styles.name}>{o.name}</span>
                <span className={styles.svc}>
                  {o.bookedOn ? shortDate(o.bookedOn) : null}
                  {o.bookedOn && paid ? ' · ' : null}
                  {paid ? <span className={styles.receipt}>receipt</span> : null}
                </span>
              </span>
              <span className={styles.end}>
                <span className={styles.amt}>
                  <b className={styles.num}>
                    <Peso value={o.amountPhp} />
                  </b>
                  <OwedLine owedPhp={o.owedPhp} />
                </span>
                {paid ? <ChevronRight className={`${styles.chev} h-4 w-4`} aria-hidden /> : null}
              </span>
            </>
          );
          /* 🧾 "receipt" is a door now (3 Dec fault: a word inside a plain div). A paid order opens its slip, which
             forwards to the issued receipt. */
          return paid ? (
            <a key={o.orderId} className={styles.row} href={routes.receipts.order(o.orderId)} data-budget-row="order">
              {inner}
            </a>
          ) : (
            <div key={o.orderId} className={styles.row} data-budget-row="order">
              {inner}
            </div>
          );
        })
      )}
    </>
  );
}

function ExpenseGroup({
  eventId,
  rows,
  shown,
  owedPhp,
  why,
  canEdit,
  openKey,
  onOpen,
  onRetry,
  retrying,
}: GroupProps<ExpenseRow> & {
  eventId: string;
  owedPhp: number | null;
  canEdit: boolean;
  openKey: string | null;
  onOpen: (costId: string) => void;
}) {
  /* ↩ Expenses deleted by their swipe, waiting out the Undo window (owner 2026-11-03). */
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const hold = (costId: string, on: boolean) =>
    setGone((g) => {
      const next = new Set(g);
      if (on) next.add(costId);
      else next.delete(costId);
      return next;
    });
  return (
    <>
      <GroupHead
        title="Your expenses"
        count={rows === null ? null : rows.length}
        sum={owedPhp !== null && owedPhp > 0 ? <><Peso value={owedPhp} /> owed</> : null}
      />
      {rows === null ? (
        <GroupUnread what="your expenses" onRetry={onRetry} retrying={retrying} />
      ) : rows.length === 0 ? (
        <div className={styles.empty} data-budget-empty="expenses">
          No expenses yet.
        </div>
      ) : (shown ?? []).length === 0 && why ? (
        <GroupWhy text={why} />
      ) : (
        (shown ?? []).filter((e) => !gone.has(e.costId)).map((e) => {
          const inner = (
            <>
              <span className={styles.logo} aria-hidden="true">
                {e.initials}
              </span>
              <span className={styles.mid}>
                <span className={styles.name}>{e.name}</span>
                <span className={`${styles.svc} ${styles.num}`}>
                  {e.category ? `${e.category} · ` : ''}
                  {e.owedPhp > 0 ? (
                    <>
                      <Peso value={e.paidPhp} /> paid
                    </>
                  ) : (
                    'paid in full'
                  )}
                </span>
              </span>
              <span className={styles.end}>
                <span className={styles.amt}>
                  <b className={styles.num}>
                    <Peso value={e.amountPhp} />
                  </b>
                  <OwedLine owedPhp={e.owedPhp} />
                </span>
                {canEdit ? <ChevronRight className={`${styles.chev} h-4 w-4`} aria-hidden /> : null}
              </span>
            </>
          );
          /* 👈 SWIPE LEFT TO DELETE (owner 2026-11-03): the same `deleteEventCost`, after the Undo window. */
          return canEdit ? (
            <SwipeToDelete
              key={e.costId}
              label={`Delete ${e.name}`}
              radiusClass=""
              /* The row sits on the page, not a card; and its opened view carries Remove, so no hover ✕ shifts it on a computer. */
              surfaceClass="bg-page"
              hover={false}
              onDelete={() =>
                deleteWithUndo({
                  label: `${e.name} deleted`,
                  hide: () => hold(e.costId, true),
                  restore: () => hold(e.costId, false),
                  commit: () => {
                    const fd = new FormData();
                    fd.set('event_id', eventId);
                    fd.set('cost_id', e.costId);
                    return deleteEventCost(fd);
                  },
                  failed: `Couldn’t delete ${e.name}. It’s back. Try again.`,
                })
              }
            >
              <button
                type="button"
                className={styles.row}
                onClick={() => onOpen(e.costId)}
                data-budget-row="expense"
                data-open={openKey === e.costId}
                aria-pressed={openKey === e.costId}
              >
                {inner}
              </button>
            </SwipeToDelete>
          ) : (
            <div key={e.costId} className={styles.row} data-budget-row="expense">
              {inner}
            </div>
          );
        })
      )}
    </>
  );
}

// ── search ──────────────────────────────────────────────────────────────────

/**
 * Search is an icon until pressed (house rule). The field keeps its own text; the list hears it 250 ms after the last
 * keystroke. ✕ empties it and closes it.
 */
function SearchToggle({ onSearch, glass = false }: { onSearch: (q: string) => void; glass?: boolean }) {
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // The label holds the ✕ button too: without `htmlFor`, a tap on the label would press ✕, not focus the field.
  const fieldId = useId();

  useEffect(() => {
    const t = window.setTimeout(() => onSearch(text), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [text, onSearch]);
  useEffect(() => {
    if (searching) inputRef.current?.focus();
  }, [searching]);

  const close = () => {
    setText('');
    onSearch('');
    setSearching(false);
  };

  if (!searching) {
    return glass ? (
      <span
        className="sn-glass-row inline-flex shrink-0 rounded-full"
        data-press-reach=""
        onClick={(e) => {
          if (!(e.target as Element).closest('button')) e.currentTarget.querySelector('button')?.click();
        }}
      >
        <ActionButton
          tone="neutral"
          iconOnly
          icon={Search}
          label="Search"
          onClick={() => setSearching(true)}
          className="!min-h-11 !border-transparent"
        />
      </span>
    ) : (
      <ActionButton tone="neutral" iconOnly icon={Search} label="Search" onClick={() => setSearching(true)} />
    );
  }
  return (
    <label
      htmlFor={fieldId}
      data-glass-row="budget-search"
      data-fit-field=""
      className={`sn-glass-row ${glass ? 'min-w-0 flex-1' : 'w-64'} flex h-11 items-center gap-sn-2 rounded-full pl-sn-3 pr-sn-1 text-ink`}
    >
      <Search className="h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.9} aria-hidden />
      <input
        ref={inputRef}
        id={fieldId}
        // `text`, not `search`: a search input draws the browser's own ✕ beside ours.
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
        aria-label="Search the budget"
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-sn-base text-ink outline-none"
      />
      <button
        type="button"
        onClick={close}
        aria-label="Close search"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/70"
      >
        <X className="h-4 w-4" strokeWidth={1.9} aria-hidden />
      </button>
    </label>
  );
}

/**
 * The phone's thumb row — its OWN component, mounted WITH the row, so `useFitRow` has a row to measure on its first
 * pass. ＋ Record (the one main verb) · Show ▾ · search. Hidden from 701 px, where the row above the list holds them.
 */
function ThumbRow({
  canEdit,
  filter,
  onFilter,
  onSearch,
  onAdd,
}: {
  canEdit: boolean;
  filter: ListFilter;
  onFilter: (f: ListFilter) => void;
  onSearch: (q: string) => void;
  onAdd: () => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  useFitRow(rowRef);
  /* ⌨ It rides the keyboard (owner 2026-10-24): the ONE riding row — ＋ and Show fold while the field is typed into. */
  const ride = useRidingRow(rowRef);

  return (
    <div ref={rowRef} className={`${styles.page} ${styles.lower}`} data-budget-thumb="" data-tour="budget-thumb" {...ride.rowProps}>
      {ride.band}
      {canEdit ? <ActionButton tone="brand" filled icon={Plus} label="Record" onClick={onAdd} /> : null}
      <span
        className="sn-glass-row inline-flex shrink-0 rounded-full"
        data-glass-row="budget-filter"
        data-press-reach=""
        // 👆 A press anywhere on the pill is the control's press (the Find thumb row's own forwarder).
        onClick={(e) => {
          if (!(e.target as Element).closest('button')) e.currentTarget.querySelector('button')?.click();
        }}
      >
        <PickMenu
          label="Show"
          value={filter}
          options={LIST_FILTERS}
          onPick={(k) => {
            if (isListFilter(k)) onFilter(k);
          }}
          dataAttr="data-budget-filter"
          className="!min-h-11 !border-transparent !bg-transparent"
        />
      </span>
      <span className={styles.grow} aria-hidden="true" />
      <SearchToggle onSearch={onSearch} glass />
    </div>
  );
}
