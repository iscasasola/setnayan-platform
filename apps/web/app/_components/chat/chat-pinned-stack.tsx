'use client';

/**
 * 📐 EVERYTHING PINNED ABOVE THE MESSAGES IS ONE STACK, CAPPED AT 4/9 OF THE SCREEN (owner, 9 Nov — corpus fb2217b6).
 *
 * The head, the host strip (`ChatHostStrip`), the Chat · Decisions · Files switch, the file-expiry line and Lane B's
 * pins + Waiting line (the `pins` slot) together never take more than `calc(100dvh * 4 / 9)`, so the messages and the
 * composer always keep at least 5/9.
 *
 * 📌 PINNED STAYS PINNED (owner, 9 Nov, "the pinned on top should stay pinned" — 03-FINAL-RULINGS): the `fixed` part
 * (the who's-here strip and the switch) NEVER scrolls — not with the messages, not inside the stack. Over the cap, only
 * the region BELOW it (`children`: the pins, the Waiting line, the expiry line) scrolls; the messages scroll underneath.
 *
 * The head is not inside this box (it holds ✕ / ‹ and must never scroll away), so the box measures how far its own top
 * sits below the top of the screen — the head and anything else above it — and caps ITSELF at 4/9 minus that, keeping
 * the whole pinned region inside the line. Until it has measured (the server's pass) the cap is the plain 4/9.
 *
 * ✂ WHOLE ROWS ONLY (controller review of #7489, 11 Nov): over the cap the scrolling region stops at the last row
 * boundary that fits, never mid-row — a pin cut in half under the first date divider read as broken, not as "scrolls".
 * The leftover sliver goes back to the messages; the cap is still the ceiling, only rounded DOWN to a row.
 *
 * 🖐 AN OPENED PIN IS WHOLE (walk, 24 Dec 2026). With the summary strip above it, a 360 × 740 phone left the pins 43 px, so
 * "Answer ›" opened "Confirm received · Not received" out of sight: a press that did nothing. While one pin is open the
 * cap gives way to that ONE row, as it already does to the fixed part, up to 4/5 of the screen; folded, 4/9 is back.
 *
 * 👁 ONE ROW ALWAYS SHOWS (same walk). On that phone the fixed part alone filled the 4/9, so "₱17,500 · Answer ›" had no
 * height at all when the chat opened. The first row that waits on you keeps its own height, and the region opens on it.
 *
 * `isolate` gives the stack its own stacking context: nothing pinned can paint over an open panel below it.
 * 🔒 lib/the-pinned-stack-keeps-five-ninths.test.ts
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** The one cap — never written anywhere else. */
export const PINNED_STACK_CAP = 'calc(100dvh * 4 / 9)';
/** Room the stack keeps even under a tall head, so a pin is never cut to nothing (it scrolls instead). */
const PINNED_STACK_FLOOR = '4.5rem';

/** The most an opened pin may stretch the stack to, head included. */
const OPEN_PIN_CAP = 'calc(100dvh * 4 / 5)';

export function pinnedStackMaxHeight(aboveTopPx: number, fixedPx = 0, openPx = 0, rowPx = 0): string {
  const above = Math.max(0, Math.round(aboveTopPx));
  const fixed = Math.max(0, Math.round(fixedPx));
  // 📌 The FIXED part (strip + switch) is never clipped: on a short screen the cap gives way to it, and only the
  // scrolling region below it (the pins) shrinks — to nothing if it must (v8.3 pinned audit, 320×568).
  const open = Math.max(0, Math.ceil(openPx));
  const floor =
    (fixed > 0 ? `${fixed + Math.max(0, Math.ceil(rowPx))}px, ${PINNED_STACK_FLOOR}` : PINNED_STACK_FLOOR) +
    (open > 0 ? `, min(${fixed + open}px, calc(${OPEN_PIN_CAP} - ${above}px))` : '');
  return above > 0 || fixed > 0 || open > 0 ? `max(${floor}, calc(${PINNED_STACK_CAP} - ${above}px))` : PINNED_STACK_CAP;
}

export function ChatPinnedStack({ fixed, children }: { fixed: ReactNode; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(0);
  const fixedRef = useRef<HTMLDivElement>(null);
  const [fixedH, setFixedH] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [rowsH, setRowsH] = useState<number | null>(null);
  const [openH, setOpenH] = useState(0);
  const [rowH, setRowH] = useState(0);
  /** Which row the region was last opened on, so a person's own scroll is never undone. */
  const shownRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      // The distance from the top of the screen to this box: the head (and anything pinned above it). Measured on mount
      // and on a resize — never on scroll, so scrolling never changes the cap.
      const top = el.getBoundingClientRect().top;
      setAbove((was) => (Math.abs(was - top) > 1 ? top : was));
      const h = fixedRef.current?.getBoundingClientRect().height ?? 0;
      setFixedH((was) => (Math.abs(was - h) > 1 ? h : was));
    };
    measure();
    window.addEventListener('resize', measure);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    const head = el.parentElement;
    if (ro && head) ro.observe(head);
    if (ro && fixedRef.current) ro.observe(fixedRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, []);
  // ✂ Round the scrolling region DOWN to the last whole row that fits under the cap (null = everything fits).
  useLayoutEffect(() => {
    const stack = ref.current;
    const sc = scrollRef.current;
    if (!stack || !sc) return;
    const fit = () => {
      const cap = parseFloat(getComputedStyle(stack).maxHeight);
      const fixed = fixedRef.current?.getBoundingClientRect().height ?? 0;
      const room = cap - fixed;
      const opened = sc.querySelector('[data-chat-pin-open]');
      const h = opened?.getBoundingClientRect().height ?? 0;
      setOpenH((was) => (Math.abs(was - h) > 1 ? h : was));
      if (opened && sc.scrollHeight > room + 1) {
        // Its question at the top of the region, its answer under it.
        sc.scrollTop += opened.getBoundingClientRect().top - sc.getBoundingClientRect().top;
        shownRef.current = null;
        return setRowsH(null);
      }
      // The first row that waits on this reader: never without height, and the region opens on it when it would not fit.
      const first = opened ? null : sc.querySelector<HTMLElement>('[data-chat-pin="blocker"], [data-chat-pin="due"]');
      const firstH = first?.getBoundingClientRect().height ?? 0;
      setRowH((was) => (Math.abs(was - firstH) > 1 ? firstH : was));
      if (!Number.isFinite(room) || sc.scrollHeight <= room + 1) return setRowsH(null);
      const contentTop = sc.getBoundingClientRect().top - sc.scrollTop;
      const firstBox = first?.getBoundingClientRect();
      const from = firstBox && firstBox.bottom - contentTop > room + 0.5 ? firstBox.top - contentTop : 0;
      const key = `${first?.dataset.chatPinKey ?? ''}:${from > 0}`;
      if (first && shownRef.current !== key) {
        sc.scrollTop = from;
        shownRef.current = key;
      }
      const top = contentTop + from;
      let best = 0;
      for (const el of sc.querySelectorAll('li, button')) {
        const b = el.getBoundingClientRect();
        if (b.height === 0) continue;
        const bottom = b.bottom - top;
        if (bottom <= room + 0.5 && bottom > best) best = bottom;
      }
      // No row fits whole (a very short screen): keep the plain cap — it scrolls.
      setRowsH(best >= 40 ? Math.floor(best) : null);
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit);
    ro.observe(stack);
    for (const child of sc.children) ro.observe(child);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [above, fixedH, openH, rowH]);
  return (
    <div
      ref={ref}
      className="isolate flex shrink-0 flex-col overflow-hidden"
      style={{ maxHeight: pinnedStackMaxHeight(above, fixedH, openH, rowH) }}
      data-chat-pinned-stack=""
    >
      <div ref={fixedRef} className="shrink-0" data-chat-pinned-fixed="">
        {fixed}
      </div>
      {children ? (
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          style={rowsH != null ? { maxHeight: rowsH } : undefined}
          data-chat-pinned-scroll=""
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
