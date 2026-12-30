'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { SENT_FIELD, nextPressIsNew, onFreshSheet } from '@/lib/sent-once-words';

const newId = () => globalThis.crypto?.randomUUID?.() ?? '';

/** The id of an open sheet, for a sheet that builds its own form data. `heard(null)` after a save, else the refusal. */
export function useSentId() {
  const id = useRef('');
  const put = useCallback((fd: FormData) => fd.set(SENT_FIELD, (id.current ||= newId())), []);
  const heard = useCallback((words: string | null) => {
    if (words === null || nextPressIsNew(words)) id.current = '';
  }, []);
  return { put, heard };
}

/**
 * The same id inside a `<form>`. A new one after each save; the same one after a refusal or an answer that never came.
 * `eachAnswer`: a plain form whose page says how it went and never empties itself takes a new id after every answer.
 */
export function SentOnceField({ eachAnswer }: { eachAnswer?: boolean }) {
  const field = useRef<HTMLInputElement>(null);
  const [id, setId] = useState('');
  useEffect(() => {
    const renew = () => setId(newId());
    renew();
    const form = field.current?.form;
    return form ? onFreshSheet(form, renew) : undefined;
  }, []);
  const { pending } = useFormStatus();
  const wasPending = useRef(false);
  useEffect(() => {
    if (eachAnswer && wasPending.current && !pending) setId(newId());
    wasPending.current = pending;
  }, [eachAnswer, pending]);
  return <input ref={field} type="hidden" name={SENT_FIELD} value={id} readOnly />;
}
