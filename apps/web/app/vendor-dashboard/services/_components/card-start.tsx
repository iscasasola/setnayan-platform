'use client';

/**
 * 🔀 WHERE THIS PAGE STARTED (`lib/card-merge.ts`). Posts, beside the card's boxes, the same boxes as they stood before
 * the first touch, and the card as the server held it. The save tells from them what was changed HERE, and leaves every
 * other part as it stands now. Draws nothing.
 */
import { useEffect, useState, type RefObject } from 'react';
import { CARD_BASE_FIELD, CARD_OPENED_FIELD, boxesOf } from '@/lib/card-merge-fields';

type Typed = HTMLInputElement | HTMLTextAreaElement;
const TYPED = new Set(['text', 'number', 'date', 'time', 'url', 'textarea']);

export function CardStart({
  opened,
  formRef,
  after,
}: {
  opened: string;
  formRef: RefObject<HTMLFormElement | null>;
  /** A form that stays open after its save starts over from here: what was saved. */
  after?: { base: string; opened: string } | null;
}) {
  // Held here, not written into the box: a redraw of the maker puts a hidden box back to what React last gave it.
  const [base, setBase] = useState('');
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const typed = () => Array.from(form.elements).filter((el): el is Typed => TYPED.has((el as Typed).type) && !!(el as Typed).name);
    // Typed before the page was ready: that is a change made here, so the box counts from what it was drawn with.
    const early = new Set(typed().filter((el) => el.value !== el.defaultValue));
    const note = () => {
      const fd = new FormData(form);
      for (const name of new Set(Array.from(early, (el) => el.name))) {
        const boxes = typed().filter((el) => el.name === name);
        fd.delete(name);
        for (const el of boxes) fd.append(name, early.has(el) ? el.defaultValue : el.value);
      }
      fd.delete(CARD_BASE_FIELD);
      fd.delete(CARD_OPENED_FIELD);
      setBase(JSON.stringify(boxesOf(fd)));
    };
    note();
    // Once more at the first touch: the page may still have filled in boxes of its own since. After it, never again.
    const first = () => {
      stop();
      note();
    };
    const on = ['pointerdown', 'keydown', 'beforeinput'] as const;
    const stop = () => on.forEach((t) => document.removeEventListener(t, first, true));
    on.forEach((t) => document.addEventListener(t, first, true));
    return stop;
  }, [formRef]);
  return (
    <>
      <input type="hidden" name={CARD_BASE_FIELD} value={after?.base ?? base} readOnly />
      <input type="hidden" name={CARD_OPENED_FIELD} value={after?.opened ?? opened} readOnly />
    </>
  );
}
