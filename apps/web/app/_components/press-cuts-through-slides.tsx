'use client';

import { useEffect } from 'react';
import { installPressCutsThroughSlides } from '@/lib/press-cuts-through-a-slide';

/**
 * PressCutsThroughSlides — a press during a page slide ends the slide and reaches the button under the finger,
 * instead of landing on `<html>` and doing nothing (owner 9 Dec 2026: "it is on the second click before I see them
 * respond"). Mounted ONCE, in the root layout, beside `NavSlideController`. The rule and the measurements are in
 * `lib/press-cuts-through-a-slide.ts`.
 */
export function PressCutsThroughSlides() {
  useEffect(() => installPressCutsThroughSlides(window), []);
  return null;
}
