/**
 * "Maria & Juan’s wedding" — an event's name with its kind beside it. A name that already says its kind ("Ana’s
 * Christening") is the whole of it, never "Ana’s Christening’s christening". Null while the event has no name.
 */
export function eventNameWithKind(name: string | null | undefined, kind: string): string | null {
  const n = (name ?? '').trim();
  const k = kind.trim().toLowerCase();
  if (!n) return null;
  return !k || n.toLowerCase().split(/[^\p{L}\p{N}]+/u).includes(k.split(/\s+/)[0]!) ? n : `${n}’s ${k}`;
}
