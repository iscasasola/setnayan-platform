// lib/papic-retro-stamp.ts — Retro's amber date stamp, the one painter for the page's canvas (develop.ts) and the
// develop worker's OffscreenCanvas (develop.worker.ts). No DOM at module level, so a worker can import it.

import { retroStampDate } from '@/lib/papic-photo-styles';

/**
 * Retro's date back (spec 2026-07-21 § 4): amber with a slight bloom, lower right,
 * monospace with letter-spacing — an LED exposing the film. RETRO ONLY, never wrapped.
 */
export function drawRetroStamp(canvas: HTMLCanvasElement | OffscreenCanvas, label: string, capturedAtMs: number): void {
  const c = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!c || !canvas.width || !canvas.height) return;
  const s = Math.min(canvas.width, canvas.height) / 720;
  const size = Math.max(10, Math.round(21 * s));
  c.save();
  c.textAlign = 'right';
  c.textBaseline = 'alphabetic';
  c.font = `700 ${size}px "Courier New", ui-monospace, monospace`;
  try {
    (c as { letterSpacing?: string }).letterSpacing = `${(2.5 * s).toFixed(1)}px`;
  } catch {
    /* older browsers draw without spacing */
  }
  c.shadowColor = 'rgba(255,120,20,.95)';
  c.shadowBlur = 9 * s;
  c.fillStyle = '#ffb347';
  const right = canvas.width - 30 * s;
  const bottom = canvas.height - 30 * s;
  c.fillText(retroStampDate(capturedAtMs), right, bottom);
  if (label) c.fillText(label, right, bottom - 28 * s);
  c.restore();
}

