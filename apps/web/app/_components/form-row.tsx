'use client';

import { keepPesoTyping } from '@/lib/peso-as-you-type';
import { pesosInField } from '@/lib/read-pesos';
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Check, ChevronDown, Pencil, X } from 'lucide-react';
import { OneOpenScope, useOneOpen } from '@/lib/one-open';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import type { PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-types';
import {
  amountWords,
  enterAdds,
  enterKeeps,
  exitMoves,
  keepAmountOutcome,
  keepOutcome,
  longAnswerMoves,
  longAnswerPlan,
  rowToTabTo,
  saveFailedWords,
  showsRequired,
  FORM_ROW_RULE,
  FORM_ROW_SUBLINE,
  type FieldExit,
  type KeepAnswer,
} from '@/lib/form-row';
import { Explain } from './explain';
import { tellTheForm } from '@/lib/tell-the-form';
import { SWITCH_BUTTON, SwitchTrack } from './switch-track';
import { ClearButton, clearTyped } from '@/components/clear-field';
import { formatCount } from '@/lib/format-number';

/**
 * FORM ROW — one fact to type or pick: its name on the left, its answer on the right, one thin line between rows
 * (`INTERACTION_RULES.md` § 9, kinds 6 and 10; approved gallery `prototypes/control_templates_2026-10-08.html`
 * § 6 Form row · § 10 Field — *"a field IS a Form row"*: there is no second look for typing).
 *
 * Owner, 2026-10-08: *"how each row is presented there and create a selector if needed"* · *"field follow form row
 * style"* · *"do you have a better approach for this? to make it consistent to the design?"* · *"cannot edit the
 * other. no more check just (X) tapping out is auto accept or pressing enter"* · *"highlighted text box are
 * required"* · *"if a text box has incomplete information or invalid. make it shake so they can find it easily"* ·
 * *"i want this to scroll so they see the whole content of the message. pause for 1 second then start from the
 * beginning again"* · *"should dropdown have a consistent width?"* · *"the collapse should also animate how the Row
 * Name returns"* · *"pill box not rounded edge"*.
 *
 * ── EVERY ANSWER IS THE SAME WHITE PILL ─────────────────────────────────────
 * …and one small accent mark at its right says what a tap does: a pencil = type (`TypedRow`) · an arrow = choose
 * (`ChosenRow`, the house `PickMenu`) · on/off is the one switch (`SwitchRow`, `SwitchTrack`) · an answer made of
 * parts opens them under it (`OpensRow`, the arrow again). The pills of one list
 * (`FormRows`) are ONE width, so their right edges and their marks line up and a pill never changes size when its
 * answer does: `short` (150 px) or `wide` (200 px) — a size per LIST, never one for the whole app.
 *
 * ── TYPING (`TypedRow`) ─────────────────────────────────────────────────────
 *   · a tap opens the field ACROSS THE WHOLE ROW: the row keeps its height, its name steps aside and becomes the
 *     field's placeholder;
 *   · the open field carries ONLY ✕. Tapping anywhere outside it — another row included, which then opens — or
 *     Enter KEEPS; ✕ or Esc leaves it as it was (`lib/form-row.ts` `keepOutcome`);
 *   · ONE row is open at a time;
 *   · ⇥ Tab / Shift+Tab keeps the field exactly as Enter does and — on a screen that walks its rows as one order
 *     (`FORM_TAB_SCOPE`, the guest card's form) — opens the next row (the one before) with its words selected; a
 *     dropdown, a switch or chips take the focus shut and Tab goes on from them. A keep that did not land, a wrong or
 *     an unfinished answer stays on its row and says so. A phone's "next" key (its Enter) goes on the same way;
 *   · closing is animated too: the field folds back to the right, the name slides back in from the left — the keep does NOT wait
 *     for it: it happens at the moment the field is left (`end`), the fold only shows it;
 *   · after a save lands the pencil shows a tick for a moment (no "Saved" word in the row);
 *   · a long message opens a taller box with large rounded corners under its name — the ✕ on the name's line, at
 *     the right, so it stays in view above the keyboard (Enter is a new line there);
 *   · an amount keeps its ₱;
 *   · an answer too long for its pill scrolls slowly to its end, rests one second, returns and repeats — its own
 *     strip moved with `transform`, only while on screen, stopped while the row is edited, still under "reduce
 *     motion" (the "…" stays).
 *
 * ── STATES ──────────────────────────────────────────────────────────────────
 *   · REQUIRED = the accent highlight and the word "Required" beside the name, both gone once it is filled;
 *   · RED is only for something WRONG, said in plain words under the row; what was typed stays in the pill and is
 *     NOT sent;
 *   · a wrong or unfinished answer SHAKES once and the screen moves to it (`nudgeFormRows` does the same for a
 *     screen's main button);
 *   · a save that did not land says so under the row with Try again — never a tick.
 *
 * Neutral: nothing here knows the Maker or any one screen (a row is told what keeping MEANS — `onKeep`), and no
 * accent colour is written here (`sn-accent` only).
 */

/* ── the list ──────────────────────────────────────────────────────────── */

/** The pill's width in a list — one of a few standard sizes (owner: "should dropdown have a consistent width?"). */
export const FORM_PILL_WIDTH = { narrow: 'w-[120px]', short: 'w-[150px]', wide: 'w-[200px]', auto: 'w-auto !max-w-[72%]' } as const;
export type FormPillWidth = keyof typeof FORM_PILL_WIDTH;

/** The white pill an answer wears (the dropdown button's own shape: a full pill, 40 px, the mark pinned right). In dark mode it
 *  is the approved card colour (`dark:bg-raised`, the template's `--surf` #232019) — white stayed white there under light ink,
 *  and the page's own ground (`bg-cream`, #6492) read as a hole in a card. It presses at 44 (`sn-hit`). */
export const FORM_PILL_CLASS =
  'sn-row-pill sn-press sn-press-ring sn-hit inline-flex h-10 min-h-10 min-w-0 shrink items-center justify-between gap-1.5 rounded-full border bg-white pl-3.5 pr-2.5 text-left dark:bg-raised text-[14px] font-medium text-ink transition-colors duration-sn-control ease-sn';
/** The same pill on the house dropdown (`PickMenu` keeps its own button; these lay the row's look over it). */
export const FORM_PICK_CLASS = '!h-10 !min-h-10 min-w-0 shrink justify-between !gap-1.5 border border-ink/15 !bg-white dark:!bg-raised !pl-3.5 !pr-2.5 !text-[14px] !font-medium';
/** The small mark at a pill's right. */
const MARK = 'h-4 w-4 flex-none';
/** The clear ✕'s disc inside an open field: the house disc (`ClearButton`), a pencil's step larger. */
export const FORM_ROW_CLEAR_DISC = 'grid h-7 w-7 flex-none place-items-center rounded-full bg-ink/[0.08] text-ink/70';

type Rows = {
  width: FormPillWidth;
  /** The row whose field is open — one at a time. */
  open: string | null;
  setOpen: (id: string | null) => void;
};
const RowsContext = createContext<Rows | null>(null);

/**
 * 🔒 EVERY ROW READ-ONLY (a booked card, final check B7): set once around a form, and every `TypedRow` inside it — the
 * card's own and its sub-editors' — draws its answer as plain words with no pencil, whatever it was passed. Default
 * false: every form as shipped.
 */
export const FormRowsReadOnly = createContext(false);

/**
 * A list of rows: its pills share ONE width, and one of its fields is open at a time.
 * (Rows drawn outside a list still work — each keeps its own state and takes the `wide` pill.)
 */
export function FormRows({
  width = 'wide',
  children,
  data,
  attrs,
  className = '',
}: {
  width?: FormPillWidth;
  children: ReactNode;
  data?: string;
  /** The screen's own `data-*` hooks on the list. */
  attrs?: Readonly<Record<`data-${string}`, string>>;
  className?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const value = useMemo(() => ({ width, open, setOpen }), [width, open]);
  return (
    <RowsContext.Provider value={value}>
      <div {...attrs} data-form-rows={data ?? ''} data-form-pill-width={width} className={`flex flex-col ${className}`}>
        {children}
      </div>
    </RowsContext.Provider>
  );
}

/**
 * 🪟 ROWS INSIDE A POP-UP (owner 8 Dec 2026, on the guests' Show & sort: *"this pop up is not simplified?"*; the controller's
 * look rule 1: ONE explanation per row inside a pop-up). Set once by the sheet that holds the rows (`ShowSortSheet`); a row
 * with an ⓘ then draws its name + ⓘ only — the grey line under the name said the same thing twice. A row with no ⓘ keeps
 * its line (it is the only explanation). Default false: every full page as shipped.
 * 🔒 app/_components/a-row-in-a-pop-up-explains-once.test.ts
 */
export const FormRowsInSheet = createContext(false);

/** The grey line a row draws under its name: none inside a pop-up when the row has its ⓘ (`FormRowsInSheet`). */
export function useRowLine(line: ReactNode, about: FormRowAbout | null | undefined): ReactNode {
  return useContext(FormRowsInSheet) && about ? null : line;
}

/** The list's one-open-at-a-time, for a row drawn in its own file (`form-row-line.tsx`) — null outside a list. */
export function useRowsOpen(): { open: string | null; setOpen: (id: string | null) => void } | null {
  return useContext(RowsContext);
}

/** The width every pill of the list this row sits in wears — for a row drawn in its own file (`form-row-date.tsx`). */
export function usePillWidth(): string {
  return FORM_PILL_WIDTH[useContext(RowsContext)?.width ?? 'wide'];
}

/* ── the row ───────────────────────────────────────────────────────────── */

/** A row's ⓘ: the popup's heading and its words. */
export type FormRowAbout = { title?: string; words: ReactNode };

/** The row's band and its line — ONE arrangement for a typed, a chosen, a switched and a shown answer. */
export const FORM_ROW_BAND = `${FORM_ROW_RULE} first:border-t-0`;
export const FORM_ROW_LINE = 'flex min-h-[52px] items-center gap-2.5';

/** The name on the left, with "Required" under it while it is still needed, and its ⓘ beside it.
 *  `min-w-min`: on a narrow row the pill gives way, never the name — a word squeezed under its own width ran over its ⓘ. */
function RowName({
  name,
  about,
  needed,
  nameId,
  mark,
  line,
  trail,
}: {
  name: string;
  about?: FormRowAbout | null;
  needed?: boolean;
  nameId?: string;
  mark?: ReactNode;
  line?: ReactNode;
  /** Something small at the right end of the name's line (a boxed field's n/max, `countsAt="name"`). */
  trail?: ReactNode;
}) {
  return (
    <span data-form-row-name="" className="sn-row-name flex min-w-min flex-1 items-center">
      <span className="min-w-0">
        <span id={nameId} className="block text-[15px] font-medium leading-tight text-ink">
          {name}
          {mark ? (
            <span data-form-row-name-mark="" className="ml-1.5 inline-flex align-middle">
              {mark}
            </span>
          ) : null}
        </span>
        {needed ? (
          <small data-form-row-required="" className="block text-[11px] font-bold leading-tight text-sn-accent">
            Required
          </small>
        ) : null}
        {line ? (
          <small data-form-row-line="" className={`mt-0.5 block ${FORM_ROW_SUBLINE}`}>
            {line}
          </small>
        ) : null}
      </span>
      {about ? (
        <Explain title={about.title ?? name} className="-my-1">
          {about.words}
        </Explain>
      ) : null}
      {trail ? <span className="ml-auto pl-2">{trail}</span> : null}
    </span>
  );
}

/** One line under a row for something that is WRONG — red, plain words. */
export function RowProblem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" data-form-row-problem="" className="-mt-1 pb-2.5 pl-0.5 text-[12.5px] font-semibold text-danger-700">
      {children}
    </p>
  );
}

/**
 * The row, with any answer handed in on the right. Use `TypedRow` / `ChosenRow` / `SwitchRow` / `FactRow` unless the
 * answer is a control of the screen's own (its button keeps its own handler; it sits where the pill would).
 */
export function FormRow({
  name,
  about,
  mark,
  line,
  children,
  note,
  problem,
  below,
  data,
  attrs,
}: {
  name: string;
  about?: FormRowAbout | null;
  /** A small mark after the name — the Pro mark ◆ (gallery § 20: shown, never a lock). */
  mark?: ReactNode;
  /** One quiet line under the name, INSIDE the row (a list row's second line — what the action at the right does). */
  line?: ReactNode;
  /** The answer, on the right. */
  children?: ReactNode;
  /** One quiet line under the row. */
  note?: ReactNode;
  /** One red line under the row — something is wrong. */
  problem?: ReactNode;
  /** More of this row, under it (the screen's own). */
  below?: ReactNode;
  data?: string;
  attrs?: Readonly<Record<`data-${string}`, string>>;
}) {
  const shownLine = useRowLine(line, about);
  return (
    <div {...attrs} data-form-row={data ?? ''} className={FORM_ROW_BAND}>
      <div className={`${FORM_ROW_LINE}${shownLine ? ' py-2' : ''}`}>
        <RowName name={name} about={about} mark={mark} line={shownLine} />
        {children}
      </div>
      {note ? (
        <p data-form-row-note="" className="-mt-1 pb-2.5 pl-0.5 text-[12.5px] text-ink/55">
          {note}
        </p>
      ) : null}
      {problem ? <RowProblem>{problem}</RowProblem> : null}
      {below}
    </div>
  );
}

/* ── a long answer in its pill ─────────────────────────────────────────── */

/**
 * The pill's words. When they fit they are simply shown; when they do not they are cut with "…" and — on screen, the
 * row not being edited, motion allowed — ride their own strip to their end and back (`longAnswerPlan`).
 */
export function PillWords({ text, quiet }: { text: string; quiet: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const strip = useRef<HTMLSpanElement>(null);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    const el = box.current;
    const words = strip.current;
    if (!el || !words || typeof IntersectionObserver === 'undefined' || !words.animate) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let run: Animation | null = null;
    let onScreen = false;
    const stop = () => {
      run?.cancel();
      run = null;
      setMoving(false);
    };
    const start = () => {
      stop();
      if (!longAnswerMoves({ onScreen, editing: false, reducedMotion: still.matches })) return;
      /* The box's own overflow (an inline strip reports no width of its own). */
      const plan = longAnswerPlan(el.scrollWidth - el.clientWidth);
      if (!plan) return;
      setMoving(true);
      run = words.animate(
        plan.frames.map((f) => ({ transform: `translateX(${f.x}px)`, offset: f.offset })),
        { duration: plan.totalMs, iterations: Infinity, easing: 'linear' },
      );
    };
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) onScreen = e.intersectionRatio >= 0.6;
        start();
      },
      { threshold: [0, 0.6] },
    );
    io.observe(el);
    still.addEventListener?.('change', start);
    return () => {
      io.disconnect();
      still.removeEventListener?.('change', start);
      stop();
    };
  }, [text]);
  return (
    <span
      ref={box}
      data-form-row-words=""
      data-form-row-words-moving={moving ? '' : undefined}
      /* While the words travel the "…" would sit in the middle of them: the edge fades instead. */
      className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${moving ? '[mask-image:linear-gradient(90deg,black_calc(100%-16px),transparent)]' : 'text-ellipsis'} ${quiet ? 'font-normal text-ink/45' : ''}`}
    >
      {/* Its own strip: `transform` moves it; nothing here lays the row out again. */}
      <span ref={strip} className={moving ? 'inline-block will-change-transform' : undefined}>
        {text}
      </span>
    </span>
  );
}

/* ── ⇥ Tab goes to the next row ────────────────────────────────────────── */

/**
 * The attribute a screen puts on the box whose rows Tab walks as ONE order — the guest card's form (owner 2026-10-21:
 * *"pressing tab on keyboard should allow next row on the guest card?"*). Without it Tab only keeps, and the focus stays
 * on its row's pill.
 */
export const FORM_TAB_SCOPE = 'data-form-tab-scope';
const ROW = '[data-form-row]';
const PRESSABLE = 'button:not([disabled]),input:not([type="hidden"]):not([disabled]):not([tabindex="-1"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** A row's own keys — its answer's controls; not its name's ⓘ, not a row inside it, never a hidden input. */
function rowKeys(row: Element): HTMLElement[] {
  return [...row.querySelectorAll<HTMLElement>(PRESSABLE)].filter((el) => el.closest(ROW) === row && !el.closest('[data-form-row-name]'));
}

/** The row Tab goes to from `row` (`rowToTabTo`): a shut fold's rows (`inert`) and rows not drawn are skipped. */
export function tabRowFrom(row: Element | null, dir: 1 | -1): HTMLElement | null {
  const scope = row?.closest(`[${FORM_TAB_SCOPE}]`);
  if (!row || !scope) return null;
  const all = [...scope.querySelectorAll<HTMLElement>(ROW)];
  const at = all.indexOf(row as HTMLElement);
  const i = at < 0 ? null : rowToTabTo(all.map((r) => ({ reachable: !r.closest('[inert]') && r.getClientRects().length > 0, control: rowKeys(r).length > 0 })), at, dir);
  return i === null ? null : all[i]!;
}

/**
 * Go into `row`: a typed row opens straight into its field (the field selects its words) — inside the key's own press
 * (`flushSync`), so a phone's keyboard stays up; anything else (a dropdown, a switch, chips) takes the focus, shut, and
 * Tab goes on from it.
 */
function tabInto(row: HTMLElement, dir: 1 | -1): void {
  const keys = rowKeys(row);
  const typed = keys.find((el) => el.dataset.formRowPill === 'typed');
  if (typed) {
    flushSync(() => typed.click());
    return;
  }
  keys[dir === 1 ? 0 : keys.length - 1]?.focus();
  carryTab(row);
}

const carrying = new WeakSet<Element>();
/** Tab off a row's last key (Shift+Tab off its first) goes on into the next row — until the focus goes anywhere else (its own open list is still the row). */
function carryTab(row: HTMLElement): void {
  if (carrying.has(row)) return;
  carrying.add(row);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || row.querySelector('[aria-expanded="true"]')) return;
    const dir = e.shiftKey ? -1 : 1;
    const keys = rowKeys(row);
    const at = keys.indexOf(document.activeElement as HTMLElement);
    /* Between the row's own keys (chips) too — Safari's own Tab skips buttons. */
    if (at >= 0 && keys[at + dir]) {
      e.preventDefault();
      keys[at + dir]!.focus();
      return;
    }
    if (at < 0) return;
    const next = tabRowFrom(row, dir);
    stop();
    if (!next) return;
    e.preventDefault();
    tabInto(next, dir);
  };
  const onFocus = (e: FocusEvent) => {
    const t = e.target as Element;
    if (!row.contains(t) && !t.closest?.('[data-pick-side]')) stop();
  };
  /* A pick closes its list, and the focus that was in it falls to the page: it comes back to the row, so Tab goes on from here. */
  const onPick = () =>
    window.setTimeout(() => {
      if (carrying.has(row) && (!document.activeElement || document.activeElement === document.body)) rowKeys(row)[0]?.focus();
    });
  const stop = () => {
    carrying.delete(row);
    row.removeEventListener('keydown', onKey);
    row.removeEventListener('change', onPick);
    document.removeEventListener('focusin', onFocus);
  };
  row.addEventListener('keydown', onKey);
  row.addEventListener('change', onPick);
  document.addEventListener('focusin', onFocus);
}

/** 🔢 "n/max" inside a boxed field (`counts`). */
function FieldCount({ n, max }: { n: number; max: number }) {
  return (
    <span data-form-row-count="" aria-hidden className="flex-none text-[12px] tabular-nums text-ink/45">
      {formatCount(n)}/{formatCount(max)}
    </span>
  );
}

/* ── a typed answer ────────────────────────────────────────────────────── */

type Saving = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved' } | { kind: 'failed'; text: string; reason: string | null } | { kind: 'wrong'; words: string };

/** How long the tick stays in the pencil's place after a save lands. */
export const FORM_ROW_TICK_MS = 1600;


/**
 * A typed answer: the pill with a pencil; a tap opens the field across the row.
 * `onKeep` is told the kept words ONCE — it may answer `{ ok: false, error }` (or throw) when the save did not land.
 */
export function TypedRow({
  name,
  about,
  value,
  empty = 'Add',
  placeholder,
  long = false,
  maxLength = 240,
  amount = false,
  centavos = false,
  required = false,
  check = null,
  clean = null,
  onKeep,
  onType,
  onEnter,
  inputMode,
  autoCapitalize,
  autoComplete,
  data,
  attrs,
  pillAttrs,
  note,
  below,
  openAsk = 0,
  openNow = false,
  fieldName,
  boxed = false,
  counts = false,
  countsAt = 'box',
  readOnly = false,
}: {
  /**
   * 🔒 READ-ONLY (a booked card, final check B7 — drawing `final-check-area-5_2026-11-25.html` § B7): the answer as plain
   * words beside its name, from its START and cut with "…" at its end — no pill to press, no pencil, nothing that
   * moves. Absent → the row is exactly as it was.
   */
  readOnly?: boolean;
  /** 🔢 A `boxed` one-line field shows "n/max" inside its box, at rest and open (the chat Poll's question, #7489). */
  counts?: boolean;
  /** Where the n/max sits: inside the box (default), or right-aligned on the name's line, a long box too (the Papic
   *  "Write a challenge" drawing: "Title … 0/30", "Challenge … 0/90"). */
  countsAt?: 'box' | 'name';
  /**
   * Inside a `<form>`: the name this row's kept words are POSTED under (see `lib/tell-the-form.ts`). A hidden input carries them; keeping
   * them (tap out · Enter) tells the form once; an Undo's `sn-restore` puts them back on screen. Absent = posts nothing.
   */
  fieldName?: string;
  /** Bumped by the screen to open this row's field (a jump from elsewhere that lands ON this fact). 0 = never asked. */
  openAsk?: number;
  /** This row was put on screen BY a press ("Another name…", "Other place…"), so it opens as it arrives. A row that is
   *  simply part of a page never sets it: opening a page opens no field. */
  openNow?: boolean;
  /**
   * ✍ AN ANSWER SHOWN AS A BOX, AT REST TOO: its name ABOVE, and the words in a box under it — the same box the open field
   * is — instead of a pill beside a name squeezed into a narrow column. A tap opens the field, as the pill does.
   *   · `long` (the guest card's notes, owner-approved prototype `guest_card_groups_and_papic_2026-10-23.html`): a
   *     multi-line box;
   *   · one line (THE ONBOARDING STEP FIELD — Build 5 Lane P, owner 10 Nov: *"inconsistent design template on the
   *     onboarding. Like the text of the names"*; HOUSE_TEMPLATES T32, prototype `onboarding_every_step_2026-11-10`): a
   *     48 px box, radius 12, 14 px inner padding, 16 px text — the text never touches the edge. Open, the name stays
   *     above and the box keeps its shape with ONE ✕ inside it (it empties the box; Esc leaves it as it was); Enter keeps
   *     and goes on, as on every row.
   * Absent → the row is exactly as it was.
   */
  boxed?: boolean;
  name: string;
  about?: FormRowAbout | null;
  /** The answer as it stands ('' = none yet). For an amount: its plain number ("250000", "2500.50"). */
  value: string;
  /** What the pill says while there is no answer. */
  empty?: string;
  /** The open field's placeholder — the row's name unless given. */
  placeholder?: string;
  /** A message: a taller box with large rounded corners under its name; Enter is a new line. */
  long?: boolean;
  maxLength?: number;
  /** An amount: it keeps its ₱ and is shown with its commas. What does not read as one amount is refused in words, never cut. */
  amount?: boolean;
  /** With `amount`: what this row posts to holds centavos. Without it the row takes whole pesos and says so. */
  centavos?: boolean;
  required?: boolean;
  /** What is wrong with these words, in plain words — or null. */
  check?: ((text: string) => string | null) | null;
  /** The screen's own tidying of what was typed (a name's allowed letters) — what the pill then shows IS what is kept. */
  clean?: ((text: string) => string) | null;
  /** Keep these words (trimmed; an amount's plain number). */
  onKeep: (text: string) => KeepAnswer | Promise<KeepAnswer>;
  /**
   * The words AS THEY ARE TYPED in the open field — and, once when it closes, the words the row is left holding (the
   * kept ones, or what it held before on ✕). For a screen that shows the answer somewhere else while it is typed (a
   * live preview of the page). NEVER a save: keeping is `onKeep`, once.
   */
  onType?: (text: string) => void;
  /**
   * ⏎ OPT-IN — ENTER ALSO ADDS (a one-line ADD box: owner 1 Nov 2026, "ENTER STILL ADDS IN ONE-LINE ADD BOXES"). Enter keeps
   * the words as always, then hands them here, once (`enterAdds`); its keyboard key says "go" and never moves on to the next
   * row. Absent = Enter only keeps, as every other field.
   */
  onEnter?: (text: string) => void;
  inputMode?: 'text' | 'numeric' | 'tel' | 'email' | 'url';
  autoCapitalize?: 'off' | 'sentences' | 'words';
  /** The open field's autofill hint (`autoComplete`, e.g. "nickname" for a display name). Absent = none. */
  autoComplete?: string;
  data?: string;
  attrs?: Readonly<Record<`data-${string}`, string>>;
  /** The screen's own hooks on the pill (a door other code looks for). */
  pillAttrs?: Readonly<Record<`data-${string}`, string>>;
  /** One quiet line under the row. */
  note?: ReactNode;
  below?: ReactNode;
}) {
  const rows = useContext(RowsContext);
  const lockedByForm = useContext(FormRowsReadOnly);
  const asRead = readOnly || lockedByForm;
  const width = usePillWidth();
  const id = useId();
  const nameId = useId();
  const [mode, setMode] = useState<'shut' | 'open' | 'leaving'>('shut');
  /* What the pill shows — the kept words at once, before the save lands; it follows the screen when that changes. */
  const [shown, setShown] = useState(value);
  useEffect(() => setShown(value), [value]);
  const [state, setState] = useState<Saving>({ kind: 'idle' });
  /** Bumped when the field has folded away — the name and the pill slide back in. */
  const [back, setBack] = useState(0);
  const [shake, setShake] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const after = useRef<(() => void) | null>(null);
  const refocus = useRef(false);
  /* 📮 The hidden carrier (only with `fieldName`) and the Undo's way back onto the screen. */
  const carrier = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = carrier.current;
    if (!el) return;
    const reread = () => setShown(el.value);
    el.addEventListener('sn-restore', reread);
    return () => el.removeEventListener('sn-restore', reread);
  }, [fieldName]);

  const keepTypingHere = (e: { target: EventTarget; stopPropagation: () => void }) => {
    if (e.target !== carrier.current) e.stopPropagation();
  };

  /* 📱 Is there a row to go on to? Its field's keyboard then says "next" (decided as it opens). */
  const [onwards, setOnwards] = useState(false);
  const open = () => {
    if (mode !== 'shut' || asRead) return;
    setOnwards(tabRowFrom(root.current, 1) !== null);
    rows?.setOpen(id);
    setMode('open');
  };
  /* The screen asked for this field (never on mount: opening a page opens no field and writes nothing). */
  const asked = useRef(openAsk);
  useEffect(() => {
    if (openAsk === asked.current) return;
    asked.current = openAsk;
    if (asRead) return;
    setOnwards(tabRowFrom(root.current, 1) !== null);
    rows?.setOpen(id);
    setMode((m) => (m === 'shut' ? 'open' : m));
    // Only the ask itself opens it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAsk]);
  /* Before the paint, inside the press that drew this row, so a phone still raises its keyboard. */
  useLayoutEffect(() => {
    if (openNow) open();
    // Once, as it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /* One row open at a time: when another row of the list opens, this one keeps what it holds and closes (its field's
     own tap-out has usually done so already — `done` in the field makes the second ask a no-op). */
  const field = useRef<{ end: (exit: FieldExit) => void } | null>(null);
  const openElsewhere = rows !== null && rows.open !== null && rows.open !== id;
  useEffect(() => {
    if (openElsewhere && mode === 'open') field.current?.end('tap-out');
  }, [openElsewhere, mode]);

  /** Keep `text` — once. Answers whether it LANDED: at once when the keep answers at once, else when its promise settles. */
  const send = useCallback(
    (text: string): boolean | Promise<boolean> => {
      setState({ kind: 'saving' });
      let answer: KeepAnswer | Promise<KeepAnswer>;
      try {
        answer = onKeep(text);
      } catch {
        setState({ kind: 'failed', text, reason: null });
        return false;
      }
      /* 📮 Kept words reach the form ONCE, here (the carrier already holds them: it follows `shown`, set before this runs). */
      tellTheForm(carrier.current);
      const heard = (r: KeepAnswer): boolean => {
        if (r && r.ok === false) setState({ kind: 'failed', text, reason: r.error ?? null });
        else setState({ kind: 'saved' });
        return !(r && r.ok === false);
      };
      return typeof (answer as Promise<KeepAnswer> | null)?.then === 'function'
        ? (answer as Promise<KeepAnswer>).then(heard, () => {
            setState({ kind: 'failed', text, reason: null });
            return false;
          })
        : heard(answer as KeepAnswer);
    },
    [onKeep],
  );
  /* The tick is there for a moment, then the pencil is back. */
  useEffect(() => {
    if (state.kind !== 'saved') return;
    const t = window.setTimeout(() => setState((s) => (s.kind === 'saved' ? { kind: 'idle' } : s)), FORM_ROW_TICK_MS);
    return () => window.clearTimeout(t);
  }, [state.kind]);

  const end = (exit: FieldExit, typed: string) => {
    if (mode !== 'open') return;
    const out = amount
      ? keepAmountOutcome({ exit, typed, before: shown, centavos, required })
      : keepOutcome({ exit, typed: clean ? clean(typed) : typed, before: shown, long, required, check });
    /* What the row is left holding is said once (a preview drawn while typing ends on it). */
    onType?.(out.kind === 'send' || (out.kind === 'wrong' && !amount) ? out.text : shown);
    /* An amount left as it was is a right one again: an earlier "whole pesos only" no longer speaks of it. */
    if (amount && out.kind === 'as-it-was') setState((s) => (s.kind === 'wrong' ? { kind: 'idle' } : s));
    /* ⇥ Tab goes on only from a row that is FINE: nothing changed, or its keep landed. A wrong or unfinished answer, or a keep
       that was refused, keeps the focus here (`refocus`) and says so — it never moves on silently. */
    const step = exitMoves(exit);
    let fine: boolean | Promise<boolean> = out.kind === 'as-it-was';
    if (out.kind === 'send') {
      setShown(out.text);
      /* ⚡ KEPT AT THE MOMENT THE FIELD IS LEFT — not after the fold. The fold is a ~0.3 s animation; a write that waited for it left
         ~0.8 s after the tap-out, so a ✓ Apply pressed in that gap published before the words were drafted. The carrier (the
         `fieldName` path's hidden input) is set by hand first: React has not re-rendered it yet, and the form reads it when told. */
      if (carrier.current) carrier.current.value = out.text;
      after.current = null;
      fine = send(out.text);
    } else if (out.kind === 'wrong') {
      /* 💱 An amount that does not read as one is never held, shown or posted: the row keeps the amount it had and says why. */
      if (!amount) setShown(out.text);
      after.current = () => {
        setState({ kind: 'wrong', words: out.words });
        setShake((n) => n + 1);
      };
    } else if (out.kind === 'still-needed') {
      after.current = () => setShake((n) => n + 1);
    } else {
      after.current = null;
    }
    /* ⏎ An add box (`onEnter`): Enter, having kept, adds — once, with the words the row is left holding. */
    const adds = onEnter ? enterAdds(exit, out, shown) : null;
    if (adds !== null) onEnter?.(adds);
    /* Enter, Esc and Tab came from the keyboard: the focus goes back to the pill (Tab then moves it on). A tap went where the finger did. */
    refocus.current = exit === 'enter' || exit === 'escape' || step !== 0;
    if (rows?.open === id) rows.setOpen(null);
    const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) closed();
    else setMode('leaving');
    if (step === 0) return;
    const go = (landed: boolean) => {
      const next = landed ? tabRowFrom(root.current, step) : null;
      if (!next) return;
      refocus.current = false;
      tabInto(next, step);
    };
    if (typeof fine === 'boolean') go(fine);
    else void fine.then(go);
  };
  /** The field has folded away: the row is itself again, and what keeping meant happens now. */
  const closed = () => {
    setMode('shut');
    setBack((n) => n + 1);
    const then = after.current;
    after.current = null;
    then?.();
  };
  /* The fold-away is an animation; if it never reports its end (a hidden tab), the row still closes. */
  useEffect(() => {
    if (mode !== 'leaving') return;
    const t = window.setTimeout(closed, 420);
    return () => window.clearTimeout(t);
    // `closed` reads only refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  useEffect(() => {
    if (back === 0 || !refocus.current) return;
    refocus.current = false;
    pill.current?.focus({ preventScroll: true });
  }, [back]);
  /* A wrong or unfinished answer shakes ONCE, and the screen moves to it. */
  useEffect(() => {
    if (shake === 0) return;
    const el = pill.current;
    if (!el) return;
    shakeIntoView(el);
  }, [shake]);

  const needed = showsRequired(required, shown) && mode === 'shut';
  const words = amount ? amountWords(shown) : shown;
  const wrong = state.kind === 'wrong';
  const failed = state.kind === 'failed';
  const editing = mode !== 'shut';
  const nameCount = counts && countsAt === 'name' ? <FieldCount n={words.length} max={maxLength} /> : null;
  return (
    <div
      {...attrs}
      ref={root}
      data-form-row={data ?? ''}
      data-form-row-kind="typed"
      data-form-row-editing={editing ? '' : undefined}
      data-form-row-needs={needed ? 'answer' : wrong ? 'fix' : undefined}
      data-form-row-state={state.kind}
      className={FORM_ROW_BAND}
      /* 📮 With a `fieldName` the form hears this row ONCE, from the keep. What is typed in the open field has no name and is not the
         answer yet — its keystrokes stay in the row (only the carrier's own events pass), so a pause mid-word writes nothing. */
      onInput={fieldName ? keepTypingHere : undefined}
      onChange={fieldName ? keepTypingHere : undefined}
    >
      {editing ? (
        <FormRowField
          handle={field}
          key="field"
          name={name}
          nameId={nameId}
          start={amount ? pesosInField(shown) : shown}
          placeholder={placeholder ?? name}
          long={long}
          maxLength={maxLength}
          mark={amount ? '₱' : null}
          inputMode={amount ? (centavos ? 'decimal' : 'numeric') : inputMode}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          boxed={boxed}
          counts={counts}
          countsAt={countsAt}
          entersAdd={Boolean(onEnter)}
          leaving={mode === 'leaving'}
          onwards={onwards}
          onType={onType}
          onEnd={end}
          onGone={closed}
        />
      ) : asRead && long ? (
        // A long answer (a description) read-only: its words under its name, a few lines, nothing to press.
        <div className="flex flex-col gap-1.5 pb-3 pt-2.5" data-form-row-readonly="long">
          <RowName name={name} about={about} needed={false} nameId={nameId} />
          <span {...pillAttrs} data-form-row-words="" className={`line-clamp-4 whitespace-pre-wrap break-words text-sn-lg ${words ? 'text-ink' : 'text-ink/45'}`}>
            {words || empty}
          </span>
        </div>
      ) : asRead ? (
        <div className={FORM_ROW_LINE} data-form-row-readonly="">
          <RowName name={name} about={about} needed={false} nameId={nameId} />
          <span {...pillAttrs} data-form-row-words="" className={`min-w-0 truncate text-right ${words ? 'text-ink' : 'text-ink/45'}`}>
            {words || empty}
          </span>
        </div>
      ) : boxed && !long ? (
        <div key={`box-${back}`} data-form-row-back={back > 0 ? '' : undefined} data-form-row-boxed="line" className="flex flex-col gap-[5px] pb-3 pt-2.5">
          <RowName name={name} about={about} needed={needed} nameId={nameId} trail={nameCount} />
          <button
            className={`sn-press sn-press-ring flex h-12 w-full min-w-0 items-center gap-2 rounded-xl border bg-white px-[14px] text-left text-[16px] dark:bg-raised ${
              wrong || failed ? 'border-danger-700' : needed ? 'border-sn-accent ring-[3px] ring-sn-accent/15' : 'border-ink/15'
            }`}
            ref={pill}
            type="button"
            {...pillAttrs}
            data-form-row-pill="typed"
            aria-label={`${name}: ${words || 'not set yet'}. Tap to change`}
            aria-busy={state.kind === 'saving' || undefined}
            onClick={open}
          >
            <span data-form-row-words="" className={`min-w-0 flex-1 truncate ${words ? 'text-ink' : 'text-ink/45'}`}>
              {words || placeholder || empty}
            </span>
            {counts && countsAt === 'box' ? <FieldCount n={words.length} max={maxLength} /> : null}
            {state.kind === 'saved' ? <Check aria-hidden data-form-row-mark="tick" className={`${MARK} text-success-700`} strokeWidth={2.6} /> : null}
          </button>
        </div>
      ) : long && boxed ? (
        <div key={`box-${back}`} data-form-row-back={back > 0 ? '' : undefined} data-form-row-boxed="" className="flex flex-col gap-2 pb-3 pt-2.5">
          <RowName name={name} about={about} needed={needed} nameId={nameId} trail={nameCount} />
          <button
            className={`sn-press sn-press-ring min-h-[76px] w-full rounded-2xl border bg-white px-[18px] py-3 text-left text-[15px] leading-snug dark:bg-raised ${
              wrong || failed ? 'border-danger-700' : needed ? 'border-sn-accent ring-[3px] ring-sn-accent/15' : 'border-ink/15'
            }`}
            ref={pill}
            type="button"
            {...pillAttrs}
            data-form-row-pill="typed"
            aria-label={`${name}: ${words || 'not set yet'}. Tap to change`}
            aria-busy={state.kind === 'saving' || undefined}
            onClick={open}
          >
            <span data-form-row-words="" className={`line-clamp-4 whitespace-pre-wrap break-words ${words ? 'text-ink' : 'text-ink/45'}`}>
              {words || placeholder || empty}
            </span>
          </button>
        </div>
      ) : (
        <div key={`line-${back}`} data-form-row-back={back > 0 ? '' : undefined} className={FORM_ROW_LINE}>
          <RowName name={name} about={about} needed={needed} nameId={nameId} />
          <button
            ref={pill}
            type="button"
            {...pillAttrs}
            data-form-row-pill="typed"
            aria-label={`${name}: ${words || 'not set yet'}. Tap to change`}
            aria-busy={state.kind === 'saving' || undefined}
            onClick={open}
            className={`${FORM_PILL_CLASS} ${width} ${
              wrong || failed
                ? 'border-danger-700'
                : needed
                  ? 'border-sn-accent ring-[3px] ring-sn-accent/15'
                  : 'border-ink/15'
            }`}
          >
            <PillWords text={words || empty} quiet={!words} />
            {state.kind === 'saved' ? (
              <Check aria-hidden data-form-row-mark="tick" className={`${MARK} text-success-700`} strokeWidth={2.6} />
            ) : (
              <Pencil aria-hidden data-form-row-mark="pencil" className={`${MARK} ${wrong || failed ? 'text-danger-700' : 'text-sn-accent'}`} strokeWidth={2} />
            )}
          </button>
        </div>
      )}
      {!editing && note ? (
        <p data-form-row-note="" className="-mt-1 pb-2.5 pl-0.5 text-[12.5px] text-ink/55">
          {note}
        </p>
      ) : null}
      {!editing && wrong ? <RowProblem>{state.words}</RowProblem> : null}
      {!editing && failed ? (
        <p role="alert" data-form-row-unsaved="" className="-mt-1 flex flex-wrap items-center gap-x-2 pb-2.5 pl-0.5 text-[12.5px] font-semibold text-danger-700">
          <span>{saveFailedWords(name, state.reason)}</span>
          <button type="button" data-form-row-retry="" onClick={() => send(state.text)} className="sn-press inline-flex min-h-11 items-center underline">
            Try again
          </button>
        </p>
      ) : null}
      {below}
      {fieldName ? <input ref={carrier} type="hidden" name={fieldName} value={shown} data-form-pick="" /> : null}
    </div>
  );
}

/** The open field: across the whole row (a long one under its name), and ONE round ✕ — no ✓. (Exported so its test can draw it open.) */
export function FormRowField({
  handle,
  name,
  nameId,
  start,
  placeholder,
  long,
  maxLength,
  mark,
  inputMode,
  autoCapitalize,
  autoComplete,
  boxed = false,
  counts = false,
  countsAt = 'box',
  entersAdd = false,
  leaving,
  onwards = false,
  onType,
  onEnd,
  onGone,
}: {
  /** ⇥ There is a row to go on to: the keyboard's Enter says "next", and on a phone it goes on the way Tab does. */
  onwards?: boolean;
  /** Told the words as they are typed (the row's `onType`). */
  onType?: (text: string) => void;
  /** How the row asks this field to end (another row of the list opened). */
  handle: React.RefObject<{ end: (exit: FieldExit) => void } | null>;
  name: string;
  nameId: string;
  start: string;
  placeholder: string;
  long: boolean;
  maxLength: number;
  mark: string | null;
  inputMode?: 'text' | 'numeric' | 'decimal' | 'tel' | 'email' | 'url';
  autoCapitalize?: 'off' | 'sentences' | 'words';
  autoComplete?: string;
  /** ⏎ An add box (the row's `onEnter`): Enter is "go" — it keeps and adds, and never moves on to the next row. */
  entersAdd?: boolean;
  /** The row's `boxed` one-line look (the onboarding step field): name above, a 48 px box, one ✕ inside. */
  boxed?: boolean;
  /** 🔢 Show "n/max" inside the box (the row's `counts`). */
  counts?: boolean;
  countsAt?: 'box' | 'name';
  leaving: boolean;
  onEnd: (exit: FieldExit, typed: string) => void;
  onGone: () => void;
}) {
  const [text, setTextNow] = useState(start);
  const typed = useRef(start);
  typed.current = text;
  const setText = (next: string) => {
    setTextNow(next);
    onType?.(next);
  };
  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  /* Decided once: a ✕ must not ALSO be read as the tap-out that follows it. */
  const done = useRef(false);
  const end = (exit: FieldExit) => {
    if (done.current) return;
    done.current = true;
    onEnd(exit, typed.current);
  };
  const endRef = useRef(end);
  endRef.current = end;
  useLayoutEffect(() => {
    handle.current = { end: (exit) => endRef.current(exit) };
    return () => {
      handle.current = null;
    };
  }, [handle]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (long) el.setSelectionRange(el.value.length, el.value.length);
    else el.select();
    /* The whole field — its ✕ too — is brought into view, above the keyboard. */
    wrap.current?.scrollIntoView({ block: 'nearest' });
    /* Tapping anywhere outside it keeps it (a phone does not always blur a field for a tap on bare page). */
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) endRef.current('tap-out');
    };
    document.addEventListener('pointerdown', onDown, true);
    /* A save of the row before landing resets the form (React 19 resets it after its action): Safari then drops the selection
       of this open field, so the words a Tab selected would be typed after instead of replaced. The field keeps both. */
    const onReset = () => {
      if (document.activeElement !== el) return;
      const [a, b] = [el.selectionStart ?? 0, el.selectionEnd ?? 0];
      window.setTimeout(() => {
        el.value = typed.current;
        el.setSelectionRange(a, b);
      });
    };
    el.form?.addEventListener('reset', onReset);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      el.form?.removeEventListener('reset', onReset);
    };
    // Once, when the field opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const shared = {
    ref: box,
    value: text,
    maxLength,
    placeholder,
    'aria-labelledby': nameId,
    'data-form-row-input': '',
    autoCapitalize,
    autoComplete,
    onBlur: () => end('tap-out'),
    className: 'min-w-0 flex-1 border-0 bg-transparent p-0 text-[16px] text-ink outline-none placeholder:text-ink/40',
  } as const;
  const x = (
    <button
      type="button"
      aria-label="Leave it as it was"
      data-form-row-leave=""
      /* Before the field's blur: ✕ is "as it was", never the tap-out that keeps. */
      onPointerDown={(e) => {
        e.preventDefault();
        end('x');
      }}
      onClick={() => end('x')}
      className="sn-press flex h-11 w-11 flex-none items-center justify-center rounded-full border border-ink/15 bg-ink/[0.06] text-ink/70"
    >
      <X aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.4} />
    </button>
  );
  const onKeys = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      /* ⇥ Keeps as Enter does, then the row moves on (the browser's own Tab would land on the ✕ that is folding away). */
      e.preventDefault();
      end(e.shiftKey ? 'tab-back' : 'tab');
    } else if (e.key === 'Enter' && enterKeeps(long)) {
      e.preventDefault();
      /* 📱 A phone's "next" key IS its Enter: it goes on, as Tab does. A computer's Enter keeps and stays. An add box's Enter
         is always Enter — it adds (`entersAdd`). */
      end(!entersAdd && onwards && window.matchMedia('(pointer: coarse)').matches ? 'tab' : 'enter');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      end('escape');
    }
  };
  /* The ✕ that empties the box: while it holds words, on a line of words — never an amount or a number. */
  const clears = !long && !mark && text !== '' && inputMode !== 'numeric';
  const gone = (e: React.AnimationEvent) => {
    if (leaving && e.target === e.currentTarget) onGone();
  };
  if (long) {
    return (
      <div ref={wrap} data-form-row-field="long" data-leaving={leaving ? '' : undefined} onAnimationEnd={gone} className="sn-row-field flex flex-col gap-2 pb-3 pt-2.5">
        {/* Its name on the left, the ✕ at the right of the SAME line — where every other row has it, and above the
            box, so it stays on screen with the keyboard up (controller, 2026-10-08). */}
        <span className="flex items-center justify-between gap-2">
          <span id={nameId} className="min-w-0 text-[12px] font-bold text-sn-accent">
            {name}
          </span>
          {counts && countsAt === 'name' ? <span className="ml-auto">{<FieldCount n={text.length} max={maxLength} />}</span> : null}
          {x}
        </span>
        {/* The box IS the field: a message cannot be a pill, so it wears the large corner. */}
        <textarea
          {...shared}
          className="min-h-[88px] w-full resize-none rounded-2xl border border-sn-accent bg-white px-[18px] py-3 dark:bg-raised text-[16px] leading-snug text-ink outline-none ring-[3px] ring-sn-accent/15 placeholder:text-ink/40"
          rows={3}
          enterKeyHint="enter"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeys}
        />
      </div>
    );
  }
  /* The one-line field — ONE element, drawn by the plain line and by the boxed one alike (it tells every change, `setText`). */
  const lineField = (
    <input
      {...shared}
      inputMode={inputMode}
      enterKeyHint={entersAdd ? 'go' : onwards ? 'next' : 'done'}
      /* 💱 AN AMOUNT GETS ITS COMMAS AS IT IS TYPED (owner 2026-10-30: "cannot place commas because it only shows
         number pad"). `onInput` runs before React's `onChange` reads the field, so the words the row is told are
         already "100,000"; the caret stays after the digit just typed. */
      onInput={mark ? (e) => void keepPesoTyping(e.currentTarget, e.nativeEvent) : undefined}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={onKeys}
    />
  );
  if (boxed) {
    /* 📐 THE ONBOARDING STEP FIELD, OPEN (T32): the name stays above, the box keeps the resting box's shape, and there is
       ONE ✕ — inside, emptying the box (Step 0 row 35: "two outlines and two ✕ drawn over each other"). Esc leaves it as it
       was; Enter and a tap-out keep it. */
    return (
      <div ref={wrap} data-form-row-field="boxed" data-leaving={leaving ? '' : undefined} onAnimationEnd={gone} className="sn-row-field flex flex-col gap-[5px] pb-3 pt-2.5">
        <span className="flex items-baseline justify-between gap-2">
          <span id={nameId} className="text-[15px] font-medium leading-tight text-ink">
            {name}
          </span>
          {counts && countsAt === 'name' ? <FieldCount n={text.length} max={maxLength} /> : null}
        </span>
        <span
          data-form-row-box=""
          className={`flex h-12 w-full min-w-0 items-center gap-1.5 rounded-xl border border-sn-accent bg-white pl-[14px] ${clears ? 'pr-1.5' : 'pr-[14px]'} dark:bg-raised ring-[3px] ring-sn-accent/15`} // no-card-ok: the open text field's own frame (its <input> sits inside with the ✕) — a control, never a container
        >
          {lineField}
          {counts && countsAt === 'box' ? <FieldCount n={text.length} max={maxLength} /> : null}
          {clears ? (
            <ClearButton
              label={`Clear ${name}`}
              data-form-row-clear=""
              className="sn-press sn-hit flex h-full w-11 flex-none items-center justify-end bg-transparent p-0"
              discClassName={FORM_ROW_CLEAR_DISC}
              onClear={() => {
                if (box.current) clearTyped(box.current);
              }}
            />
          ) : null}
        </span>
      </div>
    );
  }
  return (
    <div ref={wrap} data-form-row-field="line" data-leaving={leaving ? '' : undefined} onAnimationEnd={gone} className={`sn-row-field ${FORM_ROW_LINE}`}>
      {/* The row's name is still its name — said to a screen reader, and shown as the field's placeholder. */}
      <span id={nameId} className="sr-only">
        {name}
      </span>
      {/* ✕ INSIDE THE BOX EMPTIES IT (owner 1 Nov: "the x inside the box to clear it"). The template draws the shared
          `ClearButton` itself, as the pill's last item, so it is centred on the pill and stands exactly where a resting
          row's pencil stands: the pill's own right padding (`pr-2.5`, `FORM_PILL_CLASS`) is its right inset. (The app-wide
          ✕, `GlobalClearField`, steps aside for a box that draws its own — it drew this one low on an iPhone, measured
          against the input's own line box instead of the pill.) Not on an amount or a number: a number is corrected,
          not emptied (`components/clear-field.tsx`). 🔒 the-field-clear-sits-where-the-pencil-does.test.ts */}
      <span
        data-form-row-box=""
        className={`flex h-11 min-w-0 flex-1 items-center gap-1.5 rounded-full border border-sn-accent bg-white pl-[18px] ${
          clears ? 'pr-2.5' : 'pr-[18px]'
        } dark:bg-raised ring-[3px] ring-sn-accent/15`}
      >
        {mark ? (
          <span aria-hidden data-form-row-amount-mark="" className="flex-none font-semibold text-ink/45">
            {mark}
          </span>
        ) : null}
        {lineField}
        {clears ? (
          <ClearButton
            label={`Clear ${name}`}
            data-form-row-clear=""
            className="sn-press sn-hit flex h-full w-11 flex-none items-center justify-end bg-transparent p-0"
            discClassName={FORM_ROW_CLEAR_DISC}
            onClear={() => {
              if (box.current) clearTyped(box.current);
            }}
          />
        ) : null}
      </span>
      {x}
    </div>
  );
}

/* ── a chosen answer ───────────────────────────────────────────────────── */

/** A chosen answer: the same pill with an arrow — the house dropdown (`PickMenu`: a sheet on a phone, a list under its button on a computer). */
export function ChosenRow({
  name,
  about,
  mark,
  line,
  label,
  value,
  options,
  onPick,
  buttonText,
  dataAttr,
  note,
  problem,
  below,
  data,
  attrs,
  picked,
  doneNote,
  head,
  opensUp,
}: {
  /** ✓ A dropdown with checkmarks (`PickMenu`'s `picked` / `doneNote` / `head`) — the guests' Wear ▾ (2026-10-21). */
  picked?: readonly string[];
  doneNote?: string;
  head?: ReactNode;
  /** ⬆ The list opens above the button when it fits (a dropdown in a phone sheet — admin reorg v10). */
  opensUp?: boolean;
  name: string;
  about?: FormRowAbout | null;
  /** A small mark after the name (the Pro mark ◆). */
  mark?: ReactNode;
  /** One quiet line under the name, inside the row (what the choices are — Prints' piece sizes). */
  line?: ReactNode;
  /** More of this row, under it (the screen's own — a quiet action that belongs to the pick). */
  below?: ReactNode;
  /** The dropdown's own name (its sheet's title) — the row's name unless given. */
  label?: string;
  value: string | null;
  options: readonly PickOption[];
  onPick: (key: string) => void;
  /** What the pill says, when it is not the picked option's own label. */
  buttonText?: string;
  dataAttr?: string;
  note?: ReactNode;
  problem?: ReactNode;
  data?: string;
  attrs?: Readonly<Record<`data-${string}`, string>>;
}) {
  const width = usePillWidth();
  return (
    <FormRow name={name} about={about} mark={mark} line={line} note={note} problem={problem} below={below} data={data} attrs={{ ...attrs, 'data-form-row-kind': 'chosen' }}>
      <PickMenu label={label ?? name} value={value} options={options} onPick={onPick} buttonText={buttonText} dataAttr={dataAttr} className={`${FORM_PICK_CLASS} ${width}`} picked={picked} doneNote={doneNote} head={head} opensUp={opensUp} />
    </FormRow>
  );
}

/* ── an answer made of parts ───────────────────────────────────────────── */

/**
 * An answer that is MADE OF PARTS (an event's name = two people's names and how they are written): ONE row whose
 * pill shows the whole answer and, with the arrow, opens its parts in place under it — each part a row of its own.
 *   · the arrow turns over while open; the parts open downward at the family's speed (still under "reduce motion");
 *   · ONE open at a time on the screen with every fold (`useOneOpen`) — a dropdown opened among the parts never
 *     closes it (`OneOpenScope`);
 *   · the parts STAY MOUNTED while shut — only out of reach (`inert`);
 *   · `needed`: a part that must be filled is still empty — the shut row wears the highlight and "Required", so it
 *     is found without opening it.
 */
export function OpensRow({
  name,
  about,
  answer,
  empty = 'Not set yet',
  needed = false,
  defaultOpen = false,
  openAsk = 0,
  children,
  data,
  attrs,
}: {
  name: string;
  about?: FormRowAbout | null;
  /** The whole answer, as it reads ('' = none yet). */
  answer: string;
  empty?: string;
  needed?: boolean;
  defaultOpen?: boolean;
  /** Bumped by the screen to open the parts. 0 = never asked. */
  openAsk?: number;
  /** The parts — rows of their own. */
  children: ReactNode;
  data?: string;
  attrs?: Readonly<Record<`data-${string}`, string>>;
}) {
  const width = usePillWidth();
  const [open, setOpen] = useState(defaultOpen);
  const scope = useOneOpen(open, setOpen);
  const asked = useRef(openAsk);
  useEffect(() => {
    if (openAsk === asked.current) return;
    asked.current = openAsk;
    setOpen(true);
  }, [openAsk]);
  const id = useId();
  const still = needed && !open;
  return (
    <div {...attrs} data-form-row={data ?? ''} data-form-row-kind="opens" data-form-row-open={open ? '' : undefined} data-form-row-needs={still ? 'answer' : undefined} className={FORM_ROW_BAND}>
      <div className={FORM_ROW_LINE}>
        <RowName name={name} about={about} needed={still} />
        <button
          type="button"
          data-form-row-pill="opens"
          aria-expanded={open}
          aria-controls={id}
          aria-label={`${name}: ${answer || 'not set yet'}. ${open ? 'Close' : 'Tap to change'}`}
          onClick={() => setOpen((o) => !o)}
          className={`${FORM_PILL_CLASS} ${width} ${still ? 'border-sn-accent ring-[3px] ring-sn-accent/15' : 'border-ink/15'}`}
        >
          <PillWords text={answer || empty} quiet={!answer} />
          <ChevronDown aria-hidden data-form-row-mark="arrow" className={`${MARK} text-sn-accent transition-transform duration-sn-pill ease-sn-spring motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} strokeWidth={2} />
        </button>
      </div>
      <div id={id} data-form-row-parts="" inert={!open} className={`grid transition-[grid-template-rows] duration-sn-pill ease-sn motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        {/* The parts sit a step in from the row they belong to; 4 px of room so a focus ring is not cut. */}
        <div className={`-mr-1 min-h-0 overflow-hidden pl-3 pr-1 transition-opacity duration-sn-pill ease-sn motion-reduce:transition-none ${open ? 'opacity-100' : 'opacity-0'}`}>
          <OneOpenScope id={scope}>{children}</OneOpenScope>
        </div>
      </div>
    </div>
  );
}

/* ── on / off ──────────────────────────────────────────────────────────── */

/** On or off: the one switch, at the row's right edge. */
export function SwitchRow({
  name,
  about,
  line,
  on,
  onChange,
  disabled = false,
  note,
  problem,
  below,
  data,
  attrs,
  fieldName,
  formId,
}: {
  name: string;
  about?: FormRowAbout | null;
  /** One quiet line under the name, inside the row — what the switch does, or where it stands ("Not yet — …"). */
  line?: ReactNode;
  on: boolean;
  onChange: (next: boolean) => void;
  /**
   * With `fieldName`: the `id` of the `<form>` the carrier checkbox belongs to (its `form=` attribute) — for a switch drawn OUTSIDE the form
   * it posts with (Studio › Prints' include switches post through the one print-words form, wherever the switch is drawn). Absent = the form
   * the switch sits in.
   */
  formId?: string;
  /**
   * Inside a `<form>`: the name this switch POSTS under — a real visually-hidden checkbox, present (`on`) when the switch is on
   * and ABSENT when off, which is what a native checkbox posts. A tap tells the form (see `lib/tell-the-form.ts`); an Undo's `click()` on
   * that checkbox drives the switch. Absent = posts nothing.
   */
  fieldName?: string;
  disabled?: boolean;
  note?: ReactNode;
  problem?: ReactNode;
  /** More of this row, under it (what the switch shows while it is on). */
  below?: ReactNode;
  data?: string;
  attrs?: Readonly<Record<`data-${string}`, string>>;
}) {
  /* 📮 Only a PERSON's tap tells the form — the flag is set by the tap and spent by the next commit (a restore, or a re-seed, never sets it). */
  const post = useRef<HTMLInputElement>(null);
  const tapped = useRef(false);
  /* React 19 RESETS a form after its action lands (`form.reset()`); a controlled checkbox goes back to its `checked` ATTRIBUTE — what it was
     when it mounted — while React's state says otherwise, and the next autosave would post the reverted value. Keeping the attribute equal to
     the answer makes the reset a no-op. (Measured on the card's Invited-to switches, 2026-10-09.) */
  useEffect(() => {
    if (fieldName && post.current) post.current.defaultChecked = on;
  }, [on, fieldName]);
  useEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    tellTheForm(post.current);
  }, [on]);
  return (
    <FormRow name={name} about={about} line={line} note={note} problem={problem} below={below} data={data} attrs={{ ...attrs, 'data-form-row-kind': 'switch' }}>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={name}
        disabled={disabled}
        data-form-row-switch=""
        onClick={() => {
          tapped.current = Boolean(fieldName);
          onChange(!on);
        }}
        className={SWITCH_BUTTON}
      >
        <SwitchTrack on={on} />
      </button>
      {fieldName ? (
        <input ref={post} type="checkbox" name={fieldName} form={formId} checked={on} disabled={disabled} onChange={() => onChange(!on)} tabIndex={-1} aria-hidden className="sr-only" data-form-switch-post="" />
      ) : null}
    </FormRow>
  );
}

/* ── a fact shown, not typed ───────────────────────────────────────────── */

/**
 * A fact that is set somewhere else: ONE quiet line — the name, the value as guests read it, and where it is
 * changed. No pill and no mark: nothing here can be tapped, so nothing here looks as if it could.
 */
export function FactRow({ name, value, where, data, attrs }: { name: string; value: string | null; where: string; data?: string; attrs?: Readonly<Record<`data-${string}`, string>> }) {
  return (
    <div {...attrs} data-form-row={data ?? ''} data-form-row-kind="fact" className={FORM_ROW_BAND}>
      <div className="flex min-h-11 items-baseline gap-2.5 py-2">
        <span data-form-row-name="" className="flex-none text-[13px] text-ink/55">
          {name}
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span data-form-row-fact="" className={`block whitespace-pre-line text-[14px] ${value ? 'text-ink' : 'text-ink/45'}`}>
            {value ?? 'Not set yet'}
          </span>
          <small data-form-row-where="" className="block text-[12px] text-ink/55">
            {where}
          </small>
        </span>
      </div>
    </div>
  );
}

/* ── the shake ─────────────────────────────────────────────────────────── */

/** Shake `el` once and bring it into view. Under "reduce motion" there is no shake — the scroll still happens. */
export function shakeIntoView(el: HTMLElement): void {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
  if (still) return;
  el.classList.remove('sn-m-shake');
  void el.offsetWidth;
  el.classList.add('sn-m-shake');
  el.addEventListener('animationend', () => el.classList.remove('sn-m-shake'), { once: true });
}

/**
 * A screen's main button was pressed while something still needs attention: shake each row that needs an answer or
 * a fix (the first is brought into view and takes the focus). Returns how many — 0 means the button may go on.
 * So a main button is never dead: dimmed while something is missing, and a press on it shows what.
 */
export function nudgeFormRows(within: ParentNode = document): number {
  const pills = Array.from(within.querySelectorAll<HTMLElement>('[data-form-row-needs] [data-form-row-pill]'));
  pills.forEach((el, i) => window.setTimeout(() => (i === 0 ? shakeIntoView(el) : shakeOnly(el)), i * 120));
  pills[0]?.focus({ preventScroll: true });
  return pills.length;
}

function shakeOnly(el: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.classList.remove('sn-m-shake');
  void el.offsetWidth;
  el.classList.add('sn-m-shake');
  el.addEventListener('animationend', () => el.classList.remove('sn-m-shake'), { once: true });
}
