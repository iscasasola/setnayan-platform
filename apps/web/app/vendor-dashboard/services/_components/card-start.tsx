'use client';

/**
 * 🔀 WHERE THIS PAGE STARTED (`lib/card-merge.ts`). Posts, beside the card's boxes, the same boxes as they stood before
 * the first touch, and the card as the server held it. The save tells from them what was changed HERE, and leaves every
 * other part as it stands now. Draws nothing.
 */
import { useEffect, useRef, type RefObject } from 'react';
import { CARD_BASE_FIELD, CARD_OPENED_FIELD, boxesOf } from '@/lib/card-merge-fields';

type Typed = HTMLInputElement | HTMLTextAreaElement;
const TYPED = new Set(['text', 'number', 'date', 'time', 'url', 'textarea']);

export function CardStart({ opened, formRef }: { opened: string; formRef: RefObject<HTMLFormElement | null> }) {
  const base = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = formRef.current;
    if (!form || !base.current) return;
    const typed = () => Array.from(form.elements).filter((el): el is Typed => TYPED.has((el as Typed).type) && !!(el as Typed).name);
    // Typed before the page was ready: that is a change made here, so the box counts from what it was drawn with.
    const early = new Set(typed().filter((el) => el.value !== el.defaultValue));
    const note = () => {
      if (!base.current) return;
      const fd = new FormData(form);
      for (const name of new Set(Array.from(early, (el) => el.name))) {
        const boxes = typed().filter((el) => el.name === name);
        fd.delete(name);
        for (const el of boxes) fd.append(name, early.has(el) ? el.defaultValue : el.value);
      }
      fd.delete(CARD_BASE_FIELD);
      fd.delete(CARD_OPENED_FIELD);
      base.current.value = JSON.stringify(boxesOf(fd));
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
      <input ref={base} type="hidden" name={CARD_BASE_FIELD} defaultValue="" />
      <input type="hidden" name={CARD_OPENED_FIELD} value={opened} readOnly />
    </>
  );
}
