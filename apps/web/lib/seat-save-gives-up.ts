/**
 * ⏱ A SAVE THAT NEVER ANSWERS GIVES UP (QA walk, 16 Dec 2026). A request the venue's signal swallowed does not fail —
 * it hangs, and Done stood on "Saving…" until a reload. Every write Done sends now waits this long for its answer and
 * no longer; then Done says the no-signal line (`NOT_THROUGH`) with Try again, and every change that was not answered
 * stays in the list (and in the draft kept on the device). Nothing is marked saved without an answer.
 *
 * ↪ The request that was given up on may still land. The editor keeps it (`hungSave`) and the next Done reads ITS
 * answer before sending that change again, so a trade is never sent twice (a second trade would put it back).
 */
export const SEAT_SAVE_GIVE_UP_MS = 20_000;

export type Answered<T> = { answered: true; value: T } | { answered: false };

/** `asked`'s answer if it comes within `ms`; `{ answered: false }` if it does not. A rejection is still thrown. */
export function answerWithin<T>(asked: Promise<T>, ms: number = SEAT_SAVE_GIVE_UP_MS): Promise<Answered<T>> {
  return new Promise<Answered<T>>((resolve, reject) => {
    const timer = setTimeout(() => resolve({ answered: false }), ms);
    asked.then(
      (value) => {
        clearTimeout(timer);
        resolve({ answered: true, value });
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** Thrown by a layout step that was given up on — Done says the no-signal line for it. */
export class SaveNeverAnswered extends Error {
  constructor() {
    super('The save never answered');
    this.name = 'SaveNeverAnswered';
  }
}

/** `asked`'s answer, or `SaveNeverAnswered` thrown when it does not come in time (for writes safe to send again). */
export async function answerOrGiveUp<T>(asked: Promise<T>, ms: number = SEAT_SAVE_GIVE_UP_MS): Promise<T> {
  const a = await answerWithin(asked, ms);
  if (!a.answered) {
    asked.catch(() => undefined); // its late failure is nobody's to hear
    throw new SaveNeverAnswered();
  }
  return a.value;
}
