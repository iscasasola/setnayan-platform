'use client';

/**
 * ThumbRow — THE ONE ROW AT THE THUMB (owner 2026-10-22, "Yes to all", on the
 * prototype `prototypes/one_thumb_row_2026-10-22.html`; DECISION_LOG
 * "ONE THUMB ROW"). *"The one on event-suppliers page is the one that looks the
 * best"* — so the Couple › Suppliers (Find) row is the template, and every list
 * screen draws it through this component:
 *
 *     ⇕ ☑  ·  [ 🔍 Search guests ]  ·  ≡  ·  (＋)
 *     left     field (the widest)     right  action — ONE terracotta round, last
 *
 * · NO BAND. Every control is its own frosted glass (`.sn-glass-row`); nothing
 *   is drawn under the row, so the page scrolls through the gaps.
 * · 44 px rounds, icon only — the word is the accessible name (`label`). ONE named exception: the worded action
 *   seat (`ThumbWordedNode`, Money's "Log a payment", owner 29 Nov 2026) shows its word beside the icon, 44 px tall.
 * · The placeholder NAMES THE PLACE (ruling 2026-09-23) and is at most three
 *   words, so it reads whole at 320 (`every-thumb-row-is-the-one-row.test.ts`).
 * · A screen shows only the seats it has, in this order, and never two main
 *   verbs. A screen with one action and no field passes `action` alone: the same
 *   round, at the right. A screen with no list draws no row at all.
 * · `children` replaces the four seats for a MODE row (Guests › Select: Invite N
 *   · Set ▾ · Done) — same row, same glass, the mode's own buttons.
 *
 * It is ONLY the row. Where it sits (above the bottom dock, sliding up once the
 * page has rendered) stays with the host that already owned that plumbing —
 * Find's `FindThumbRow`, Guests' `.lower` — so this lands as a re-drawing, not
 * a move. The data handle is `data-thumb-row={name}`.
 *
 * ⌨ IT RIDES THE KEYBOARD — BY DEFAULT (owner 2026-10-24, "Yes", buttons fold;
 * `prototypes/keyboard_rides_the_input_2026-10-24.html`). While its field is
 * being typed into and the keyboard is up (`useKeyboardRide`), the row is the
 * SEARCH BAND (`app/_components/typing-band.tsx`): a cream plate behind it
 * down to the keyboard — no "Typing ·" and no Done since the owner's 2026-10-24
 * *"can this be gone? just tap away and keyboard should disappear"*; the field
 * takes the whole row and wears the accent ring (its ✕ is inside the field, as always — 2026-10-30); ⇕ · ≡ · ＋
 * FOLD and come back when the keyboard closes — a tap or a drag away, Escape,
 * or the keyboard's own key (the keyboard's Enter does the row's verb). The row itself does not
 * move: its host stands it on `--sn-bottomdock-h`, which is the keyboard's while
 * it is up (`bottom-nav.tsx`). 🎞 Taking the row is the standard's "search grows into the row" (18 Nov 2026): the
 * field grows across it on the spring and folds back faster (`useSearchGrows`). `rides={false}` opts out — only with a written
 * reason at the call (`every-bottom-input-rides-the-keyboard.test.ts` counts them).
 *
 * ⬇ IT LEAVES ROOM FOR ITSELF (owner 2026-10-25): floating, it publishes its covered height as `--sn-thumb-room` and
 * the page column pads by it (`lib/thumb-room.ts`, `lib/a-thumb-row-leaves-room.test.ts`) — a host never adds its own
 * bottom padding for the row.
 */
import { useCallback, useEffect, useId, useRef, type FocusEvent, type PointerEvent as ReactPointerEvent, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from 'react';
import { CalendarDays, Plus, Search } from 'lucide-react';
import { ClearButton, clearTyped } from '@/components/clear-field';
import { SEARCH_ADD_DRAG_FOLLOW_PX, SearchAddIcon, searchAddDrag, useSearchAdd } from '@/components/search-add';
import { ActionButton, actionButtonClass, type ActionButtonProps } from '@/components/action-button';
import { rowRides, useRidingRow } from '@/app/_components/typing-band';
import { useThumbRoom } from '@/lib/thumb-room';
import { focusSearchNow, holdSearchForKeyboard, playSearchGrows, useSearchGrows } from '@/app/_components/search-grows';
import { useRotatingHint } from '@/lib/use-rotating-hint';
import { PickMenu, type PickOption } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import styles from './thumb-row.module.css';

type IconComponent = ActionButtonProps['icon'];

export type ThumbRound = {
  icon: IconComponent;
  /** The word — the round's accessible name. */
  label: string;
  onClick?: () => void;
  href?: string;
  /** A link that opens in a new tab (Shop › Page's 👁 View my page). */
  target?: '_blank';
  /** `aria-expanded` for a toggle (⇕ Expand all). */
  expanded?: boolean;
  waiting?: boolean;
  testId?: string;
  tour?: string;
};

/** ≡ — one dropdown in a 44 round; its current option's icon is the face. */
export type ThumbMenu = {
  menu: readonly PickOption[];
  label: string;
  value: string | null;
  onPick: (key: string) => void;
  buttonText?: string;
  /** A data attribute on the wrapper (`data-thumb-sort`), for tests and the tour. */
  mark?: string;
  /** 🔦 A spotlight tour's anchor token, stamped on the menu's seat as `data-tour`. */
  tour?: string;
  /**
   * ⇅ The round's own face instead of the current option's icon — a menu of SEVERAL sections (Guests' Show · Group by ·
   * Sort, `guests-filter-menu.tsx`) has no one current option to wear. Wrap it in an `aria-hidden` span; the menu's
   * `label` stays its name.
   */
  face?: ReactNode;
  /** 📏 The open list's floor width (`PickMenuProps.menuMinWidth`) — so a menu's rows stay on one line at 390 px. */
  menuMinWidth?: number;
  /** ⬆ Open the list above the round whenever it fits (Guests redesign § 8: the look round opens upward, within reach). */
  opensUp?: boolean;
};

/**
 * A seat whose control is a SHIPPED component that owns its own sheet or address (the supplier's Search box, Check a
 * date, ＋ Add a booking, ✓ Log a payment): the row gives it the seat's shape — the field's glass and width, or the
 * main verb's 44 round (its word kept as its accessible name) — and the component keeps everything it does.
 */
export type ThumbNode = { node: ReactNode };

/**
 * 🔤 THE WORDED ACTION SEAT — the ONE named exception to "44 px rounds, icon only" (checker S9, owner ruling 29 Nov 2026:
 * Money's "Log a payment" shows its word beside its ✓). The main verb's seat keeps its shipped control and draws its
 * word next to its icon, a 44 px tall pill instead of the 44 round. Only the action seat takes it, and only where the
 * guard (`lib/every-thumb-row-is-the-one-row.test.ts`, `WORDED_SEATS`) names the screen — every other seat stays a round.
 */
export type ThumbWordedNode = ThumbNode & { worded: true };

export type ThumbField = {
  /** Names the place — "Search guests". ≤ 3 words. */
  placeholder: string;
  /** The accessible name when it must say more than the placeholder. */
  label?: string;
  kind?: 'search' | 'date';
  inputRef?: Ref<HTMLInputElement>;
  /** Anything else the host's input already does (value, onInput, onKeyDown, data-*). */
  input?: InputHTMLAttributes<HTMLInputElement> & Record<`data-${string}`, string | undefined>;
  /**
   * ✕ was pressed — the box is already empty and its `onInput`/`onChange` has heard it. A host whose search waits
   * after the last letter (`SEARCH_WAIT_MS`) cancels that wait here and searches for nothing AT ONCE, so the list is
   * whole the moment the words are gone (owner 2026-10-31).
   */
  onClear?: () => void;
  /**
   * 🔢 Where a search stands among what it found — "1 of 4" (Seats' Find, seat plan C, drawing
   * `prototypes/seating_later_2026-11-27/`): drawn small at the field's right end, before its ✕, and read out politely.
   * Absent / null → nothing is drawn.
   */
  count?: string | null;
  tour?: string;
  /**
   * 💡 Example lines the empty box cycles through after its name (owner 2026-11-01: every search and add box shows
   * rotating example hints) — `lib/use-rotating-hint.ts`. Each from what THIS box does and this event's own data.
   */
  hints?: readonly string[];
  /**
   * ➕ SEARCH OR ADD (owner 18–19 Nov 2026: *"tap the magnifying glass to convert it to add"* · *"not all search bar
   * converts to add. just only those that needs conversion"*). ONLY a list whose search can add something passes
   * this: its magnifier is then the 🔍 → ＋ icon (`components/search-add.tsx`) — ＋ by itself when nothing matches, on
   * a tap while something does; as ＋, the tap or Enter calls this with the typed words. Absent → a plain search,
   * exactly as before. With it, the row seats NO separate ＋ Add beside the field.
   */
  onAdd?: (typed: string) => void;
  /** With `onAdd`: the words the list is searched with now (the host's own, after its wait). */
  query?: string;
  /** With `onAdd`: does anything in the list match those words? */
  matches?: boolean;
  /** With `onAdd`: 🔦 a spotlight tour's anchor on the 🔍 → ＋ icon itself. */
  addTour?: string;
  /**
   * 👉 With `onAdd`: the box can be DRAGGED RIGHT to add (owner 20 Nov 2026, Guests redesign pick 1). `kind` is the small
   * pick at the box's right end while it adds — "Guest ▾" (pick 2), holding the other ways to add.
   */
  dragAdd?: { kind?: ReactNode };
  /** 👉 Told when the box switches between searching and adding — the host draws its own lines above the box (the
      "Drag the box right to add a guest" hint while searching; the other ways while adding). */
  onMode?: (mode: 'search' | 'add') => void;
};

/** A shipped control in a round seat — a PickMenu (drawn as the 44 round, its option's icon the face) or an icon
 *  ActionButton; the seat is the glass. */
function NodeRound({ node }: { node: ReactNode }) {
  return (
    <span className={`sn-glass-row ${styles.round} ${styles.menu} ${styles.nodeRound}`} data-thumb-seat="round">
      {node}
    </span>
  );
}

function Round({ r }: { r: ThumbRound }) {
  const common = {
    tone: 'neutral' as const,
    iconOnly: true,
    icon: r.icon,
    label: r.label,
    waiting: r.waiting,
    tour: r.tour,
    'data-testid': r.testId,
    className: styles.btn,
  };
  return (
    <span className={`sn-glass-row ${styles.round}`} data-thumb-seat="round">
      {r.href ? (
        <ActionButton {...common} href={r.href} target={r.target} />
      ) : (
        <ActionButton {...common} onClick={r.onClick} aria-expanded={r.expanded} />
      )}
    </span>
  );
}

/** ＋ — a main-verb menu's face when it names none. */
function ActionFace() {
  return (
    <span aria-hidden className="inline-flex">
      <Plus className="h-5 w-5" strokeWidth={2} />
    </span>
  );
}

/** ⌨ The riding decision — the shared row's (`useRidingRow`, typing-band.tsx); kept under this name for the guard. */
export const thumbRowRides = rowRides;

export function ThumbRow({
  name,
  left = [],
  field,
  right = [],
  action,
  children,
  className = '',
  rides = true,
}: {
  /** Which screen's row — the guard's and the tour's handle. */
  name: string;
  /** ≤ 2 neutral rounds before the field — ⇕ then ☑. */
  left?: readonly (ThumbRound | ThumbNode)[];
  field?: ThumbField | ThumbNode | null;
  /** Rounds after the field — a `ThumbMenu` is the ≡ dropdown; a `ThumbNode` a shipped control that owns its own sheet
   *  (Guests' "Show & sort", `guests-filter-sheet.tsx`). */
  right?: readonly (ThumbRound | ThumbMenu | ThumbNode)[];
  /** THE one main verb — terracotta, last. A `ThumbMenu` is a ＋ that opens its choices (Seats' Add ▾ Table · Entrance…). */
  action?: ThumbRound | ThumbNode | ThumbWordedNode | ThumbMenu | null;
  /** A mode row's own buttons, in place of the seats. */
  children?: ReactNode;
  className?: string;
  /**
   * ⌨ Ride the keyboard while the field is typed into (the default — the Maker's template). `false` ONLY with a
   * written reason beside it at the call; the guard counts every one.
   */
  rides?: boolean;
}) {
  const FieldIcon = field && 'kind' in field && field.kind === 'date' ? CalendarDays : Search;
  const rowRef = useRef<HTMLDivElement>(null);
  const ownInput = useRef<HTMLInputElement | null>(null);
  /* The field's label holds the ✕ button too, so it names its input outright (a bare <label> controls its FIRST
     labelable child — the button would take the row's press). The host's own id wins. */
  const ownId = useId();
  const inputId = (field && !('node' in field) && field.input?.id) || ownId;
  /* ⌨ The ONE riding row (`useRidingRow`): the search band, and a tap away closes the keyboard. */
  const ride = useRidingRow(rowRef, { rides, mode: Boolean(children), place: field && !('node' in field) ? field.placeholder : undefined });
  /* ⬇ A FLOATING ROW LEAVES ROOM FOR ITSELF (owner 2026-10-25, *"the suppliers page does not scroll up anymore"*): it
     publishes how much of the screen's foot it covers as `--sn-thumb-room`, and every page column pads by it
     (`lib/thumb-room.ts`) — so the last element always scrolls above the row, with no per-page number. */
  useThumbRoom(rowRef);
  const riding = ride.riding;
  /* 🎞 SEARCH GROWS INTO THE ROW (the motion standard, owner 18 Nov 2026 — the ONE shared part,
     `app/_components/search-grows.ts`): the moment the field takes the row it GROWS across it (Move on Spring), and it
     folds back in Quick on Settle, the buttons fading back in — the fold was a cut. Every list's search sits in this
     row, so every list inherits it. A mode row (`children`) has no field and plays nothing. */
  useSearchGrows(rowRef, riding, { field: "[data-thumb-seat='field']", shape: 'data-riding' });
  /* 👆 TAP AND TYPE (owner 18 Nov 2026, verbatim: *"so it stays as 1 click. when they press the search icon it
     automatically places the text indicator on the search bar and directly type.. So it shouldn't be tap to expand and
     press. it should be tap and type."*). AT REST a search is its ICON (thumb-row.module.css: the seat is a 44 round and
     the real <input> lies over the whole of it, unseen) — so the ONE tap lands on the input itself: the cursor is in it
     and the keyboard opens inside that same gesture (iPhone Safari opens the keyboard for nothing later). The click also
     focuses it outright, synchronously (`focusSearchNow`) — never after a timer, a frame or an animation's end. With
     the focus the field takes the row and GROWS into it (Move on Spring); when it loses the focus it folds back (Quick
     on Settle) — to the icon when it is empty, to its place among the buttons when it holds words.
     🔒 lib/a-search-is-tap-and-type.test.ts */
  const forceShape = (shape: 'rest' | 'open') => () => {
    const row = rowRef.current;
    row?.setAttribute('data-search-force', shape);
    return () => row?.removeAttribute('data-search-force');
  };
  /* ⌨ On a phone the grow waits for the row to lift onto the rising keyboard (`holdSearchForKeyboard`), so it is seen
     above the keys instead of played out under them; elsewhere it grows at once. */
  const onFieldFocus = (e: FocusEvent<HTMLElement>) => {
    ride.rowProps.onFocus(e);
    const seat = e.currentTarget;
    if (rowRef.current && !seat.contains(e.relatedTarget as Node | null) && !holdSearchForKeyboard(rowRef.current, seat)) playSearchGrows(rowRef.current, seat, true, forceShape('rest'));
  };
  const onFieldBlur = (e: FocusEvent<HTMLElement>) => {
    ride.rowProps.onBlur(e);
    const seat = e.currentTarget;
    if (rowRef.current && !seat.contains(e.relatedTarget as Node | null)) playSearchGrows(rowRef.current, seat, false, forceShape('open'));
    // 👉 Left EMPTY, a box dragged into adding goes back to searching ("drag it back, or clear it") — an empty box has
    // no ✕ to press, and must never be stranded in Add.
    if (ownInput.current && ownInput.current.value.trim() === '' && !e.currentTarget.contains(e.relatedTarget as Node | null)) searchAdd.forget();
  };
  const onFieldClick = (e: MouseEvent<HTMLElement>) => focusSearchNow(e.currentTarget);
  /* 📌 The words changed → the first result is pinned (`lib/search-pin.ts`, through the one riding row). */
  const onFieldInput = ride.rowProps.onInput;
  /* 💡 The empty box's hint cycles its examples — the placeholder attribute only, never a render (rotating-hint.ts). */
  useRotatingHint(ownInput, field && !('node' in field) ? field.placeholder : '', field && !('node' in field) ? field.hints : null);
  /* ➕ SEARCH OR ADD — only for a field handed `onAdd` (`components/search-add.tsx`); any other field is 'search' for
     good and draws its plain magnifier. */
  const ownField = field && !('node' in field) ? field : null;
  const adds = ownField?.onAdd && ownField.kind !== 'date' ? { onAdd: ownField.onAdd, query: ownField.query ?? '', matches: ownField.matches ?? true } : null;
  const searchAdd = useSearchAdd(adds);
  /* 👉 THE DRAG (owner 20 Nov 2026, Guests redesign pick 1): a finger or a mouse carries the box sideways; it follows a
     short way (`SEARCH_ADD_DRAG_FOLLOW_PX`, written straight to the DOM — no render per move) and, let go past
     `SEARCH_ADD_DRAG_PX`, right adds and left searches again. A vertical move is a scroll and is left alone. The ✕ and
     the icon keep their own presses. */
  const dragAdd = adds && ownField?.dragAdd ? ownField.dragAdd : null;
  const dragAt = useRef<{ x: number; y: number; id: number } | null>(null);
  const onModeRef = useRef(ownField?.onMode);
  onModeRef.current = ownField?.onMode;
  useEffect(() => {
    onModeRef.current?.(searchAdd.mode);
  }, [searchAdd.mode]);
  const dragProps = dragAdd
    ? {
        onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
          // The box's own buttons (✕, the 🔍 → ＋ icon, "Guest ▾") keep their presses — a drag starts on the box itself.
          if ((e.target as HTMLElement).closest('button')) return;
          dragAt.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
        },
        onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
          const d = dragAt.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x;
          if (Math.abs(e.clientY - d.y) > Math.abs(dx)) return;
          // Once it is a drag, the box keeps the pointer — a finger or mouse that leaves it still ends the drag here.
          if (Math.abs(dx) > 8 && !e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
          const follow = Math.max(-SEARCH_ADD_DRAG_FOLLOW_PX, Math.min(SEARCH_ADD_DRAG_FOLLOW_PX, dx * 0.5));
          e.currentTarget.style.translate = `${follow}px 0`;
        },
        onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
          const d = dragAt.current;
          dragAt.current = null;
          e.currentTarget.style.translate = '';
          if (!d || d.id !== e.pointerId) return;
          const to = searchAddDrag(e.clientX - d.x, e.clientY - d.y);
          if (!to) return;
          searchAdd.drag(to === 'add');
          // Dragged into adding: the cursor goes into the box so the name can be typed at once.
          if (to === 'add') focusSearchNow(e.currentTarget);
        },
        onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
          dragAt.current = null;
          e.currentTarget.style.translate = '';
        },
      }
    : null;
  const hostKeyDown = ownField?.input?.onKeyDown;
  /* ⏎ As ＋, Enter adds what was typed. They ASKED for the add (tapped 🔍 over matches) → Enter is the add outright;
     nothing matched → the host's own Enter first (Guests' one-Enter grammar already adds, its own way), and the add
     only when the host did nothing with the key. */
  const onAddKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const enterAdds = Boolean(adds) && searchAdd.mode === 'add' && e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.value.trim() !== '';
    if (enterAdds && searchAdd.asked) {
      e.preventDefault();
      adds?.onAdd(e.currentTarget.value.trim());
      return;
    }
    hostKeyDown?.(e);
    if (enterAdds && !e.defaultPrevented) {
      e.preventDefault();
      adds?.onAdd(e.currentTarget.value.trim());
    }
  };
  const setInputRef = useCallback(
    (el: HTMLInputElement | null) => {
      ownInput.current = el;
      const r = field && !('node' in field) ? field.inputRef : undefined;
      if (typeof r === 'function') r(el);
      else if (r && typeof r === 'object') (r as { current: HTMLInputElement | null }).current = el;
    },
    [field],
  );
  return (
    <div ref={rowRef} role="toolbar" aria-label={`${name} tools`} data-riding={riding ? '' : undefined} data-thumb-row={name} className={`${styles.row} ${className}`}>
      {/* The band first in the reading order — it is drawn above the row (Done before the field, as seen). */}
      {ride.band}
      {children ?? (
        <>
          {left.slice(0, 2).map((r, i) => ('node' in r ? <NodeRound key={`n${i}`} node={r.node} /> : <Round key={r.label} r={r} />))}
          {field && 'node' in field ? (
            /* A pointer convenience: a press on the seat's padding focuses the control inside it. The keyboard reaches
               that control directly, so the seat itself is presentation, not a second tab stop. */
            <span
              role="presentation"
              data-glass-row="thumb-row-field-node"
              className={`sn-glass-row ${styles.field} ${styles.fieldNode}`}
              data-thumb-seat="field"
              data-rides={rides ? '' : undefined}
              onFocus={onFieldFocus}
              onBlur={onFieldBlur}
              onInput={onFieldInput}
              onClick={onFieldClick}
            >
              {field.node}
            </span>
          ) : field ? (
            <label htmlFor={inputId} data-glass-row="thumb-row-field" className={`sn-glass-row ${styles.field} ${field.count ? styles.counted : ''}`} data-thumb-seat="field" data-search-mode={adds ? searchAdd.mode : undefined} data-drag-add={dragAdd ? '' : undefined} data-tour={field.tour} data-rides={rides ? '' : undefined} onFocus={onFieldFocus} onBlur={onFieldBlur} onClick={onFieldClick} onInput={onFieldInput} {...dragProps}>

              {adds ? (
                <SearchAddIcon mode={searchAdd.mode} onPress={() => searchAdd.press(ownInput.current)} place={field.placeholder.replace(/^Search\s+/i, '')} tour={field.addTour} />
              ) : (
                <FieldIcon className={styles.glyph} strokeWidth={1.9} aria-hidden />
              )}
              <input
                type={field.kind === 'date' ? 'date' : 'search'}
                autoComplete="off"
                {...field.input}
                onKeyDown={adds ? onAddKeyDown : field.input?.onKeyDown}
                id={inputId}
                ref={setInputRef}
                placeholder={field.placeholder}
                aria-label={field.label ?? field.placeholder}
                className={styles.input}
              />
              {/* ✕ INSIDE THE FIELD, ONE TAP CLEARS IT (owner 2026-10-30, final Suppliers design: "this search bar needs to
                  have an x inside to clear the text with one click") — on every thumb-row search, riding the keyboard or
                  not. Shown only while there are words: CSS `:placeholder-shown`, so a programmatic fill or a reset by the
                  host keeps it right without the row knowing the value. The press keeps the focus where it was — it never
                  raises the keyboard (an empty, focused Find box opens "Go to a category"), and never drops it while
                  typing. The search hears the empty words through the input's own event, and a host that waits after the
                  last letter hears `onClear` at once. It is the ONE shared ✕ (`components/clear-field.tsx`). */}
              {/* ▾ While adding, the box's right end says WHAT is added — "Guest ▾" (pick 2), the other ways inside it. */}
              {dragAdd?.kind && searchAdd.mode === 'add' ? (
                <span className={styles.kind} data-search-add-kind="" onPointerDown={(e) => e.stopPropagation()}>
                  {dragAdd.kind}
                </span>
              ) : null}
              {field.count ? (
                <span className={`${styles.count} shrink-0 whitespace-nowrap pr-1 text-sn-sm tabular-nums text-ink/70`} data-thumb-count="" aria-live="polite">
                  {field.count}
                </span>
              ) : null}
              {field.kind === 'date' ? null : (
                <ClearButton
                  label="Clear the search"
                  data-thumb-clear=""
                  className={styles.clearIn}
                  discClassName={styles.clearDisc}
                  onClear={() => {
                    const el = ownInput.current;
                    if (!el) return;
                    clearTyped(el);
                    field.onClear?.();
                    // ✕ also ends an add the box was dragged into — "drag it back, or clear it, to search again".
                    searchAdd.forget();
                  }}
                />
              )}
            </label>
          ) : (
            <span className={styles.gap} aria-hidden />
          )}
          {right.map((r, i) =>
            'node' in r ? (
              <NodeRound key={`node-${i}`} node={r.node} />
            ) : 'menu' in r ? (
              <span key={r.mark ?? r.label} className={`sn-glass-row ${styles.round} ${styles.menu}`} data-thumb-seat="menu" data-tour={r.tour} {...(r.mark ? { [r.mark]: '' } : {})}>
                <PickMenu
                  label={r.label}
                  value={r.value}
                  options={r.menu}
                  onPick={r.onPick}
                  buttonText={r.buttonText}
                  trigger={r.face}
                  menuMinWidth={r.menuMinWidth}
                  opensUp={r.opensUp}
                  className={r.face ? 'inline-flex items-center justify-center rounded-full text-ink' : undefined}
                />
              </span>
            ) : (
              <Round key={r.label} r={r} />
            ),
          )}
          {action && 'menu' in action ? (
            <span className={styles.round} data-thumb-seat="action" data-tour={action.tour} {...(action.mark ? { [action.mark]: '' } : {})}>
              <PickMenu
                label={action.label}
                value={action.value}
                options={action.menu}
                onPick={action.onPick}
                buttonText={action.buttonText}
                trigger={action.face ?? <ActionFace />}
                className={actionButtonClass('brand', { filled: true, iconOnly: true, extra: styles.btn })}
              />
            </span>
          ) : action && 'node' in action ? (
            <span
              className={`${styles.round} ${'worded' in action && action.worded ? styles.actionWorded : styles.actionNode}`}
              data-thumb-seat="action"
              data-thumb-worded={'worded' in action && action.worded ? '' : undefined}
            >
              {action.node}
            </span>
          ) : action ? (
            <span className={styles.round} data-thumb-seat="action">
              {action.href ? (
                <ActionButton tone="brand" filled iconOnly icon={action.icon} label={action.label} href={action.href} tour={action.tour} data-testid={action.testId} className={styles.btn} />
              ) : (
                <ActionButton
                  tone="brand"
                  filled
                  iconOnly
                  icon={action.icon}
                  label={action.label}
                  onClick={action.onClick}
                  waiting={action.waiting}
                  tour={action.tour}
                  data-testid={action.testId}
                  className={styles.btn}
                />
              )}
            </span>
          ) : null}
        </>
      )}
    </div>
  );
}
