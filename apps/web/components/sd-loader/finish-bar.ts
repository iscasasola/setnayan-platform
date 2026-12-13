/**
 * The bar is honest (owner-approved drawing, 8 Dec 2026): no percent; it creeps (`sd-creep`, CSS) toward — never to —
 * the end while the work runs, and only fills when the work is DONE. This is that last move, shared by <SDLoader>
 * (its `done`) and the app-start splash (`AppInitSplash`, the app is ready): read where the creep is now, stop it, and
 * fill from there in Quick 200. Under reduced motion the bar moves in steps, so it simply snaps full.
 */
import { EASE_SETTLE, QUICK_MS } from '@/lib/motion-table';

export function finishBar(fill: HTMLElement | null): void {
  if (!fill) return;
  const from = getComputedStyle(fill).transform;
  for (const a of fill.getAnimations()) a.cancel();
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reduced) {
    fill.style.transform = 'scaleX(1)';
    return;
  }
  fill.style.transform = 'scaleX(1)';
  fill.animate([{ transform: from && from !== 'none' ? from : 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
    duration: QUICK_MS,
    easing: EASE_SETTLE,
  });
}
