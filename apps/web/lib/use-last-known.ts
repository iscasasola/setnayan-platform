import { useRef } from 'react';

/**
 * The value, or the last one that was really read while this one was not. For what is on air: an answer that is missing
 * for one refresh must not blank a running show. A real answer, also a "no", counts at once. With nothing known before,
 * the value stands as it is.
 */
export function useLastKnown<T>(value: T, unread: boolean): T {
  const known = useRef<{ value: T } | null>(null);
  const now = lastKnown(known.current, value, unread);
  known.current = now.known;
  return now.value;
}

export function lastKnown<T>(before: { value: T } | null, value: T, unread: boolean): { value: T; known: { value: T } | null } {
  if (unread) return { value: before ? before.value : value, known: before };
  return { value, known: { value } };
}
