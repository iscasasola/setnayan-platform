'use client';

/**
 * overlay-primitives.tsx — the in-page overlay kit for the Living Roster (P1).
 *
 * Everything on the Guests page now happens IN PLACE (no route changes, no
 * native confirm dialogs): a quick-view guest sheet, the invite explainer, and
 * (P2) the inline chip editors all render through these three primitives.
 *
 *  • <Scrim>   — a full-viewport dismiss layer (click / Esc closes).
 *  • <Drawer>  — right slide-in on desktop, bottom sheet on mobile.
 *  • <Popover> — a menu anchored to a trigger element.
 *
 * A11y is delegated to the shared `useModalA11y` hook (focus-in on open, Tab
 * trap, Esc-to-close, body-scroll-lock, focus RESTORED to the trigger on close —
 * so opening/closing the drawer never strands or steals the roster's
 * selection-checkbox focus). Motion uses the `.gl-*` keyframes in globals.css,
 * which the file's universal `prefers-reduced-motion: reduce` block freezes to a
 * still frame — no per-component opt-out needed.
 */

import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { menuNudge, menuRoomOf, menuWidthIn, nudgeUp, placeMenuIn } from '@/lib/menu-place';
import { useModalA11y } from '@/lib/use-modal-a11y';
// <body> on the first draw of a tap. `useModalA11y` looks for its box once per opening: with a host set in an effect and a
// plain `open: true` it found none, and the menu never got Escape or focus (30 Dec 2026).
import { usePortalHost } from '@/lib/use-portal-host';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { OneOpenScope, useOneOpen } from '@/lib/one-open';

// ── Scrim ───────────────────────────────────────────────────────────────────

/**
 * Full-viewport dismiss layer. Rendered as a <button> so keyboard users get a
 * focusable affordance rather than a bare onClick div. `dim` tints it (used
 * behind the drawer); the popover uses a transparent scrim purely to catch
 * outside clicks.
 */
export function Scrim({
  onClose,
  dim = false,
  z = 70,
  label = 'Close',
}: {
  onClose: () => void;
  dim?: boolean;
  z?: number;
  label?: string;
}) {
  /* Behind the drawer: THE shared backdrop (owner 2026-10-25 — fixed, dark and blurred, a drag moves nothing). Behind
     a popover: a clear catcher for the outside tap, as before. */
  if (dim) return <OverlayBackdrop onClose={onClose} label={label} style={{ zIndex: z }} />;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClose}
      className="gl-scrim fixed inset-0"
      style={{ zIndex: z }}
    />
  );
}

// ── Drawer ───────────────────────────────────────────────────────────────────

/**
 * Right slide-in (desktop) / bottom sheet (mobile). Always mounted only while
 * `open` — the parent renders `{open ? <Drawer …/> : null}` — so mount = open
 * and unmount runs `useModalA11y`'s focus-restore.
 *
 * The consumer renders the whole body (including its own header + a close
 * control that calls `onClose`); the drawer just supplies the positioned,
 * a11y-wired shell. `labelledById` must point at a heading inside `children`.
 */
export function Drawer({
  onClose,
  labelledById,
  children,
}: {
  onClose: () => void;
  labelledById: string;
  children: ReactNode;
}) {
  const portal = usePortalHost();
  const ref = useRef<HTMLDivElement>(null);
  useModalA11y({ open: portal !== null, onClose, containerRef: ref });
  if (!portal) return null;

  return createPortal(
    <>
      <Scrim onClose={onClose} dim z={75} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledById}
        className="gl-drawer fixed inset-x-0 bottom-0 z-[80] max-h-[90vh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border border-ink/10 bg-paper p-5 pl-[max(1.25rem,var(--sn-safe-l))] pr-[max(1.25rem,var(--sn-safe-r))] pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-xl outline-none tab:inset-y-0 tab:left-auto tab:right-0 tab:max-h-none tab:w-[min(27.5rem,calc(100vw-3.5rem))] tab:rounded-none tab:rounded-l-2xl"
      >
        {children}
      </div>
    </>,
    portal,
  );
}

// ── Popover ───────────────────────────────────────────────────────────────────

/**
 * A menu anchored under (or above, when it would overflow) a trigger element.
 * Position is measured from `anchorRef` on open and clamped to the viewport.
 * Mounted only while `open`. Focus-trapped + Esc/outside-click closes.
 * (Ships in P1 for P2's inline side/RSVP/role chip editors.)
 */
export function Popover({
  anchorRef,
  onClose,
  labelledById,
  // `menu` is right for the pickers this was built for, but a panel with no
  // choosable item inside it is NOT a menu — LockedChip's trigger advertises
  // `aria-haspopup="dialog"` and a `role="menu"` panel with zero menuitems
  // contradicts it. The trigger and the panel have to agree, so the caller
  // says which this is.
  role = 'menu',
  width = 210,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  labelledById?: string;
  role?: 'menu' | 'dialog';
  width?: number;
  children: ReactNode;
}) {
  const portal = usePortalHost();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight?: number } | null>(null);
  useModalA11y({ open: portal !== null, onClose, containerRef: ref, lockScroll: false });
  // One open at a time (lib/one-open.ts): mounted only while open, so mounting IS
  // opening — it closes any other open dropdown/menu/fold; a picker inside it is
  // its child (the scope below) and leaves it open.
  const oneOpenId = useOneOpen(true, onClose, true);

  // Measure after layout so `ref` height is known for the flip-up clamp.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const el = ref.current;
    if (!anchor || !el) return;
    // Under the anchor, clamped wholly on screen, flipped above when there is
    // no room below — the ONE placement rule (lib/menu-place.ts). Opened from
    // inside a box (`data-menus-open-below`, the guest card's top), it stays
    // between the box's edges and opens BELOW the box, so it covers neither the
    // ticket nor "Tap to view" (owner, live iPhone review 2026-10-04).
    // In a box it never flips over the box (a 375×667 phone, review of #6352):
    // measured at the width it is drawn, the box brought up when two lines do
    // not fit under it, the rest scrolling inside the list.
    let room = menuRoomOf(anchor);
    el.style.width = `${menuWidthIn(width, room)}px`;
    const height = el.offsetHeight;
    if (room) {
      const by = menuNudge(room, { height: window.innerHeight }, height, { boxTop: room.top });
      if (by > 0) {
        nudgeUp(anchor, by);
        room = menuRoomOf(anchor);
      }
    }
    const { left, top, width: placedWidth, maxHeight } = placeMenuIn(
      anchor.getBoundingClientRect(),
      { width: window.innerWidth, height: window.innerHeight },
      { width, height },
      'start',
      room,
    );
    setPos({ left, top, width: placedWidth, maxHeight });
    /*
      🔴 `portal` IS A DEPENDENCY, AND ITS ABSENCE WAS A LIVE BUG. `usePortal`
      is null on the first render (it is set in an effect), so that render
      returns null, this effect finds no `ref.current` and bails — and with
      deps of only [anchorRef, width] it never ran again. Every popover in the
      guest table (Side · RSVP · Role · + group) opened at (-9999,-9999) with
      `visibility: hidden`: in the DOM, focus-trapped, and invisible. Measured
      on the live page 2026-09-21 after the owner asked for the Side cell to
      pop up — it already did, where nobody could see it.
    */
  }, [anchorRef, width, portal]);

  if (!portal) return null;

  return createPortal(
    <>
      <Scrim onClose={onClose} z={78} label="Dismiss menu" />
      <div
        ref={ref}
        role={role}
        aria-labelledby={labelledById}
        className="gl-pop fixed z-[80] overflow-hidden rounded-2xl bg-paper p-1.5 shadow-lg ring-1 ring-ink/10 outline-none"
        style={{
          width: pos?.width ?? width,
          left: pos?.left ?? -9999,
          top: pos?.top ?? -9999,
          // Hidden until measured so it never flashes at (0,0).
          visibility: pos ? 'visible' : 'hidden',
          ...(pos?.maxHeight != null ? { maxHeight: pos.maxHeight, overflowY: 'auto' as const } : {}),
        }}
      >
        <OneOpenScope id={oneOpenId}>{children}</OneOpenScope>
      </div>
    </>,
    portal,
  );
}
