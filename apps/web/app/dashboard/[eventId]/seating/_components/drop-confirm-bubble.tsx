'use client';

/**
 * The universal confirm-on-drop bubble (owner 2026-07-17 · Seat_Plan_2D3D
 * _Alignment_Directive → "Confirm-on-drop + universal draggability"). Shown at
 * the drop point on release, in BOTH the 2D editor and the 3D lab, for every
 * draggable element (tables, stage, dance floor, entrance, …). ONE component,
 * both projections.
 *
 * - `confirm` → "Drop here?" with ✓ (persist) and ✗ (snap back to drag-start).
 * - `reject`  → the named refusal ("This area intersects with {name} — please
 *   choose a different area", or the walkway variant) with ✗ only. The element
 *   has already snapped back; the bubble explains why.
 *
 * Esc cancels either state. ONE FLOATING THING AT A TIME (owner 10 Dec 2026, *"this menu did not disappear when i had
 * other menus opened. if we have a different element working on, that menu should be gone."*): the bubble joins
 * `lib/one-open.ts`, so another menu, sheet, picker, search or piece opening closes it — and closed that way it is a
 * CANCEL (the piece snaps back to where the drag started), never a silent drop. Its own opening closes what was open. Anchored BESIDE the drop point (offset right, or
 * left near the right edge; above, or below near the top edge) so it never
 * occludes the element it's asking about — the Context Dock's occlusion-flip
 * thinking. Not a modal: the canvas stays live behind it. ≥44px touch targets;
 * appearance respects `prefers-reduced-motion` (motion-safe only).
 *
 * Positioned by client coords RELATIVE to its projection container, which must
 * be `position: relative`. The caller passes `flipX` / `flipY` when the point is
 * near the right / top edge so the bubble stays in view.
 */

import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useOneOpen } from '@/lib/one-open';

export type DropConfirmState =
  | { kind: 'confirm'; x: number; y: number; flipX?: boolean; flipY?: boolean }
  | { kind: 'reject'; x: number; y: number; message: string; flipX?: boolean; flipY?: boolean };

export function DropConfirmBubble({
  state,
  onConfirm,
  onCancel,
}: {
  state: DropConfirmState | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  useOneOpen(state !== null, () => onCancel());
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, onCancel]);

  if (!state) return null;
  const reject = state.kind === 'reject';
  // Anchor beside the point: default up-and-right; flip toward the interior near
  // the container's right / top edges so the bubble is never clipped and never
  // sits on top of the element.
  const tx = state.flipX ? 'translate-x-[calc(-100%-0.75rem)]' : 'translate-x-3';
  const ty = state.flipY ? 'translate-y-3' : 'translate-y-[calc(-100%-0.75rem)]';
  return (
    <div
      className="pointer-events-none absolute z-50"
      style={{ left: state.x, top: state.y }}
      role="dialog"
      aria-live="assertive"
    >
      <div
        // Keep taps on the bubble from starting a canvas pan / raycast beneath it
        // (it renders inside the 2D canvas container).
        onPointerDown={(e) => e.stopPropagation()}
        className={`pointer-events-auto ${tx} ${ty} flex w-[max-content] max-w-60 flex-col gap-2 rounded-2xl bg-cream px-3 py-2.5 text-ink shadow-xl ring-1 ring-ink/10 motion-safe:transition-opacity`}
      >
        <p className="text-xs font-medium leading-snug">
          {reject ? state.message : 'Drop here?'}
        </p>
        <div className="flex items-center gap-2">
          {!reject ? (
            <ActionButton tone="brand" main icon={Check} label="Drop here" name="Confirm drop" onClick={onConfirm} className="flex-1" />
          ) : null}
          <ActionButton tone="neutral" icon={X} label={reject ? 'OK' : 'Cancel'} name={reject ? 'Dismiss' : 'Cancel drop'} onClick={onCancel} className={reject ? 'flex-1' : ''} />
        </div>
      </div>
    </div>
  );
}
