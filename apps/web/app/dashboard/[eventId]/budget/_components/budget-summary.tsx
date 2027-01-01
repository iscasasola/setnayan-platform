'use client';

/**
 * <BudgetSummary> — the top of the Budget page: Target · Agreed · Paid · Owed (one row of four on a computer, two by two
 * on a phone), one meter, and the words beside it ("₱714,404 left of target").
 *
 * Built from `prototypes/budget_simplest_2026-12-03/` (owner 3 Dec 2026: "Approve all"; DECISION_LOG "THE SIMPLEST
 * BUDGET"). The single "Next" line it used to carry is gone: Due next lists every dated payment (`DueNext`).
 *
 * ── The target keeps on Enter or on pressing away (answer 3) ─────────────────
 * Never while typing: a half-typed number is not a target (the 3 Dec fault: `onType` saved 500 ms after any keystroke,
 * and clearing the field saved "no target" with no Undo). Esc puts the old number back. Emptying the field asks once
 * before the target is removed. Still no Save button. Held by `the-target-never-saves-while-typing.test.ts`.
 *
 * ── A figure nobody measured is not a number ──────────────────────────────────
 * `agreedPhp` / `paidPhp` / `owedPhp` are `null` when a source the figure depends on was refused (`EventMoney.reads`).
 * They then say "Couldn't read" with Try again, and the meter draws no bar. Never ₱0, never "—".
 *
 * ── Overpaid is said ──────────────────────────────────────────────────────────
 * Owed is floored at ₱0 per supplier; money paid past what was agreed is `EventMoney.overpaid`. When it is above zero it
 * is said under Paid, so the three figures still add up on screen (Agreed + overpaid = Paid + Owed).
 *
 * ── It is current when looked at ──────────────────────────────────────────────
 * Coming back to the tab refreshes the server render (`router.refresh()`), so every figure re-reads the ONE resolver.
 */

import { PAYMENTS_NOT_TRACKED } from '@/lib/registered-after';
import { useEffect, useRef, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Trash2, Undo2 } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { ActionButton } from '@/components/action-button';
import { onTabReturn } from '@/lib/tab-return';
import { keepPesoTyping } from '@/lib/peso-as-you-type';
import { budgetMeter, figureWithoutSuppliers } from '@/lib/budget-page-view';
import { SUPPLIERS_NOT_SHARED } from '@/lib/budget-tile-committed';
import { setEventBudget } from '../actions';
import styles from './budget-page.module.css';
import { BudgetFigures, BudgetLegendRight, COULD_NOT_READ, Peso } from './budget-figures';
import { readPesos } from '@/lib/read-pesos';

/* `Peso` lives in `budget-figures.tsx` and is re-exported here for the files that import it from here. */
export { Peso };

const SAVED_FLASH_MS_VAR = 1400;
/** Coming back to the budget re-reads it — unless it was read this recently (a quick alt-tab is not a new look). */
const BUDGET_RETURN_GAP_MS = 30_000;

/** `2250000` → `"2,250,000"` — the Target field's own text, no ₱ (it is drawn beside it). */
function targetText(php: number | null): string {
  return php === null ? '' : Math.round(php).toLocaleString('en-PH');
}

const readTarget = (raw: string) => readPesos(raw, { zero: true, maxDigits: 13 });

/** What was typed, as whole pesos. Empty → `null` (no target), garbage → `undefined`. */
export function parseTarget(raw: string): number | null | undefined {
  const read = readTarget(raw);
  return read.kind === 'empty' ? null : read.kind === 'amount' ? read.php : undefined;
}

export function BudgetSummary({
  eventId,
  canEdit,
  targetPhp: initialTargetPhp,
  agreedPhp,
  paidPhp,
  owedPhp,
  overpaidPhp = 0,
  notTrackedPhp = 0,
  partial = false,
  suppliersClosed = false,
  targetUnread = false,
  targetNote,
}: {
  eventId: string;
  /** Setting the target is the hosts' alone (locked D1); a delegate reads it. */
  canEdit: boolean;
  targetPhp: number | null;
  agreedPhp: number | null;
  paidPhp: number | null;
  owedPhp: number | null;
  /** `EventMoney.overpaid` — paid past what was agreed. Said under Paid when above zero. */
  overpaidPhp?: number;
  /** 🤝 `EventMoney.notTracked` — agreed, in neither Paid nor Owed. Said under Owed when above zero. */
  notTrackedPhp?: number;
  /** A source was refused: the totals are not shown, and the line beside the meter says so with Try again. */
  partial?: boolean;
  /** 🔒 This seat's Suppliers are closed: no share of the target is claimed, and the line says what is missing. */
  suppliersClosed?: boolean;
  /** 🔌 The target could not be READ — said, never "Set a target" and never an empty field (audit #44). */
  targetUnread?: boolean;
  /** More words inside the Target's ⓘ — the Mahr / Chinese tradition notes, for the event types that have one. */
  targetNote?: ReactNode;
}) {
  const router = useRouter();
  const [targetPhp, setTargetPhp] = useState<number | null>(initialTargetPhp);
  const [text, setText] = useState(() => targetText(initialTargetPhp));
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [flash, setFlash] = useState<'saved' | 'bad' | null>(null);
  /** Why the typed amount was not taken, in words (the field has the old one back). */
  const [why, setWhy] = useState<string | null>(null);
  const focused = useRef(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const saveSeq = useRef(0);
  /** The amount typed did not land: it stays in the field beside "not saved", ready to be sent again. */
  const [unsent, setUnsent] = useState(false);
  const [retrying, startRetry] = useTransition();

  // A fresh server render (another device, a refresh) wins — unless the hosts are mid-type.
  useEffect(() => {
    if (focused.current) return;
    setTargetPhp(initialTargetPhp);
    setText(targetText(initialTargetPhp));
  }, [initialTargetPhp]);

  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  // Current when looked at — no socket; nothing on this page is live.
  useEffect(
    () =>
      onTabReturn(() => {
        // one-render: keep (realtime) — the tab came back into view; nothing was pressed here.
        router.refresh();
      }, { minGapMs: BUDGET_RETURN_GAP_MS }),
    [router],
  );

  function showFlash(kind: 'saved' | 'bad') {
    setWhy(null);
    setFlash(kind);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    // "not saved" stays until the next change; "saved" fades on its own.
    if (kind === 'saved') flashTimer.current = setTimeout(() => setFlash(null), SAVED_FLASH_MS_VAR);
  }

  /** Send one target to `setEventBudget` (the one writer of `events_host.estimated_budget_centavos`). */
  async function save(next: number | null) {
    const seq = ++saveSeq.current;
    const before = targetPhp;
    setTargetPhp(next);
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('budget_php', next === null ? '' : String(next));
    let ok = false;
    try {
      ok = (await setEventBudget(fd)).ok;
    } catch {
      ok = false;
    }
    // A slower, older save must not overwrite the verdict of a newer one.
    if (seq !== saveSeq.current) return;
    if (!ok) {
      setTargetPhp(before);
      // A removal that failed puts the old target back; an amount that failed keeps what was typed.
      if (next === null) setText(targetText(before));
    }
    setUnsent(!ok && next !== null);
    showFlash(ok ? 'saved' : 'bad');
  }

  /** Enter or pressing away: keep what was typed. Never called while typing. */
  function commit() {
    /* Opened and left: the target stands as it is, also one that holds centavos. */
    if (!unsent && text === targetText(targetPhp)) {
      setEditing(false);
      return;
    }
    const parsed = parseTarget(text);
    if (parsed === undefined) {
      const read = readTarget(text);
      setText(targetText(targetPhp));
      setEditing(false);
      showFlash('bad');
      setWhy(read.kind === 'wrong' ? read.words : null);
      return;
    }
    if (parsed === targetPhp) {
      setText(targetText(targetPhp));
      setEditing(false);
      return;
    }
    if (parsed === null) {
      // ✋ Emptying the field asks once before the target is removed.
      if (targetPhp !== null) {
        setAsking(true);
        return;
      }
      setEditing(false);
      return;
    }
    setEditing(false);
    setText(targetText(parsed));
    void save(parsed);
  }

  function revert() {
    setText(targetText(targetPhp));
    setUnsent(false);
    setAsking(false);
    setEditing(false);
    inputRef.current?.blur();
  }

  const meter = budgetMeter({ targetPhp, agreedPhp: suppliersClosed ? null : agreedPhp, paidPhp });
  const shown = (php: number | null) => (suppliersClosed && php !== null ? (figureWithoutSuppliers(php) ?? 'closed') : php);
  const left = targetPhp !== null && agreedPhp !== null ? targetPhp - agreedPhp : null;
  // one-render: keep (retry) — the person's Try again on a budget that could not be read; no write came before it.
  const retry = () => startRetry(() => router.refresh());

  const targetCell = targetUnread ? (
    <div className={`${styles.v} ${styles.vUnread}`} role="alert" data-budget-target-unread="">
      {COULD_NOT_READ}{' '}
      <button type="button" className={styles.go} onClick={retry} disabled={retrying} data-budget-retry="">
        Try again
      </button>
    </div>
  ) : !canEdit ? (
    <div className={`${styles.v} ${styles.num}`}>
      {targetPhp === null ? <span className={styles.vUnread}>Not set yet</span> : <Peso value={targetPhp} id="budget-target" />}
    </div>
  ) : targetPhp === null && !editing && !unsent ? (
    <div className={styles.v}>
      <button type="button" className={styles.setTarget} onClick={() => setEditing(true)} data-budget-set-target="">
        Set a target <Pencil className="h-4 w-4" aria-hidden />
      </button>
    </div>
  ) : (
    <>
      <div className={`${styles.v} ${styles.target}`}>
        <span className={styles.pencil} aria-hidden="true">
          ₱
        </span>
        <input
          ref={inputRef}
          className={styles.num}
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          aria-label="Target"
          /* 💱 Commas as typed; whole pesos only is said as it is left (`readTarget`) — the one money keeper (`keepPesoTyping`). */
          onInput={(e) => void keepPesoTyping(e.currentTarget, e.nativeEvent)}
          value={text}
          onFocus={() => {
            focused.current = true;
            setEditing(true);
          }}
          onBlur={() => {
            focused.current = false;
            if (!asking) commit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              revert();
            }
          }}
          // Typing only changes the field. It never saves (answer 3).
          onChange={(e) => {
            setText(e.target.value);
            setFlash(null);
          }}
          data-budget-target-input=""
        />
      </div>
      {asking ? (
        <div className={styles.ask} role="alertdialog" aria-label="Remove the target?" data-budget-target-ask="">
          <span>Remove the target?</span>
          <ActionButton
            tone="danger"
            icon={Trash2}
            label="Remove"
            onClick={() => {
              setAsking(false);
              setEditing(false);
              void save(null);
            }}
          />
          <ActionButton tone="neutral" icon={Undo2} label="Keep it" onClick={revert} />
        </div>
      ) : null}
    </>
  );

  const unreadLine = (
    <BudgetLegendRight wine partial>
      Part of your budget couldn&rsquo;t be read, so the totals are not shown.{' '}
      <button type="button" className={styles.go} onClick={retry} disabled={retrying} data-budget-retry="">
        Try again
      </button>
    </BudgetLegendRight>
  );

  return (
    <BudgetFigures
      label="Budget summary"
      tour="budget-summary"
      columns={4}
      marks={{ 'data-budget-summary': '' }}
      cells={[
        {
          key: 'target',
          label: (
            <>
              <InfoTip label="Target" align="start">
                What you plan to spend in all. It is the same number your Suppliers page measures against.
                {canEdit ? ' Press the number to change it; Enter or pressing away keeps it, Esc puts it back.' : ''}
                {targetNote}
              </InfoTip>
              <span
                className={styles.saved}
                data-on={flash !== null}
                data-tone={flash === 'bad' ? 'bad' : 'ok'}
                role="status"
                aria-live="polite"
              >
                {/* Empty until there is something to say: a live region holding the word would announce it on load. */}
                {flash === 'bad' ? (why ?? 'not saved') : flash === 'saved' ? 'saved' : ''}
              </span>
            </>
          ),
          body: targetCell,
        },
        {
          key: 'agreed',
          label: (
            <InfoTip label="Agreed" align="start">
              Everything booked, bought or added below, at the price agreed.
            </InfoTip>
          ),
          value: shown(agreedPhp),
          id: 'budget-agreed',
        },
        {
          key: 'paid',
          label: (
            <InfoTip label="Paid" align="end">
              What you have paid your suppliers, what you bought on Setnayan, and what you paid toward your own expenses.
              A payment a supplier says never arrived is not counted.
            </InfoTip>
          ),
          value: shown(paidPhp),
          id: 'budget-paid',
          tone: 'ok',
          note:
            paidPhp !== null && overpaidPhp > 0 ? (
              <span data-budget-overpaid="">
                <Peso value={overpaidPhp} id="budget-overpaid" /> paid past what was agreed
              </span>
            ) : null,
        },
        {
          key: 'owed',
          label: 'Owed',
          value: shown(owedPhp),
          id: 'budget-owed',
          tone: 'wine',
          note:
            owedPhp !== null && notTrackedPhp > 0 ? (
              <span data-budget-not-tracked="">
                {PAYMENTS_NOT_TRACKED}: <Peso value={notTrackedPhp} id="budget-not-tracked" />
              </span>
            ) : null,
        },
      ]}
      meter={meter}
      swatches={['paid', 'agreed', 'target']}
      right={
        partial ? (
          unreadLine
        ) : suppliersClosed ? (
          <BudgetLegendRight partial>{SUPPLIERS_NOT_SHARED}</BudgetLegendRight>
        ) : left === null ? null : left >= 0 ? (
          <BudgetLegendRight>
            <Peso value={left} id="budget-left" /> left of target
          </BudgetLegendRight>
        ) : (
          <BudgetLegendRight wine>
            <Peso value={-left} id="budget-over-by" /> over target
          </BudgetLegendRight>
        )
      }
    />
  );
}
