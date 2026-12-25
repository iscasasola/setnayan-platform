'use client';

import { useRef, type FormEvent, type ReactNode } from 'react';
import { useConfirm } from '@/app/_components/confirm-dialog';

/**
 * 👥 "NOT COMING AFTER ALL?" ASKS ONCE WHEN IT TAKES SOMEONE ELSE WITH IT (guest walk, 25 Dec 2026).
 *
 * A guest's no also marks the plus-ones they named as not coming (`declineTheirPlusOnes`, actions.ts), and that button
 * said nothing about them: one tap, and Ana lost her place too. With names to lose, the press is held, they are named,
 * and it goes only on a yes. The button is drawn inside this only when there are names, so with none it stays one tap.
 *
 * The press is caught on its way DOWN (`onSubmitCapture`), before the reply form's own send hears it, and pressed again
 * once answered. Without a script the form still posts, as it always did.
 */
export function AskBeforeTheyLeave({ names, children }: { names: readonly string[]; children: ReactNode }) {
  const { confirm, dialog } = useConfirm();
  const agreed = useRef(false);

  const onSubmitCapture = (e: FormEvent<HTMLDivElement>) => {
    if (agreed.current) {
      agreed.current = false;
      return;
    }
    const form = e.target as HTMLFormElement;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    e.preventDefault();
    e.stopPropagation();
    void confirm({
      title: 'Not coming after all?',
      body: `${names.join(', ')} will be marked as not coming too.`,
      confirmLabel: 'Yes, not coming',
      cancelLabel: 'Keep our places',
    }).then((yes) => {
      if (!yes) return;
      agreed.current = true;
      form.requestSubmit(submitter);
    });
  };

  return (
    <>
      <div data-asks-before-they-leave="" onSubmitCapture={onSubmitCapture}>
        {children}
      </div>
      {dialog}
    </>
  );
}
