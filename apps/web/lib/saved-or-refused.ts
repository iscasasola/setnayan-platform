/**
 * Did the save land? The server's answers come in three shapes: `{ ok }`, `{ status }` and `{ error }`. A refusal is an
 * answer too, so "it came back" is not "it saved": the shared "Saved" beat asks this before it is shown. A status nobody
 * listed here says nothing rather than "Saved".
 */
const SAVED_STATUSES: ReadonlySet<string> = new Set([
  'ok', 'saved', 'sent', 'created', 'updated', 'requested', 'lock_requested', 'pending', 'considering', 'acknowledged', 'cancelled', 'completed', 'in_review',
]);

export function saveLanded(result: unknown): boolean {
  if (result === false) return false;
  if (typeof result !== 'object' || result === null) return true;
  const r = result as { ok?: unknown; status?: unknown; error?: unknown };
  if ('ok' in r) return r.ok === true;
  if (r.error) return false;
  return typeof r.status === 'string' ? SAVED_STATUSES.has(r.status) : true;
}
