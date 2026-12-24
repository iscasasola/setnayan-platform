'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CANT_CHAPTER_FIELD } from '@/lib/invitation-chapters';
import { declinesEveryPart } from '@/lib/reply-terms';

/**
 * A GUEST WHO DECLINES IS NOT ASKED TO TICK THE TERMS (owner 2026-12-24: "remove the Terms tick for guests who
 * decline"). `submitInviteReply` already saves a decline without it; this makes the screen agree.
 *
 *  - The server always draws the tick, and it leaves only once the form says "no". So a page without script never
 *    loses the tick a yes needs.
 *  - It is taken OUT, not hidden: a hidden required box stops Send with nothing on screen to say why. Changing back to
 *    yes draws it again, unticked.
 *  - "I can't make it" to only SOME parts is still a guest who is coming, so they are still asked.
 *  - The Privacy Notice link stays, with nothing to tick: a decline can still carry a number and a note.
 */
export function TermsUnlessDeclining({ parts, instead, children }: { parts: number; instead: ReactNode; children: ReactNode }) {
  const here = useRef<HTMLDivElement>(null);
  const [declining, setDeclining] = useState(false);
  useEffect(() => {
    const form = here.current?.closest('form');
    if (!form) return;
    const read = () => {
      const data = new FormData(form);
      setDeclining(declinesEveryPart(data.get('rsvp_status'), data.getAll(CANT_CHAPTER_FIELD).length, parts));
    };
    read();
    form.addEventListener('change', read);
    return () => form.removeEventListener('change', read);
  }, [parts]);
  return <div ref={here}>{declining ? instead : children}</div>;
}
