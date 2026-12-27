'use client';

import { useEffect, useRef, useState } from 'react';
import { useWithSignal } from '@/lib/use-with-signal';
import { watchScreen, type Drawable, type ScreenWatch } from './watch-screen';

/** What the TV shows now, and whether the last ask got an answer. The asking itself is `watchScreen`. */
export function useScreenNow(drawn: Drawable, stamp: string, redraw: () => void): { now: Drawable; unanswered: boolean } {
  const [now, setNow] = useState<Drawable>(drawn);
  const [unanswered, setUnanswered] = useState(false);
  const redrawWithSignal = useWithSignal(redraw);
  const watch = useRef<ScreenWatch | null>(null);

  useEffect(() => {
    watch.current = {
      stamp,
      redrawnAt: Date.now(),
      picture: setNow,
      answered: (yes) => setUnanswered(!yes),
      redraw: redrawWithSignal,
    };
    return watchScreen(watch.current);
    // The stamp it starts with; a page drawn again hands over the next one below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redrawWithSignal]);

  // A whole page drawn again is the newest word.
  useEffect(() => {
    if (watch.current) {
      watch.current.stamp = stamp;
      watch.current.redrawnAt = Date.now();
    }
    setNow(drawn);
  }, [drawn, stamp]);

  return { now, unanswered };
}
