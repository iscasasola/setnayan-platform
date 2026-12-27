'use client';

import { useCallback, useEffect, useRef } from 'react';
import { withSignal } from '@/lib/signal-back';

/** `go`, behind {@link withSignal}: asked again while one is still waiting, it stays one. Dropped when the page leaves. */
export function useWithSignal(go: () => void): () => void {
  const goRef = useRef(go);
  goRef.current = go;
  const stop = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );
  return useCallback(() => {
    if (stop.current) return;
    stop.current = withSignal(() => {
      stop.current = null;
      goRef.current();
    });
  }, []);
}
