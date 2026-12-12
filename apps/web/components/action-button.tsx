'use client';

/**
 * ActionButton — THE BUTTON RULE (owner 2026-10-07, corpus
 * `BUTTON_RULE_2026-10-07_fable.md`; reference implementation `bb()`/`ib()` +
 * `fitActs()` in `prototypes/suppliers_page_2026-10-07_fable.html`).
 *
 *   1. Every interactive control is a button — a 40 px pill with a border.
 *   2. Icon + word. The word is a `<span class="lbl">`; `aria-label` is the
 *      word too, so an icon-only button still reads.
 *   3. Words drop by width — `useFitRow(ref)` below: the right-most SECONDARY
 *      buttons go icon-only one at a time until the row fits; the main verb
 *      always keeps its word.
 *   4. One colour per meaning — `tone` is REQUIRED (the type will not let a
 *      caller leave it blank), mapped to the `--color-*` tokens in globals.css:
 *        brand    terracotta  the forward step (--color-mulberry)
 *        ok       green       confirm · commit · money
 *        info     blue/slate  messaging · information
 *        warn     amber       attention — waiting on you
 *        danger   red         destructive — take it back
 *        neutral  grey        manage · edit · cancel-a-dialog · pick
 *      `main` = filled; everything else outlined on a 9% wash of the tone.
 *
 * Exempt: the guest Event Hub (`app/[slug]/**`) — couples design those pages.
 *
 * `href` renders a Next `<Link>` (a button-shaped door that navigates);
 * otherwise a `<button type="button">` unless `type` says submit.
 */
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { iconIsAComponent } from '@/lib/icon-is-a-component';
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  type ComponentType,
  type MouseEventHandler,
  useRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SVGProps,
} from 'react';

// The tone list and the class builder live in a plain module so a SERVER component can call them: a function exported
// from this 'use client' file cannot be invoked on the server ("Attempted to call actionButtonClass() from the
// server"). Re-exported here so every existing import keeps working. 🛡 lib/a-server-file-calls-the-plain-class.test.ts.
import { ACTION_TONES, actionButtonClass, type ActionTone } from './action-button-class';
export { ACTION_TONES, actionButtonClass };
export type { ActionTone };

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;

type Common = {
  /** REQUIRED — the meaning, not a look. See the table above. */
  tone: ActionTone;
  /** A lucide icon component (or any SVG component), or a ready element. */
  icon: IconComponent | ReactElement;
  /** The word. Also the `aria-label`, so icon-only still reads. */
  label: string;
  /**
   * The ACCESSIBLE NAME where it must say more than the word — a row's "Invite" that has to be named for its guest
   * ("Invite Maria Santos — sent Sep 30"), so a list of forty is not forty identical "Invite"s. Optional and additive:
   * absent, the `aria-label` is `label`, byte for byte. The visible word stays `label`; the name should contain it.
   */
  name?: string;
  /** The row's main verb: filled, and never loses its word. */
  main?: boolean;
  /** A secondary that should not compete (Skip · Not now): hairline, muted word, no wash. */
  quiet?: boolean;
  /**
   * FILLED, BUT NOT THE ROW'S MAIN VERB — the tone's solid fill (the main verb's look) on a button the fit pass may
   * still shrink to its icon (Find's "＋ Add your own" in the thumb row: terracotta and filled at every width, the
   * ＋ circle on a phone). One source for what pages forced with `!bg-…` overrides. Ignored on `main`.
   */
  filled?: boolean;
  /**
   * Start icon-only (a toolbar of icons that are still buttons). It paints a 40 × 40 circle and PRESSES at 46 × 46:
   * an invisible halo reaches across as well as down (`.ab.icon-only:not([data-fit-seen])::after`, globals.css; cloud
   * brief 5, 10 Dec 2026). Inside a `useFitRow` row the halo stays vertical (a sideways bleed would read as overflow),
   * and in a group whose buttons sit < 4 px apart mark the group `data-press-tight`.
   * 🛡 tests/e2e/an-icon-only-button-presses-at-44.spec.ts
   */
  iconOnly?: boolean;
  disabled?: boolean;
  /**
   * WAITING — it cannot be used yet, and it is STILL A BUTTON (owner 2026-10-08, on a greyed "Restore" that read as
   * faded text: *"we better fix the buttons here as well"*; the approved gallery § 9: "a button that cannot be used
   * yet is grey"). Grey fill and word, its pill and a line kept; announced as unavailable (`aria-disabled`, never
   * the native `disabled`, which drops it from a screen reader's path); a press does nothing. Use it where the
   * button will wake by itself (nothing to restore yet); `disabled` keeps its own faded look.
   */
  waiting?: boolean;
  /**
   * WORKING (final check B19, drawing `final-check-area-5_2026-11-25.html` § B19, approved 25 Nov): the words of the
   * step it is on ("Posting…", "Uploading photo…"). While set, the button STAYS PRESSED (`[aria-busy='true']` in
   * globals.css — Tap to 0.97, Release back), keeps its icon, says the step in place of its word, and a press does
   * nothing. No spinner. Absent → the button is exactly as it was.
   */
  busy?: string | null | false;
  className?: string;
  title?: string;
  'data-testid'?: string;
  /**
   * Any other `data-*` hook rides on the element as given — `data-asks-location` (the store shell hides the button
   * before first paint, `lib/the-app-never-asks-for-location.test.ts`), a screen's test hook. Additive: the button's
   * own `data-tone` / `data-main` / `data-waiting` are written after, so a caller cannot change what they say.
   */
  [dataAttr: `data-${string}`]: string | undefined;
  /** 🔦 A spotlight tour's anchor token (`data-tour`, `lib/tours.ts` → `spotlight`). */
  tour?: string;
  /**
   * ▾ IT OPENS A SHORT LIST OF CHOICES — a small down-arrow after the word (the guest card's "Invite ▾", owner-approved
   * prototype `guest_card_groups_and_papic_2026-10-23.html`). Decoration only (`aria-hidden`); say the popup with
   * `aria-haspopup`. Absent → the button is exactly as it was.
   */
  caret?: boolean;
};

type AsButton = Common & {
  href?: undefined;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  type?: 'button' | 'submit';
  /** `form` attribute, for a submit that lives outside its form. */
  form?: string;
  /**
   * The FORM FIELD name this submit posts (`<button name>`), with `value`. Kept apart from `name`, which is the
   * accessible name: one prop doing both made a "Confirm fraud" that posts `action=confirm_fraud` be read aloud as
   * "action" (controller, 16 Nov 2026, on #7874: "add a separate form-name prop so buttons that post name/value keep
   * working"). Absent → the button posts no field, exactly as a plain `<button>` without `name`.
   */
  formName?: string;
  value?: string;
  'aria-pressed'?: boolean;
  'aria-expanded'?: boolean;
  'aria-haspopup'?: 'dialog' | 'menu' | 'listbox' | true;
  /** ⌨ `-1` only: a button whose job the keyboard already has another way to do (a map's Zoom +/− — the map itself
   *  takes + / −) leaves the Tab order; a pointer still presses it (27 Nov 2026, MASTER-PLAN A2). */
  tabIndex?: -1;
};

type AsLink = Common & {
  href: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  prefetch?: boolean;
  target?: '_blank';
};

export type ActionButtonProps = AsButton | AsLink;


/** The caller's extra `data-*` hooks (every one but `data-testid`, which is drawn by name). */
function extraData(props: object): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(props)) if (k.startsWith('data-') && k !== 'data-testid' && typeof v === 'string') out[k] = v;
  return out;
}

function renderIcon(icon: Common['icon']) {
  /* 🧩 A node (an element, or the LAZY a production RSC payload makes of a server component's element) is drawn as a
     node; only a component is drawn as a type. `isValidElement` alone let the lazy through as a type — the live
     Maker crash of 2026-10-15 (`lib/icon-is-a-component.ts`). */
  if (!iconIsAComponent(icon)) return icon as ReactNode;
  const Icon = icon as IconComponent;
  return <Icon aria-hidden="true" strokeWidth={1.9} />;
}

export const ActionButton = forwardRef<HTMLButtonElement | HTMLAnchorElement, ActionButtonProps>(
  function ActionButton(props, ref) {
    const { tone, icon, name, main, quiet, iconOnly, filled, className, title, caret } = props;
    const working = typeof props.busy === 'string' && props.busy.length > 0 ? props.busy : null;
    const label = working ?? props.label;
    const waiting = props.waiting;
    /** Waiting or working: a press does nothing. Only WAITING looks grey; working looks held down. */
    const stopped = Boolean(waiting || working);
    const cls = actionButtonClass(tone, { main, quiet, iconOnly, filled, extra: className });
    const inner = (
      <>
        {renderIcon(icon)}
        <span className="lbl">{label}</span>
        {caret ? <ChevronDown aria-hidden data-caret="" className="-mr-0.5 h-4 w-4 shrink-0" strokeWidth={2} /> : null}
      </>
    );
    if (props.href !== undefined) {
      const { href, onClick, prefetch, target, disabled } = props;
      return (
        <Link
          {...extraData(props)}
          ref={ref as RefObject<HTMLAnchorElement>}
          href={href}
          prefetch={prefetch}
          target={target}
          rel={target === '_blank' ? 'noopener noreferrer' : undefined}
          onClick={
            disabled || stopped
              ? (e) => {
                  e.preventDefault();
                }
              : onClick
          }
          aria-disabled={disabled || waiting || undefined}
          data-waiting={waiting ? '' : undefined}
          aria-busy={working ? true : undefined}
          aria-label={name ?? label}
          title={title ?? name ?? label}
          className={cls}
          data-tone={tone}
          data-main={main ? '' : undefined}
          data-testid={props['data-testid']}
          data-tour={props.tour}
        >
          {inner}
        </Link>
      );
    }
    const p = props as AsButton;
    return (
      <button
        {...extraData(props)}
        ref={ref as RefObject<HTMLButtonElement>}
        /* Waiting: a press does nothing — not its handler, and not its form. */
        type={stopped ? 'button' : (p.type ?? 'button')}
        form={p.form}
        name={p.formName}
        value={p.value}
        onClick={stopped ? undefined : p.onClick}
        disabled={p.disabled}
        aria-disabled={waiting || undefined}
        data-waiting={waiting ? '' : undefined}
        aria-busy={working ? true : undefined}
        aria-pressed={p['aria-pressed']}
        aria-expanded={p['aria-expanded']}
        aria-haspopup={p['aria-haspopup']}
        tabIndex={p.tabIndex}
        aria-label={name ?? label}
        title={title ?? name ?? label}
        className={cls}
        data-tone={tone}
        data-main={main ? '' : undefined}
        data-testid={p['data-testid']}
        data-tour={p.tour}
      >
        {inner}
      </button>
    );
  },
);

/* ─── useFitRow — rules 3, 3a and 3b, the fit pass ─────────────────────────
 * Owner 2026-10-07 (corpus BUTTON_RULE, 3a): *"the 3 buttons will all be
 * icons at the same time, or text at the same time or icon with text at the
 * same time. not each"*. So a row has ONE state, written to `data-fit` on the
 * row, tried in order until the row fits:
 *     full  → every button icon + word
 *     word  → every button word only (icons hidden)
 *     icon  → every SECONDARY button icon only; the main verb keeps its word
 *             (rule 3: "the main verb always keeps its word"), shown word-only.
 * Never a mix of secondaries. (Supersedes the prototype's one-at-a-time
 * `fitActs()`.)
 * 3b: a text field in the row (`input` / `textarea` / `[data-fit-field]`) keeps
 * ≥ 60% of the row's width — the hook pins its `min-width: 60%`, and a state
 * only "fits" when the field still has that share. The buttons adapt, never
 * the field.
 * The row is made `min-width: 0` so it can be narrower than its content
 * (otherwise it never overflows and nothing changes). Buttons rendered with
 * `iconOnly` are a deliberate icon toolbar and are left alone. Re-runs when
 * the row resizes and when its children change. */

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export type FitState = 'full' | 'word' | 'icon';
export const FIT_STATES: readonly FitState[] = ['full', 'word', 'icon'] as const;
/** 3b — the share of the row a text field never gives up. */
export const FIELD_FLOOR = 0.6;
const FIELD_SELECTOR = 'input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea, [data-fit-field]';

function applyState(buttons: HTMLElement[], state: FitState): void {
  for (const b of buttons) {
    if (b.hasAttribute('data-fit-pinned')) continue;
    const main = b.classList.contains('ab-main');
    b.classList.remove('icon-only', 'word-only');
    if (state === 'word' || (state === 'icon' && main)) b.classList.add('word-only');
    else if (state === 'icon') b.classList.add('icon-only');
  }
}

function fits(row: HTMLElement, field: HTMLElement | null): boolean {
  if (row.scrollWidth > row.clientWidth + 1) return false;
  if (field && field.offsetWidth + 1 < FIELD_FLOOR * row.clientWidth) return false;
  // An EqualRow's cells are fixed shares of the row, so the ROW never overflows — the word spills inside its own
  // button instead ("Download QR" ran into its edge at 375, 10 Nov). A centred word eats the PADDING first, which
  // `scrollWidth` does not count, so the measure is the content box: a state fits only when every button's icon and
  // word sit inside their own padding.
  // (`?.`: the fit guard drives this pass with a measured fake row that carries only the measures.)
  if (row.hasAttribute?.('data-equal-row')) {
    for (const b of Array.from(row.querySelectorAll<HTMLElement>('.ab'))) {
      if (spillsItsPadding(b)) return false;
    }
  }
  return true;
}

function spillsItsPadding(b: HTMLElement): boolean {
  if (b.scrollWidth > b.clientWidth + 1) return true;
  const cs = getComputedStyle(b);
  const box = b.getBoundingClientRect();
  const left = box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
  const right = box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
  for (const k of Array.from(b.children)) {
    const r = k.getBoundingClientRect();
    if (r.width === 0) continue; // hidden by the state (`.word-only svg`, `.icon-only .lbl`)
    if (r.left < left - 1 || r.right > right + 1) return true;
  }
  return false;
}

/** One fit pass over a row; returns the state it chose. Exported for the guard. */
export function fitRow(row: HTMLElement): FitState {
  const buttons = Array.from(row.querySelectorAll<HTMLElement>('.ab'));
  for (const b of buttons) {
    // A button rendered icon-only (and never touched by the pass) is pinned.
    if (!b.hasAttribute('data-fit-seen')) {
      b.setAttribute('data-fit-seen', '');
      if (b.classList.contains('icon-only')) b.setAttribute('data-fit-pinned', '');
    }
  }
  const field = row.querySelector<HTMLElement>(FIELD_SELECTOR);
  let chosen: FitState = 'icon';
  for (const state of FIT_STATES) {
    applyState(buttons, state);
    if (fits(row, field)) {
      chosen = state;
      break;
    }
  }
  row.setAttribute('data-fit', chosen);
  return chosen;
}

export function useFitRow(ref: RefObject<HTMLElement | null>): void {
  const run = useCallback(() => {
    const row = ref.current;
    if (row) fitRow(row);
  }, [ref]);

  useIsoLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    // A row that cannot shrink never overflows, so the measure would lie
    // (the prototype's `.detail{min-width:0}` bug). Make it shrinkable.
    if (getComputedStyle(row).minWidth === 'auto') row.style.minWidth = '0';
    // 3b — the field holds its 60%; the buttons are what give.
    const field = row.querySelector<HTMLElement>(FIELD_SELECTOR);
    if (field) field.style.minWidth = `${FIELD_FLOOR * 100}%`;
    run();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(run) : null;
    ro?.observe(row);
    const mo = typeof MutationObserver !== 'undefined' ? new MutationObserver(run) : null;
    mo?.observe(row, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', run);
    return () => {
      ro?.disconnect();
      mo?.disconnect();
      window.removeEventListener('resize', run);
    };
  }, [run, ref]);
}

/* ─── EqualRow — rule 5, EQUAL-WEIGHT CHOICES AT EQUAL WIDTHS ─────────────────
 * HOUSE_TEMPLATES T19 (owner 9 Nov, memory `buttons-uniform-rows-balanced`: "uniform buttons, equal-weight choices at
 * equal widths"; DECISION_LOG 2026-11-10 🔘 "UNIFORM ACTIONBUTTONS"): the choices sit in ONE row and every cell is the
 * same width — a grid of equal columns, each button filling its cell (an icon-only one too, `[data-equal-row] > .ab`
 * in globals.css), never a full-width button over odd-width pills. The row fits as ONE (`useFitRow`): icon + word →
 * word → icons on the secondaries, never a mix. The one shape for every such row (the chat cards' `EqualRow` is this).
 * 🔒 lib/equal-weight-choices-sit-at-equal-widths.test.ts */
export const EQUAL_ROW_CLASS = 'grid auto-cols-fr grid-flow-col gap-2';

export function EqualRow({ children, className, data }: { children: ReactNode; className?: string; data?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useFitRow(ref);
  return (
    <div ref={ref} className={className ? `${EQUAL_ROW_CLASS} ${className}` : EQUAL_ROW_CLASS} data-equal-row={data ?? ''}>
      {children}
    </div>
  );
}
