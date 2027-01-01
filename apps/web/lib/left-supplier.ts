import { formatPhp } from './php';

/**
 * "WE LEFT THIS SUPPLIER" (migration 20271417500488): a host ends the booking of a supplier who has no shop here, and the payment
 * they logged stays on record. The database decides; this file holds the words. No amount for somebody who doesn't see payments.
 *
 * Pure: safe in a client file.
 */
export const LEFT_WORDS = {
  press: 'We left this supplier',
  confirm: 'We left them',
  back: 'We still have them',
  badge: 'You left',
  ask: (name: string) => `Did you leave ${name}?`,
  /** What the press does, before it. */
  after: (name: string, paidPhp: number) => `${name} is no longer your supplier. The ${formatPhp(paidPhp)} you logged stays in your Budget, and nothing is left to pay.`,
  /** The second way: the payment itself was wrong. */
  mistake: 'If the payment was a mistake, delete it in your Budget.',
  done: (name: string) => `You left ${name}.`,
  /** Stands beside the way back: the notice on top cuts a long line after two rows. */
  undo: 'If that was a mistake, press “We still have them”.',
  kept: (paidPhp: number | null) => (paidPhp ? `The ${formatPhp(paidPhp)} you logged stays in your Budget, and nothing is left to pay.` : 'Nothing is left to pay.'),
  returned: (name: string) => `${name} is your supplier again, as before.`,
} as const;

/** The row in the list. `paidPhp` null = this person doesn't see payments, or they couldn't be read. */
export function leftLine(paidPhp: number | null): string {
  return paidPhp ? `${LEFT_WORDS.badge} · ${formatPhp(paidPhp)} paid` : LEFT_WORDS.badge;
}

export type LeftSaid = { ok: boolean; said: string };

/** What a press came to. A press that changed nothing says why in one sentence. */
export function leftSaid(result: string | null | undefined, name: string): LeftSaid {
  const no = (said: string): LeftSaid => ({ ok: false, said });
  switch (result) {
    case 'left':
    case 'already_left':
      return { ok: true, said: LEFT_WORDS.done(name) };
    case 'taken_back':
    case 'not_left':
      return { ok: true, said: LEFT_WORDS.returned(name) };
    case 'has_a_shop':
      return no(`${name} is on Setnayan now. Open their page again to see what you can do.`);
    case 'in_a_package':
      return no(`${name} is part of a package. Release the package first.`);
    case 'finished':
      return no(`${name} has already done their part, so this booking stays.`);
    case 'no_payment':
      return no(`No payment to ${name} is logged, so you can cancel the booking or remove them.`);
    case 'another_is_booked':
      return no(`You booked somebody else in their place. Cancel that booking first if you still have ${name}.`);
    case 'not_on_the_list':
      return no(`${name} is not on your list any more.`);
    case 'not_yours':
      return no('Only the hosts can do this.');
    default:
      return no('That didn’t go through. Nothing changed. Please try again.');
  }
}
