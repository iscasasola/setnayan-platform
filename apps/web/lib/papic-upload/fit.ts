// lib/papic-upload/fit.ts — the one fit rule for every copy the phone makes, on the page (prepare.ts) or in the
// copy-maker worker (pieces.worker.ts). Pure: no DOM, so a worker imports it without pulling the page's helpers.

/** Fit (w, h) inside a long edge, never enlarging. */
export function fitLongEdge(w: number, h: number, edge: number): { w: number; h: number } {
  const long = Math.max(w, h);
  if (long <= edge || long === 0) return { w, h };
  const k = edge / long;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
