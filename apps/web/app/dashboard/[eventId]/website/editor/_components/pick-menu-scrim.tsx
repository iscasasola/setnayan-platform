'use client';

/**
 * 🌫 The opt-in `dim` of a PickMenu (Simplest Schedule, owner 3 Dec 2026, fault 14): while the list is open the page
 * behind it is dimmed and locked — the house's ONE scrim (`OverlayBackdrop`), at z-[94] under the list's z-[95]. A
 * press on it only closes the list (PickMenu's outside-press ignores `[data-pick-scrim]`, so the click never lands on
 * what is behind). Lives in its own module so `pick-menu.tsx` stays at the size that inlines
 * (`pick-menu-stays-inline.test.ts`).
 */
import { createPortal } from 'react-dom';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';

export function PickScrim({ onClose }: { onClose: () => void }) {
  return createPortal(<OverlayBackdrop onClose={onClose} className="z-[94]" data-pick-scrim="" />, document.body);
}
