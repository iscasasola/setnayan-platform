'use client';

/**
 * <InfoTip> — THE ONE `(i)`. Secondary text lives behind it (design brief
 * 2026-09-24 §2: "hide all secondary details … inside clean, interactive info
 * icons"). Read build-sessions/DESIGN-FOUNDATION.md before using it.
 *
 * 🔑 IT RENDERS ITS OWN LABEL, AND THE LABEL IS REQUIRED. A lone circle was
 * retired on 2026-08-21 (the PageMasthead ruling) and the owner re-affirmed it
 * on 2026-09-24: an `(i)` sits beside a visible label. Making the label a
 * required prop that this component prints is what makes a lone circle
 * impossible to write, instead of merely discouraged.
 *
 *     <InfoTip label="Budget">What counts toward the total.</InfoTip>
 *     <InfoTip label="Your inspirations" labelAs="h2" labelClassName="…">…</InfoTip>
 *
 * Generalised from the mood board's `InfoButton` (2026-09-03), whose docblock
 * said it would be extracted once a second surface needed it. That file is
 * gone; the mood board renders this one.
 *
 * Behaviour (the decisions are `info-tip-state.ts`, executed by its test):
 * hover opens for a mouse, a tap/click pins, Esc and an outside press close.
 * The popover is borderless glass (`.sn-tip` + `.sn-glass-bare`) — the owner's
 * "glass layers drop their hairline". The trigger keeps its round hairline: it
 * is a control, and controls keep their radius (owner, 2026-09-24).
 *
 * 🎯 THIS IS THE ONE ⓘ LOOK (owner 2026-10-25, *"the (i) is not consistent across the app"*): grey ink at rest — an
 * ink/25 hairline, a 10-px semibold ink/55 "i" — and `terracotta` only while hovered or open (on a guest page that is
 * the couple's own colour: every hub look moves it). `<Explain>` and every hand-drawn ⓘ copy these classes;
 * `there-is-one-info-dot.test.ts` reads them from HERE, so change the look in this file and every ⓘ is held to it.
 *
 * 👆 THE CIRCLE IS DRAWN 16 PX AND PRESSES AT 46 × 46: `.sn-dot-btn`'s invisible
 * `::after` halo (`globals.css`) reaches the 44-px floor around it, so the drawing
 * never grows (sweep 2026-10-19 B11; `lib/the-shared-controls-press-at-44.test.ts`).
 * Do not give the button `overflow-hidden` — it would clip its own press.
 *
 * Only put here what a person does NOT need before acting. Costs, dates,
 * balances, errors and consequences stay on the page.
 */

import { useEffect, useId, useLayoutEffect, useReducer, useRef, type ReactNode } from 'react';
import { TIP_CLOSED, tipReducer } from './info-tip-state';
import { useOneOpen } from '@/lib/one-open';

type LabelTag = 'span' | 'p' | 'h2' | 'h3' | 'h4';

export type InfoTipProps = {
  /** The VISIBLE label the `(i)` sits beside. Printed by this component. */
  label: string;
  /**
   * The same label with its own emphasis (a bold name, a coloured stance — the notification's place line, owner
   * 2026-11-13). Printed INSTEAD of `label`'s text; `label` stays required; the `(i)` is named by the printed words. Never empty.
   */
  labelNode?: ReactNode;
  /** What the popover says. Short — a sentence or two, never a manual. */
  children: ReactNode;
  /** Element the label renders as. A heading makes the label the section title. */
  labelAs?: LabelTag;
  labelClassName?: string;
  /** `id` for the label element — so a region can be `aria-labelledby` it. */
  labelId?: string;
  /** Accessible name of the `(i)` button. Defaults to `About <label>`. */
  ariaLabel?: string;
  /** Which edge the popover hangs from. `start` near a left edge, `end` near a right one. */
  align?: 'center' | 'start' | 'end';
  className?: string;
};

export function InfoTip({
  label,
  labelNode,
  children,
  labelAs = 'span',
  labelClassName,
  labelId,
  ariaLabel,
  align = 'center',
  className,
}: InfoTipProps) {
  const [state, dispatch] = useReducer(tipReducer, TIP_CLOSED);
  const rootRef = useRef<HTMLElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const tipId = useId();
  // 🔊 With a `labelNode` the (i) is read aloud as "About" plus the words on the screen: a hand-copied `label` cannot carry
  // a name or a number that is only known when the page is drawn ("About Your set, because …").
  const btnId = `${tipId}b`;
  const ownLabelId = `${tipId}l`;
  // One open at a time (lib/one-open.ts): a tap-PINNED tip is an open popover —
  // pinning it closes any other open dropdown/menu/fold, and one opening closes
  // it. A mouse hover-peek is not an "open" and never closes anything.
  useOneOpen(state.pinned, () => dispatch({ type: 'outside' }));

  useEffect(() => {
    if (!state.open) return;
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current?.contains(e.target as Node)) return;
      dispatch({ type: 'outside' });
    }
    // Escape peels ONE layer. `useModalA11y` listens on `document` in the
    // capture phase and stops the event, so a tip inside a modal or sheet would
    // never hear it and the whole panel would close instead. Listening on
    // `window` in capture runs first; an open tip takes the keystroke.
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      dispatch({ type: 'escape' });
      btnRef.current?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [state.open]);

  // 📱 AN OPEN BUBBLE STAYS ON THE SCREEN (Build 5 Lane R, 2026-11-10). A bubble hangs from its (i), so on a 320-px
  // phone an (i) 54 px in ran its 288-px bubble 18 px past the right edge — the last words were cut off. On open,
  // measure it and slide it back inside a 16-px gutter (`--sn-tip-nudge`, read by `.sn-tip`'s `translate`).
  // Measured from LAYOUT (offsets), never from the on-screen rect: mid-fade the rect still carries the last nudge.
  // 📵 The nudge MOVES THE BOX (a margin, `.sn-tip`), never only its picture (16 Dec): a `translate` nudge left the
  // un-slid box laid out past the edge — on a phone the page grew to 487 px in a 390-px screen while a tip by the right
  // edge was open (Budget › About Agreed). So the old nudge comes off before measuring, and is set before paint.
  // 🔒 lib/a-closed-tip-takes-no-room.test.ts
  useLayoutEffect(() => {
    const tip = tipRef.current;
    const root = rootRef.current;
    if (!state.open || !tip || !root) return;
    tip.style.removeProperty('--sn-tip-nudge');
    const w = tip.offsetWidth;
    const left = root.getBoundingClientRect().left + tip.offsetLeft - (align === 'center' ? w / 2 : 0);
    const vw = document.documentElement.clientWidth;
    const nudge = left + w > vw - 16 ? vw - 16 - (left + w) : left < 16 ? 16 - left : 0;
    if (nudge) tip.style.setProperty('--sn-tip-nudge', `${Math.round(nudge)}px`);
    else tip.style.removeProperty('--sn-tip-nudge');
  }, [state.open, align]);

  // A block label (heading or paragraph) needs a block wrapper — a <span>
  // around an <h2> or a <p> is invalid HTML.
  const block = labelAs !== 'span';
  const Wrapper = block ? 'div' : 'span';
  const Label = labelAs;

  return (
    <Wrapper
      ref={rootRef as never}
      className={`relative ${block ? 'flex' : 'inline-flex'} items-center gap-1.5${className ? ` ${className}` : ''}`}
      onPointerEnter={(e) => dispatch({ type: 'pointerenter', pointerType: e.pointerType })}
      onPointerLeave={(e) => dispatch({ type: 'pointerleave', pointerType: e.pointerType })}
    >
      <Label id={labelId ?? (labelNode ? ownLabelId : undefined)} className={labelClassName}>
        {labelNode ?? label}
      </Label>
      <button
        ref={btnRef}
        type="button"
        id={labelNode && !ariaLabel ? btnId : undefined}
        aria-label={ariaLabel ?? (labelNode ? 'About' : `About ${label}`)}
        aria-labelledby={labelNode && !ariaLabel ? `${btnId} ${labelId ?? ownLabelId}` : undefined}
        aria-expanded={state.open}
        aria-describedby={tipId}
        onClick={() => dispatch({ type: 'click' })}
        onFocus={() => dispatch({ type: 'focus' })}
        onBlur={() => dispatch({ type: 'blur' })}
        className="sn-press sn-press-ring sn-dot-btn inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ink/25 text-[10px] font-semibold leading-none text-ink/55 transition-all duration-sn-control ease-sn hover:border-terracotta hover:text-terracotta aria-expanded:border-terracotta aria-expanded:text-terracotta"
      >
        <span aria-hidden="true">i</span>
      </button>
      <span
        ref={tipRef}
        id={tipId}
        role="tooltip"
        className="sn-tip"
        data-open={state.open ? 'true' : 'false'}
        data-align={align}
      >
        <span className="sn-tip-body sn-glass-bare block">{children}</span>
      </span>
    </Wrapper>
  );
}
