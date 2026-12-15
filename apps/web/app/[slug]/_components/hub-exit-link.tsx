'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/**
 * THE EVENT HUB'S × — "Close — back to Setnayan" — answers the moment it is pressed.
 *
 * 🔁 Live, Admin › Problems (Dec 2026): "Close — back to … button on the event's public page — tapped again and again"
 * (3 times, came back ×1). The × is a plain link to `/`, a whole new page load (the home page, which sends a signed-in
 * person on to their dashboard). On a phone that takes a few seconds, and nothing on the page moved in the meantime —
 * so the guest pressed it again, and again. Now the press is answered at once: the × says its step in words
 * ("Closing…" — the house rule: a busy press says its step, never a spinner), the link says it is busy, and further presses fall through to nothing (the page is already on its way). Coming Back to this
 * page from the browser's memory (bfcache) puts the × back.
 *
 * The server's HTML is byte for byte the link it always was (the guest-page goldens hold it); only a press changes it.
 * 🔒 app/[slug]/_components/every-bar-press-answers.test.ts
 */
export function HubExitLink({ href }: { href: string }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) setLeaving(false);
    };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  return (
    <a
      data-hub-exit=""
      href={href}
      aria-label="Close — back to Setnayan"
      aria-busy={leaving ? true : undefined}
      onClick={(e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (leaving) {
          // Already on its way: a second press would only start the same load again.
          e.preventDefault();
          return;
        }
        setLeaving(true);
      }}
      className={`-ml-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/70 hover:bg-ink/5 hover:text-ink${leaving ? ' w-auto px-3 pointer-events-none bg-ink/5 text-ink' : ''}`}
    >
      {leaving ? (
        <span className="text-xs font-semibold">Closing…</span>
      ) : (
        <X aria-hidden className="h-5 w-5" strokeWidth={2} />
      )}
    </a>
  );
}
