'use client';

import { useRef, useState, type MouseEvent } from 'react';
import { NEEDS_INTERNET_TAP } from '@/lib/needs-internet';
import { ourServerAnswers } from '@/lib/signal-back';

/** How long a press waits for our server, while the door says it is opening. */
export const STORY_WAITS_MS = 6_000;

/** May the press leave the camera? Offline is answered at once; otherwise our server is asked. */
export async function storyPressMayLeave(
  online: boolean,
  answers: (ms: number) => Promise<boolean> = ourServerAnswers,
): Promise<boolean> {
  return online ? answers(STORY_WAITS_MS) : false;
}

/**
 * 📶 "Make yours" on the win card. It opens a page of ours, and a camera that is left cannot open again without a
 * signal: so the press asks first, and without an answer it says so here and the camera stays.
 */
export function StoryDoor({ href }: { href: string }) {
  const [says, setSays] = useState<'opening' | 'no-signal' | null>(null);
  const asking = useRef(false);
  const press = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (asking.current) return;
    asking.current = true;
    setSays('opening');
    void storyPressMayLeave(navigator.onLine !== false).then((go) => {
      asking.current = false;
      if (go) window.location.assign(href);
      else setSays('no-signal');
    });
  };
  return (
    <>
      <a href={href} className="pc-reward" onClick={press} aria-busy={says === 'opening' || undefined}>
        {says === 'opening' ? 'Opening…' : 'You earned a Story. Make yours'}
      </a>
      {says === 'no-signal' ? (
        <p className="pc-tally" role="status">
          {NEEDS_INTERNET_TAP}
        </p>
      ) : null}
    </>
  );
}
