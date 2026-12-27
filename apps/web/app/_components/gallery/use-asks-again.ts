'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { withSignal } from '@/lib/signal-back';

/**
 * 🖼 A PICTURE THAT FAILS ASKS ONCE MORE (27 Dec 2026). The addresses of the Hub's photos end after an hour; a page left
 * open keeps the ones it was drawn with. When the picture at `url` does not load, `fresh` (an address of ours that sends
 * on to a new one) takes its place: ONCE per address, so a photo that is really gone is asked for once and left. With
 * no signal it waits, and asks when our server answers again (`withSignal`, one question for the whole page).
 *
 * `fresh` null: nothing to ask, the picture stays as it is.
 */
export function useAsksAgain(url: string, fresh: string | null) {
  /** The address that failed and is asked for again. A page drawn again brings a new `url`, and starts afresh. */
  const [again, setAgain] = useState<string | null>(null);
  const failed = useRef<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const ref = useRef<HTMLImageElement>(null);

  const onError = useCallback(() => {
    if (!fresh || !url || failed.current === url) return;
    failed.current = url;
    stop.current?.();
    stop.current = withSignal(() => setAgain(url));
  }, [url, fresh]);

  // A picture that failed before this page was listening (it is drawn by the server) told nobody.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.currentSrc !== '' && img.naturalWidth === 0) onError();
  }, [onError]);
  useEffect(() => () => stop.current?.(), []);

  return { src: again === url && fresh ? fresh : url, onError, ref };
}
