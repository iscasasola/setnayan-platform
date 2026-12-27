'use client';

import { useEffect } from 'react';

/**
 * ZoomGuard — makes the web app feel like a native app by suppressing the
 * browser's pinch-zoom across the whole tree, with ONE carve-out: any element
 * marked `[data-allow-zoom]` (or nested inside one) keeps its gestures — a
 * guest's crowded table map on an iPhone (Android's pinch stays off there: `touch-action` cannot be given back to a
 * part of a page). The printed floor plan zooms itself (`pinch-picture.tsx`). The
 * seat-plan EDITOR does not wear it (owner, 17 Dec 2026): cancelling a WebKit
 * gesture never stops the fingers' pointer events, so its own pinch still runs,
 * while a gesture let through became iOS's page zoom, which took the plan's
 * pinch over and sprang back (`lib/plan-pinch.ts`).
 *
 * WHY a JS guard on top of the root `touch-action: pan-x pan-y` (globals.css):
 *   - Android/Chromium honours `touch-action`, so the CSS alone disables
 *     pinch-zoom there. (We deliberately do NOT use `user-scalable=no` /
 *     `maximum-scale=1` in the viewport meta — that fails the Lighthouse
 *     `meta-viewport` accessibility audit and tanks the CI a11y gate, while
 *     touch-action achieves the same block un-audited.)
 *   - iOS Safari DELIBERATELY IGNORES both the viewport meta and root
 *     touch-action for the user's pinch gesture (accessibility), so CSS cannot
 *     disable pinch on iOS. The reliable lever is preventing WebKit's
 *     non-standard `gesturestart` / `gesturechange` events — and, unlike
 *     clobbering `touchmove`, that does NOT affect scrolling (gesture* events
 *     fire only for pinch/rotate).
 * Double-tap-to-zoom + the 300ms tap delay are also handled by the same root
 * `touch-action: pan-x pan-y` (globals.css), so we don't touch
 * touchmove/scroll here.
 *
 * Scope: touch pinch-zoom only. Desktop keyboard (⌘/Ctrl +/-/0) and trackpad
 * (ctrl+wheel) browser zoom are intentionally LEFT ALONE — those are deliberate
 * accessibility affordances on a pointer device, not the accidental mobile zoom
 * the owner asked to remove.
 *
 * ⚠ Accessibility: this removes WCAG 1.4.4 pinch-to-zoom on content per explicit
 * owner directive (2026-06-15). OS-level zoom (iOS/Android Settings →
 * Accessibility → Zoom) still works as the user fallback.
 *
 * Returns null — it only wires document-level listeners for their lifetime.
 */

// WebKit pinch/rotate events. Not in the standard DOM lib types, so we attach
// them via the string-typed addEventListener overload.
const GESTURE_EVENTS = ['gesturestart', 'gesturechange', 'gestureend'] as const;

export function ZoomGuard() {
  useEffect(() => {
    const inAllowedZone = (target: EventTarget | null): boolean =>
      target instanceof Element && target.closest('[data-allow-zoom]') !== null;

    const onGesture = (e: Event) => {
      // An opt-in zone (a guest's crowded table map) keeps the browser's pinch.
      if (inAllowedZone(e.target)) return;
      e.preventDefault();
    };

    // Non-passive so preventDefault is honoured.
    const opts: AddEventListenerOptions = { passive: false };
    for (const name of GESTURE_EVENTS) {
      document.addEventListener(name, onGesture as EventListener, opts);
    }
    return () => {
      for (const name of GESTURE_EVENTS) {
        document.removeEventListener(name, onGesture as EventListener, opts);
      }
    };
  }, []);

  return null;
}
