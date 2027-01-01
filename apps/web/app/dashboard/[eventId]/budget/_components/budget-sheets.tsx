'use client';

/**
 * What a Budget row opens — in the right pane on a computer, in the one `Sheet` on a phone (the same content either way;
 * `budget-screen.tsx` imports this file dynamically, so none of it is in the page's first load).
 *
 *   a supplier ....... Agreed · Paid · Owed, Still to pay, Paid so far (each payment's standing and its receipt; a swipe
 *                      removes one until the supplier confirms it), Chat, Record a payment
 *   an expense ....... Amount and Paid so far, saved as you type; Remove
 *   ＋ Record ......... ONE sheet (answer 1): "For ▾" lists the booked suppliers, then "Something else". A supplier records
 *                      a payment; "Something else" adds an expense, with an optional due date (answer 9).
 *
 * From `prototypes/budget_simplest_2026-12-03/` (D3–D6, P3), on the shipped `Sheet`, `PickMenu`, `ActionButton` and
 * `.input-field`. Fields start empty or hold the real next amount — never example text (owner 27 Nov).
 *
 * ── A refusal is said where the answer would have been ───────────────────────
 * Every write returns a result and this file reads it. A refused write prints its reason and stays open.
 *
 * ── No second writer of a payment ─────────────────────────────────────────────
 * Recording goes through `logScheduledPayment` (every rule `logPayment` enforces). A supplier on Setnayan is paid
 * through Suppliers' Pay sheet (`onPay`) — one door (20 Sep, #5717).
 */

import { useSentId } from '@/app/_components/sent-once-field';
import { WORKED_YOUR_EVENT_LINE } from '@/lib/registered-after';
import { DOT } from '@/lib/dot';
import { manilaDayKey } from '@/lib/manila-clock';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Check, ExternalLink, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { removePaymentWords } from '@/lib/first-payment-once';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ContactShortlistVendorButton } from '@/app/dashboard/[eventId]/vendors/_components/contact-shortlist-vendor-button';
import { OTHER_BUCKET } from '@/lib/budget-buckets';
import { keepPesoTyping } from '@/lib/peso-as-you-type';
import {
  dueDayWords,
  paymentRemovable,
  shortDate,
  standingWords,
  suggestedPayment,
  type BudgetList,
  type ExpenseRow,
  type SupplierRow,
} from '@/lib/budget-page-view';
import type { CostCategoryOption } from '@/lib/event-costs';
import { deletePayment, logScheduledPayment } from '../actions';
import { deleteEventCost, recordEventCost } from '../cost-actions';
import { EXPENSE_WAS } from '@/lib/expense-was';
import { Peso } from './budget-summary';
import type { BudgetOpen, SupplierExtras } from './budget-screen';
import styles from './budget-page.module.css';
import { formatCount } from '@/lib/format-number';
import { PESOS_UNCLEAR, readPesos } from '@/lib/read-pesos';

/** The "How" dropdown — the four ways the drawing names. Stored as written. */
const HOW = ['GCash', 'Bank transfer', 'Cash', 'Card'] as const;
/** "For ▾"'s last choice — an expense with nobody on the other side. */
const ELSE = 'else';

const EDIT_DEBOUNCE_MS = 600;

/** `"₱ 15,000"` → `15000`. Empty → `null`. Not a number → `undefined`. */
function parsePesos(raw: string): number | null | undefined {
  const read = readPesos(raw, { centavos: true, zero: true, maxDigits: 13 });
  return read.kind === 'empty' ? null : read.kind === 'amount' ? read.php : undefined;
}
/** The words for an amount that could mean two ("2.500"), before the sheet's own; null for any other text. */
function unclearPesos(...texts: string[]): string | null {
  const asks = texts.some((t) => {
    const read = readPesos(t, { centavos: true, zero: true, maxDigits: 13 });
    return read.kind === 'wrong' && read.words === PESOS_UNCLEAR;
  });
  return asks ? PESOS_UNCLEAR : null;
}
/** A field's own text for an amount — grouped, centavos only when there are any. */
function pesoText(n: number): string {
  return n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
/** Today on the hosts' own calendar (`YYYY-MM-DD`) — Manila's, not UTC's and not a phone abroad's. */
function todayLocal(): string {
  return manilaDayKey();
}

type Mode = 'pane' | 'sheet';

export function BudgetSheets({
  mode,
  eventId,
  canEdit,
  open,
  onChange,
  onPay,
  list,
  supplierExtras,
  categories,
}: {
  mode: Mode;
  eventId: string;
  canEdit: boolean;
  open: BudgetOpen;
  onChange: (next: BudgetOpen) => void;
  /** Open Suppliers' Pay sheet for a supplier on Setnayan (the one door for their payments). */
  onPay: (vendorId: string) => void;
  list: BudgetList;
  supplierExtras: Record<string, SupplierExtras>;
  categories: CostCategoryOption[];
}) {
  const close = () => onChange(null);
  if (!open) return null;
  if (open.kind === 'supplier') {
    const supplier = (list.suppliers ?? []).find((s) => s.vendorId === open.vendorId) ?? null;
    if (!supplier) return null;
    return (
      <SupplierView
        key={supplier.vendorId}
        mode={mode}
        eventId={eventId}
        canEdit={canEdit}
        supplier={supplier}
        extras={supplierExtras[supplier.vendorId] ?? null}
        onClose={close}
        onRecord={() => onChange({ kind: 'record', forKey: supplier.vendorId })}
        onPay={() => onPay(supplier.vendorId)}
      />
    );
  }
  if (open.kind === 'expense') {
    const expense = (list.expenses ?? []).find((e) => e.costId === open.costId) ?? null;
    if (!expense || !canEdit) return null;
    // Keyed on the expense, so opening another one starts from ITS figures.
    return <ExpenseView key={expense.costId} mode={mode} eventId={eventId} expense={expense} onClose={close} />;
  }
  if (!canEdit) return null;
  return (
    <RecordView
      key={open.forKey ?? 'first'}
      mode={mode}
      eventId={eventId}
      list={list}
      supplierExtras={supplierExtras}
      categories={categories}
      initialFor={open.forKey}
      onClose={close}
      onPay={onPay}
    />
  );
}

/**
 * The frame: the pane's own head on a computer ("‹ Due next" goes back to what the pane rests on), the `Sheet` on a
 * phone. Same children either way.
 */
function Frame({
  mode,
  kind,
  title,
  lead,
  onClose,
  onCloseFlush,
  children,
}: {
  mode: Mode;
  kind: string;
  title: ReactNode;
  lead?: ReactNode;
  onClose: () => void;
  /** Called instead of `onClose` when given — a sheet with an edit in flight sends it first. */
  onCloseFlush?: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const shut = onCloseFlush ?? onClose;
  const head = (
    <div className={styles.ph}>
      {lead}
      <h3 id={titleId}>{title}</h3>
    </div>
  );
  if (mode === 'pane') {
    return (
      <div className={styles.pane} data-budget-sheet={kind}>
        <button type="button" className={styles.back} onClick={shut} data-budget-back="">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Due next
        </button>
        {head}
        {children}
      </div>
    );
  }
  return (
    <Sheet open onClose={shut} labelledById={titleId} rise>
      <div className={`${styles.page} ${styles.sheet}`} data-budget-sheet={kind}>
        {head}
        {children}
      </div>
    </Sheet>
  );
}

// ── a supplier ──────────────────────────────────────────────────────────────

function SupplierView({
  mode,
  eventId,
  canEdit,
  supplier,
  extras,
  onClose,
  onRecord,
  onPay,
}: {
  mode: Mode;
  eventId: string;
  canEdit: boolean;
  supplier: SupplierRow;
  extras: SupplierExtras | null;
  onClose: () => void;
  onRecord: () => void;
  onPay: () => void;
}) {
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const { confirm, dialog } = useConfirm();
  const hold = (id: string, on: boolean) =>
    setGone((g) => {
      const next = new Set(g);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const payments = [...(extras?.payments ?? [])]
    .filter((p) => !gone.has(p.paymentId))
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
  // The log could not be listed (or a legacy single-figure record) while the ledger says money HAS been handed over:
  // say the figure, undated — never "no payments yet" beside "₱105,600 paid".
  const paidWithNoLog = (extras?.payments ?? []).length === 0 && supplier.paidPhp > 0;
  const door = extras?.door ?? 'unknown';
  const untracked = supplier.status === 'untracked';

  return (
    <Frame
      mode={mode}
      kind="supplier"
      onClose={onClose}
      lead={
        <span className={styles.logo} aria-hidden="true">
          {supplier.initials}
        </span>
      }
      title={supplier.name}
    >
      <p className={styles.psub}>{supplier.service} · {supplier.notBooked ? 'not booked' : 'booked'}{extras?.pricedForGuests && !supplier.notBooked ? ` · priced for ${formatCount(extras.pricedForGuests)} guests` : ''}</p>
      <div className={styles.mini}>
        <div>
          <div className={styles.k}>Agreed</div>
          <div className={`${styles.v} ${styles.num}`}>
            {supplier.notBooked ? 'Nothing' : supplier.noAgreedTotal ? 'Not yet' : <Peso value={supplier.agreedPhp} />}
          </div>
        </div>
        <div>
          <div className={styles.k}>Paid</div>
          <div className={`${styles.v} ${styles.vOk} ${styles.num}`}>
            <Peso value={supplier.paidPhp} />
          </div>
        </div>
        <div>
          <div className={styles.k}>Owed</div>
          <div className={`${styles.v} ${styles.vWine} ${styles.num}`}>
            {supplier.noAgreedTotal ? 'Nothing' : <Peso value={supplier.owedPhp} />}
          </div>
        </div>
      </div>

      {supplier.noAgreedTotal ? (
        <p className={styles.empty} data-budget-no-total="">
          No agreed total yet, so nothing is owed. It shows here once a price is agreed.
        </p>
      ) : null}

      {supplier.dues.length > 0 ? (
        <>
          <div className={styles.sect}>Still to pay</div>
          {supplier.dues.map((d) => (
            <div key={`${d.dueDate}-${d.label}`} className={styles.pl} data-budget-still="">
              <span>
                <span className={d.overdue ? styles.bad : undefined}>
                  {d.overdue ? `Overdue · since ${shortDate(d.dueDate)}` : `Due ${shortDate(d.dueDate)}`}
                </span>
                <small>{[d.label, d.overdue ? null : dueDayWords(d.daysUntilDue)].filter(Boolean).join(' · ')}</small>
              </span>
              <span className={`${styles.plA} ${styles.num}`}>
                <Peso value={d.amountPhp} />
              </span>
            </div>
          ))}
        </>
      ) : null}

      {untracked ? (
        <p className={styles.said} data-budget-untracked="">
          {WORKED_YOUR_EVENT_LINE}
        </p>
      ) : (
        <div className={styles.sect}>Paid so far</div>
      )}
      {!untracked && payments.length === 0 && !paidWithNoLog ? (
        <div className={styles.empty}>No payments recorded yet.</div>
      ) : null}
      {paidWithNoLog ? (
        <div className={styles.pl}>
          <span>Paid</span>
          <span className={`${styles.plA} ${styles.ok} ${styles.num}`}>
            <Peso value={supplier.paidPhp} />
          </span>
        </div>
      ) : null}
      {supplier.givenBackPhp ? (
        <div className={styles.pl} data-budget-given-back="">
          <span>Given back by {supplier.name}</span>
          <span className={`${styles.plA} ${styles.num}`}>
            <Peso value={supplier.givenBackPhp} />
          </span>
        </div>
      ) : null}
      {dialog}
      {payments.map((p) => {
        const words = standingWords(p.standing, supplier.name);
        const row = (
          <div className={styles.pl} data-budget-payment={p.standing}>
            <span>
              {shortDate(p.paidAt)}
              {p.method ? `${DOT}${p.method}` : ''}
              {words ? <small className={p.standing === 'refused' ? styles.bad : undefined}>{words}</small> : null}
            </span>
            <span className={`${styles.plA} ${styles.num}`} data-refused={p.standing === 'refused'}>
              <Peso value={p.amountPhp} />
              {p.receiptHref && p.standing !== 'refused' ? (
                <a className={styles.go} href={p.receiptHref} data-budget-receipt="">
                  Receipt ›
                </a>
              ) : null}
            </span>
          </div>
        );
        /* 👈 A mistaken payment is removed by its swipe, with Undo, only until the supplier confirms it (answer 8). The
           server re-checks (`deletePayment`). */
        return canEdit && paymentRemovable(p.standing) ? (
          <SwipeToDelete
            key={p.paymentId}
            label={`Remove the payment of ${shortDate(p.paidAt)}`}
            radiusClass=""
            onDelete={async (close) => {
              if (p.asksTheSupplier) {
                const ask = removePaymentWords(true, supplier.name);
                if (!(await confirm({ title: ask.title, body: ask.body, confirmLabel: 'Remove', cancelLabel: 'Keep it', destructive: true }))) return close();
              }
              deleteWithUndo({
                label: 'Payment removed',
                hide: () => hold(p.paymentId, true),
                restore: () => hold(p.paymentId, false),
                commit: () => {
                  const fd = new FormData();
                  fd.set('event_id', eventId);
                  fd.set('payment_id', p.paymentId);
                  return deletePayment(fd);
                },
                failed: 'Couldn’t remove that payment. It’s back. Try again.',
              });
            }}
          >
            {row}
          </SwipeToDelete>
        ) : (
          <div key={p.paymentId}>{row}</div>
        );
      })}

      {door === 'unknown' && canEdit && !untracked && !supplier.notBooked ? (
        <p className={styles.said} role="status">
          We couldn&rsquo;t check how a payment to {supplier.name} is recorded, so recording one is paused. Refresh to
          try again.
        </p>
      ) : null}

      <div className={styles.acts}>
        {extras?.chat.kind === 'thread' ? (
          <ContactShortlistVendorButton
            eventId={eventId}
            vendorId={supplier.vendorId}
            label="Chat"
            pendingLabel="Opening…"
            className={actionButtonClass('info')}
            wrapperClassName=""
            errorClassName={`${styles.said} ${styles.saidBad}`}
          />
        ) : extras ? (
          <ActionButton tone="info" icon={MessageCircle} label="Chat" href={extras.chat.href} />
        ) : null}
        {untracked || !canEdit || !extras || door === 'unknown' ? null : door === 'amount_to_pay' ? (
          <ActionButton tone="brand" main icon={Check} label="Record a payment" onClick={onPay} data-budget-record-supplier="" />
        ) : (
          <ActionButton tone="brand" main icon={Check} label="Record a payment" onClick={onRecord} data-budget-record-supplier="" />
        )}
      </div>
    </Frame>
  );
}

// ── ＋ Record: a payment or an expense, one sheet ──────────────────────────

/** "What is due first": the booked supplier whose earliest dated payment still owed is soonest; else the first. */
function firstDue(suppliers: readonly SupplierRow[]): string | null {
  let best: SupplierRow | null = null;
  for (const s of suppliers) {
    const d = s.dues[0];
    if (!d) continue;
    if (!best || d.dueDate < best.dues[0]!.dueDate) best = s;
  }
  return best?.vendorId ?? suppliers[0]?.vendorId ?? null;
}

function RecordView({
  mode,
  eventId,
  list,
  supplierExtras,
  categories,
  initialFor,
  onClose,
  onPay,
}: {
  mode: Mode;
  eventId: string;
  list: BudgetList;
  supplierExtras: Record<string, SupplierExtras>;
  categories: CostCategoryOption[];
  initialFor: string | null;
  onClose: () => void;
  onPay: (vendorId: string) => void;
}) {
  // 🤝 No payment is recorded against a booking registered after the event.
  const suppliers = useMemo(() => (list.suppliers ?? []).filter((s) => s.status !== 'untracked'), [list.suppliers]);
  const [forKey, setForKey] = useState<string>(() => initialFor ?? firstDue(suppliers) ?? ELSE);
  const supplier = forKey === ELSE ? null : (suppliers.find((s) => s.vendorId === forKey) ?? null);
  const options = [
    ...suppliers.map((s) => ({ key: s.vendorId, label: s.name })),
    { key: ELSE, label: 'Something else' },
  ];
  const forRow = (
    <div className={styles.frow}>
      <span className={styles.fieldLabel}>For</span>
      <PickMenu label="For" value={forKey} options={options} onPick={setForKey} className={styles.pick} dataAttr="data-budget-for" />
    </div>
  );
  return (
    <Frame mode={mode} kind={supplier ? 'record' : 'add'} onClose={onClose} title={supplier ? 'Record a payment' : 'Add an expense'}>
      {supplier ? (
        <PaymentForm
          key={supplier.vendorId}
          eventId={eventId}
          supplier={supplier}
          extras={supplierExtras[supplier.vendorId] ?? null}
          forRow={forRow}
          onDone={onClose}
          onPay={() => onPay(supplier.vendorId)}
        />
      ) : (
        <ExpenseForm eventId={eventId} categories={categories} forRow={forRow} onDone={onClose} />
      )}
    </Frame>
  );
}

function PaymentForm({
  eventId,
  supplier,
  extras,
  forRow,
  onDone,
  onPay,
}: {
  eventId: string;
  supplier: SupplierRow;
  extras: SupplierExtras | null;
  forRow: ReactNode;
  onDone: () => void;
  onPay: () => void;
}) {
  const ids = useId();
  const toast = useToast();
  const door = extras?.door ?? 'unknown';
  const suggested = suggestedPayment(supplier);
  const first = supplier.dues[0] ?? null;
  const [amount, setAmount] = useState(suggested ? pesoText(suggested.amountPhp) : '');
  const [date, setDate] = useState(todayLocal);
  const [how, setHow] = useState<string>(HOW[0]);
  const sent = useSentId();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  async function record() {
    const php = parsePesos(amount);
    if (!php || php <= 0) {
      setRefused(unclearPesos(amount) ?? 'Type the amount you paid.');
      return;
    }
    setBusy(true);
    setRefused(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('vendor_id', supplier.vendorId);
    fd.set('amount_php', String(php));
    fd.set('paid_at', date);
    fd.set('method', how);
    sent.put(fd);
    let message: string | null = null;
    try {
      const res = await logScheduledPayment(fd);
      if (res.status !== 'ok') message = res.message;
    } catch {
      message = 'We couldn’t confirm the payment was recorded. Check the payments here before recording it again.';
    }
    sent.heard(message);
    setBusy(false);
    if (message) {
      // Stay open and say why. Nothing was recorded.
      setRefused(message);
      return;
    }
    toast.success('Recorded · owed updated');
    onDone();
    // ⚡ No refresh: the action revalidates the budget, so its answer already carries the redrawn page.
  }

  if (door === 'unknown') {
    return (
      <div className={styles.sheetBody}>
        {forRow}
        <p className={styles.said} role="status">
          We couldn&rsquo;t check how a payment to {supplier.name} is recorded, so recording one is paused. Refresh to try
          again.
        </p>
      </div>
    );
  }
  if (door === 'amount_to_pay') {
    // One door for a payment to a supplier on Setnayan (20 Sep, #5717): their payment card, where they are asked to confirm.
    return (
      <div className={styles.sheetBody}>
        {forRow}
        <p className={styles.hint}>
          Payments to {supplier.name} go through their payment card, where {supplier.name} is asked to confirm it.
        </p>
        <div className={styles.acts}>
          <ActionButton tone="brand" main icon={ExternalLink} label="Open the payment card" onClick={onPay} data-budget-open-pay="" />
        </div>
      </div>
    );
  }
  return (
    <div className={styles.sheetBody}>
      {forRow}
      <div className={styles.frow}>
        <label htmlFor={`${ids}-amt`}>Amount</label>
        <input
          id={`${ids}-amt`}
          className={`input-field ${styles.num}`}
          inputMode="decimal"
          onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          data-budget-amount=""
        />
      </div>
      <div className={styles.frow}>
        <label htmlFor={`${ids}-date`}>Date</label>
        <input id={`${ids}-date`} className="input-field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>
      <div className={styles.frow}>
        <span className={styles.fieldLabel}>How</span>
        <PickMenu
          label="How it was paid"
          value={how}
          options={HOW.map((h) => ({ key: h, label: h }))}
          onPick={setHow}
          className={styles.pick}
        />
      </div>
      {first && suggested ? (
        <p className={styles.hint}>
          Filled in with what is due first: {first.label.toLowerCase()},{' '}
          {first.overdue ? `overdue since ${shortDate(first.dueDate)}` : `due ${shortDate(first.dueDate)}`}.
        </p>
      ) : null}
      {refused ? (
        <p className={`${styles.said} ${styles.saidBad}`} role="alert">
          {refused}
        </p>
      ) : null}
      <div className={styles.acts}>
        <ActionButton tone="brand" main icon={Check} label="Record" onClick={record} disabled={busy} data-budget-record-save="" />
      </div>
    </div>
  );
}

function ExpenseForm({
  eventId,
  categories,
  forRow,
  onDone,
}: {
  eventId: string;
  categories: CostCategoryOption[];
  forRow: ReactNode;
  onDone: () => void;
}) {
  const ids = useId();
  const toast = useToast();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [paid, setPaid] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [due, setDue] = useState('');
  const sent = useSentId();
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  async function add() {
    const amountPhp = parsePesos(amount);
    const paidPhp = parsePesos(paid);
    if (name.trim().length === 0 || !amountPhp || amountPhp <= 0) {
      setRefused(unclearPesos(amount) ?? 'Type a name and what it costs.');
      return;
    }
    if (paidPhp === undefined) {
      setRefused(unclearPesos(paid) ?? 'Paid so far needs a number, or leave it empty.');
      return;
    }
    setBusy(true);
    setRefused(null);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('label', name.trim());
    fd.set('amount_php', String(amountPhp));
    fd.set('paid_php', paidPhp === null ? '' : String(paidPhp));
    // Category is optional on the sheet; the column is not. "Other" is the shipped answer for a cost filed nowhere.
    fd.set('plan_group_id', category ?? OTHER_BUCKET);
    // 📅 An optional due date (answer 9): an unpaid expense with one shows in Due next. `recordEventCost` already took it.
    fd.set('due_date', due);
    sent.put(fd);
    let error: string | null = null;
    try {
      const res = await recordEventCost(fd);
      if (!res.ok) error = res.error;
    } catch {
      error = 'Could not add that. Try again.';
    }
    sent.heard(error);
    setBusy(false);
    if (error) {
      setRefused(error);
      return;
    }
    toast.success('Added · totals updated');
    onDone();
  }

  return (
    <div className={styles.sheetBody}>
      {forRow}
      <div className={styles.frow}>
        <label htmlFor={`${ids}-name`}>Name</label>
        <input
          ref={nameRef}
          id={`${ids}-name`}
          className="input-field"
          autoComplete="off"
          maxLength={64}
          value={name}
          onChange={(e) => setName(e.target.value)}
          data-budget-expense-name=""
        />
      </div>
      <div className={styles.frow}>
        <label htmlFor={`${ids}-amt`}>Amount</label>
        <input
          id={`${ids}-amt`}
          className={`input-field ${styles.num}`}
          inputMode="decimal"
          onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          data-budget-expense-amount=""
        />
      </div>
      <div className={styles.frow}>
        <InfoTip label="Paid so far" labelClassName={styles.fieldLabel} align="start">
          What you have already handed over. Leave it empty if nothing yet.
        </InfoTip>
        <input
          className={`input-field ${styles.num}`}
          inputMode="decimal"
          onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
          autoComplete="off"
          aria-label="Paid so far"
          value={paid}
          onChange={(e) => setPaid(e.target.value)}
        />
      </div>
      <div className={styles.frow}>
        <span className={styles.fieldLabel}>Category</span>
        <PickMenu
          label="Category"
          value={category}
          buttonText={category ? undefined : 'Not decided yet'}
          options={categories.map((c) => ({ key: c.id, label: c.label }))}
          onPick={setCategory}
          className={styles.pick}
        />
      </div>
      <div className={styles.frow}>
        <InfoTip label="Due" labelClassName={styles.fieldLabel} align="start">
          Optional. With a date, what is still owed shows in Due next.
        </InfoTip>
        <input
          className="input-field"
          type="date"
          aria-label="Due"
          value={due}
          onChange={(e) => setDue(e.target.value)}
          data-budget-expense-due=""
        />
      </div>
      {refused ? (
        <p className={`${styles.said} ${styles.saidBad}`} role="alert">
          {refused}
        </p>
      ) : null}
      <div className={styles.acts}>
        <ActionButton tone="brand" main icon={Plus} label="Add" onClick={add} disabled={busy} data-budget-expense-add="" />
      </div>
    </div>
  );
}

// ── an expense: edits save as you type ──────────────────────────────────────

function ExpenseView({
  mode,
  eventId,
  expense,
  onClose,
}: {
  mode: Mode;
  eventId: string;
  expense: ExpenseRow;
  onClose: () => void;
}) {
  const ids = useId();
  const toast = useToast();
  const [amount, setAmount] = useState(pesoText(expense.amountPhp));
  const [paid, setPaid] = useState(pesoText(expense.paidPhp));
  const [said, setSaid] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);
  // What the next save will send — a ref, so a debounced save reads the latest keystroke.
  const draft = useRef({ amount, paid });
  /* 🔀 The two figures as this sheet last knew them saved. A save carries only the one that was typed in, and what it was
     changed from, so the other host's figure is never put back (`lib/expense-figures.ts`). */
  const known = useRef({ amount: expense.amountPhp, paid: expense.paidPhp });
  // One save at a time: each is worked out from what the one before it left, and a refused one is carried by the next.
  const line = useRef<Promise<void>>(Promise.resolve());

  const mounted = useRef(true);
  /**
   * 💾 A typed edit still waiting on its debounce is SENT, never dropped, when the sheet closes (audit 2026-11-02 #7).
   * Held by `the-last-edit-survives-close.test.ts`.
   */
  const flush = () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    void save();
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the unmount flush reads refs only
  }, []);
  const close = () => {
    flush();
    onClose();
  };

  async function save() {
    const amountPhp = parsePesos(draft.current.amount);
    const paidPhp = parsePesos(draft.current.paid);
    // Half-typed or empty: nothing is sent, and nothing is called saved.
    if (amountPhp === undefined || paidPhp === undefined || amountPhp === null || amountPhp <= 0) {
      setSaid({ tone: 'bad', text: `Not saved. ${unclearPesos(draft.current.amount, draft.current.paid) ?? 'The amount needs a number above zero.'}` });
      return;
    }
    const mine = ++seq.current;
    await line.current;
    if (mine !== seq.current) return; // a newer save is behind this one and carries what it had
    const sent = send(mine, amountPhp, paidPhp ?? 0);
    line.current = sent;
    await sent;
  }

  async function send(mine: number, amountPhp: number, paidPhp: number) {
    const before = known.current;
    const typed = { amount: amountPhp, paid: paidPhp };
    if (typed.amount === before.amount && typed.paid === before.paid) {
      setSaid({ tone: 'ok', text: 'Saved.' });
      return;
    }
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('cost_id', expense.costId);
    for (const field of ['amount', 'paid'] as const) {
      if (typed[field] === before[field]) continue;
      fd.set(`${field}_php`, String(typed[field]));
      fd.set(EXPENSE_WAS[field], String(before[field]));
    }
    let error: string | null = null;
    let elsewhere: string | null = null;
    try {
      const res = await recordEventCost(fd);
      if (!res.ok) error = res.error;
      else {
        elsewhere = res.elsewhere ?? null;
        if (res.now) showNow(typed, { amount: res.now.amountPhp, paid: res.now.paidPhp });
      }
    } catch {
      error = 'Could not save that. Try again.';
    }
    if (mine !== seq.current) return; // a newer save owns the verdict
    // Closed while it saved: the sheet's line is gone, so a refusal is said where it can still be seen.
    if (!mounted.current) {
      if (error) toast.error(`${expense.name} not saved. ${error}`);
      else if (elsewhere) toast.success(`${expense.name} saved. ${elsewhere}`);
      return;
    }
    if (error) {
      setSaid({ tone: 'bad', text: `Not saved. ${error}` });
      return;
    }
    setSaid({ tone: 'ok', text: elsewhere ? `Saved. ${elsewhere}` : 'Saved.' });
  }

  /** A figure nobody typed in here since the save shows what stands: the other host's newest. */
  function showNow(sent: { amount: number; paid: number }, now: { amount: number; paid: number }) {
    known.current = now;
    if (!mounted.current) return;
    const put = { amount: setAmount, paid: setPaid };
    for (const field of ['amount', 'paid'] as const) {
      if (now[field] === sent[field] || (parsePesos(draft.current[field]) ?? 0) !== sent[field]) continue;
      draft.current = { ...draft.current, [field]: pesoText(now[field]) };
      put[field](pesoText(now[field]));
    }
  }

  function onType(field: 'amount' | 'paid', value: string) {
    if (field === 'amount') setAmount(value);
    else setPaid(value);
    draft.current = { ...draft.current, [field]: value };
    setSaid(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void save();
    }, EDIT_DEBOUNCE_MS);
  }

  async function remove() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setBusy(true);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('cost_id', expense.costId);
    let error: string | null = null;
    try {
      const res = await deleteEventCost(fd);
      if (!res.ok) error = res.error;
    } catch {
      error = 'Could not remove that. Try again.';
    }
    setBusy(false);
    if (error) {
      setSaid({ tone: 'bad', text: `Not removed. ${error}` });
      return;
    }
    toast.success('Removed');
    onClose();
  }

  return (
    <Frame mode={mode} kind="expense" onClose={onClose} onCloseFlush={close} title={expense.name}>
      <p className={styles.psub}>{expense.category ?? 'Your expense'} · edits keep as you type</p>
      <div className={styles.sheetBody}>
        <div className={styles.frow}>
          <label htmlFor={`${ids}-amt`}>Amount</label>
          <input
            id={`${ids}-amt`}
            className={`input-field ${styles.num}`}
            inputMode="decimal"
            onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
            autoComplete="off"
            value={amount}
            onChange={(e) => onType('amount', e.target.value)}
          />
        </div>
        <div className={styles.frow}>
          <label htmlFor={`${ids}-paid`}>Paid so far</label>
          <input
            id={`${ids}-paid`}
            className={`input-field ${styles.num}`}
            inputMode="decimal"
            onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
            autoComplete="off"
            value={paid}
            onChange={(e) => onType('paid', e.target.value)}
          />
        </div>
      </div>
      {said ? (
        <p
          className={`${styles.said}${said.tone === 'bad' ? ` ${styles.saidBad}` : ''}`}
          role={said.tone === 'bad' ? 'alert' : 'status'}
        >
          {said.text}
        </p>
      ) : null}
      <div className={styles.acts}>
        <ActionButton tone="danger" icon={Trash2} label="Remove" onClick={remove} disabled={busy} />
      </div>
    </Frame>
  );
}
