'use client';

/**
 * 🪟 THE ONE FLOATING SPOT — is it free for a question right now? (owner approved 3 Dec 2026, corpus
 * `prototypes/floating_notice_card_2026-12-03/` § 4 "Who wins the one spot").
 *
 * The rule is pure (`floatingSpotHolder`, `lib/notices.ts`); this reads the page for it, only while a question waits:
 *   · the update card is up (`[data-stale-tab-notice]` / `[data-stale-tab-lift]` holding its notice) → it wins;
 *   · a toast is up (`[data-toast]`, `[data-peek-toast]`) → the question waits for it to leave;
 *   · a sheet, a popup, the full-screen chat or a Maker covers the page (`LAYER_OVER_THE_PAGE`, the update card's own
 *     test, `aLayerCoversThePage`) → never over it, never arriving while one is open;
 *   · the page holds it (`[data-floating-ask-wait]` — Guests › Seats while editing waits until Done);
 *   · a text box has focus → the keyboard may be up; the card never covers the composer.
 * Read at most once a frame, on what can change it: nodes coming and going, a layer's mark, focus, a resize.
 */

import { useEffect, useState } from 'react';
import { LAYER_ATTRIBUTES, LAYER_OVER_THE_PAGE, MODAL_LAYER, aLayerCoversThePage, type DrawnLayer } from '@/lib/build-version';
import { floatingSpotHolder } from '@/lib/notices';

/** The update card holding its notice — in its floating place, or lifted over a sheet. */
export const UPDATE_CARD_UP = '[data-stale-tab-notice] [data-inline-notice], [data-stale-tab-lift] [data-inline-notice]';
/** Any toast on screen: the provider's pills and the peek toast. */
export const TOAST_UP = '[data-toast], [data-peek-toast]';
/** A page that asks the question to wait (Seats while editing). */
export const ASK_WAIT = '[data-floating-ask-wait]';

function typingNow(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el as HTMLInputElement).type;
  return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden'].includes(type);
}

function coveredNow(): boolean {
  const layers: DrawnLayer[] = Array.from(document.querySelectorAll(LAYER_OVER_THE_PAGE)).map((el) => {
    const cs = window.getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      modal: el.matches(MODAL_LAYER),
      sendRun: false,
      position: cs.position,
      display: cs.display,
      visibility: cs.visibility,
      width: r.width,
      height: r.height,
      headBottom: null,
    };
  });
  return aLayerCoversThePage(layers);
}

/** True while the waiting question may take the floating spot. `waiting` false → nothing is watched. */
export function useFloatingSpotFree(waiting: boolean): boolean {
  const [free, setFree] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setFree(false);
      return;
    }
    let frame = 0;
    const read = () => {
      frame = 0;
      const holder = floatingSpotHolder({
        updateCard: document.querySelector(UPDATE_CARD_UP) !== null,
        toast: document.querySelector(TOAST_UP) !== null,
        question: true,
        covered: coveredNow(),
        held: document.querySelector(ASK_WAIT) !== null,
        typing: typingNow(),
      });
      setFree(holder === 'question');
    };
    const soon = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    const watch = new MutationObserver(soon);
    watch.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [...LAYER_ATTRIBUTES, 'data-floating-ask-wait', 'data-leaving'],
    });
    document.addEventListener('focusin', soon);
    document.addEventListener('focusout', soon);
    window.addEventListener('resize', soon);
    return () => {
      watch.disconnect();
      document.removeEventListener('focusin', soon);
      document.removeEventListener('focusout', soon);
      window.removeEventListener('resize', soon);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [waiting]);
  return free;
}

/** A floating thumb row (the shared `<ThumbRow>`'s data handle). */
export const THUMB_ROW = '[data-thumb-row]';
/** The breath between the card and whatever stands at the screen's foot, in px. */
export const ASK_BREATH = 16;

/**
 * How far above the screen's foot the card must stand to clear the floating thumb rows that sit in the LOWER half of the
 * screen (Guests' search row on a phone, the seat plan's corner rounds on a desk), plus the 16 px breath — measured off
 * the rows themselves (`floorLiftPx`). Not `--sn-thumb-room`: a row drawn in the pinned TOP row from 1024 (Guests ›
 * List's search) sits inside a top-pinned fixed block, and that token reads it as ~950 px of foot.
 */
export function floorLiftPx(rows: readonly { top: number; width: number; height: number }[], viewport: number): number {
  let lift = 0;
  for (const r of rows) {
    if (!(r.width > 0 && r.height > 0) || r.top < viewport / 2 || r.top >= viewport) continue;
    lift = Math.max(lift, Math.ceil(viewport - r.top) + ASK_BREATH);
  }
  return lift;
}

/** The card's lift off the screen's foot (`--sn-ask-lift`), read while it shows: rows come, go and slide. */
export function useFloorLift(active: boolean): number {
  const [lift, setLift] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const rows = Array.from(document.querySelectorAll(THUMB_ROW)).map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, width: r.width, height: r.height };
      });
      setLift(floorLiftPx(rows, window.innerHeight));
    };
    const soon = () => {
      if (!frame) frame = window.requestAnimationFrame(read);
    };
    read();
    const watch = new MutationObserver(soon);
    watch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-on', 'style', 'class'] });
    window.addEventListener('resize', soon);
    window.addEventListener('scroll', soon, { passive: true });
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', soon);
      window.removeEventListener('scroll', soon);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active]);
  return lift;
}
