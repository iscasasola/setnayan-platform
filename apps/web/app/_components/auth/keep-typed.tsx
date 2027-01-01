'use client';

/**
 * KeepTyped — a refused sign-up keeps what the person typed (walk, 1 Jan 2027: after "The email did not go out" the
 * email and the Terms tick were gone). Sits inside the sign-up form; draws nothing.
 *
 * On submit it keeps the email, the person's own Terms tick and "Stay signed in" in this tab only
 * (`lib/sign-in-typed-email.ts`), never the password and never the URL. On the page that says why it was refused it
 * puts them back. A visit with no refusal wipes them: on a shared phone, one person's tick is never another's.
 */
import { useEffect, useRef } from 'react';
import { recallTypedSignup, rememberTypedSignup, type TypedSignup } from '@/lib/sign-in-typed-email';
import { TERMS_VERSION } from '@/lib/terms-agreement';

/** Put a value in a box the way a person does, so whatever listens to the box hears it. */
function press(box: HTMLInputElement, checked: boolean) {
  if (box.checked === checked) return;
  box.checked = checked;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

export function KeepTyped({ refused, termsBoxId }: { refused: boolean; termsBoxId: string }) {
  const here = useRef<HTMLSpanElement>(null);
  const refusedNow = useRef(refused);
  refusedNow.current = refused;
  const kept = useRef<TypedSignup | null>(null);

  useEffect(() => {
    const form = here.current?.closest('form');
    if (!form) return;
    const box = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
    // The Terms box sits outside the form and belongs to it by `form=`.
    const terms = () => document.getElementById(termsBoxId) as HTMLInputElement | null;

    const putBack = () => {
      const typed = recallTypedSignup() ?? kept.current;
      if (!refusedNow.current || !typed) return;
      kept.current = typed;
      const email = box('email');
      // Over an address the page itself filled in, never over one typed since.
      if (email && typed.email && email.value === email.defaultValue) {
        email.value = typed.email;
        email.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const t = terms();
      if (t && typed.termsVersion === TERMS_VERSION) press(t, true);
      const remember = box('remember');
      if (remember && typed.remember !== null) press(remember, typed.remember);
    };
    const onSubmit = () => {
      rememberTypedSignup({
        email: box('email')?.value.trim() ?? '',
        termsVersion: terms()?.checked ? TERMS_VERSION : null,
        remember: box('remember')?.checked ?? null,
      });
    };
    // React empties a form once its action answers; `reset` fires just before the boxes clear.
    let after = 0;
    const onReset = () => {
      after = window.setTimeout(putBack, 0);
    };

    putBack();
    form.addEventListener('submit', onSubmit);
    form.addEventListener('reset', onReset);
    return () => {
      window.clearTimeout(after);
      form.removeEventListener('submit', onSubmit);
      form.removeEventListener('reset', onReset);
    };
  }, [refused, termsBoxId]);

  return <span ref={here} hidden />;
}
