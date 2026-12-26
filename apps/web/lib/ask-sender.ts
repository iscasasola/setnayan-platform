/**
 * WHO SENT A COUNTER OR A PAYMENT PLAN, in the chat card's words (25 Dec 2026).
 *
 * Read from the saved ask (`change_asks_read`), never from the line's text. On the hosts' side everybody shares one side
 * of the chat, so "You" is said only to the person who sent it; a co-host reads as their first name, and somebody who is
 * not a host is named with the seat they hold — "Carla, your coordinator". The shop reads "The hosts", as before.
 */
import { ACCESS_LEVEL_LABEL } from './guest-access';

export type AskSender = {
  /** Undefined: the read did not say (an older database) — the side's own word stands. */
  isYou?: boolean;
  name?: string | null;
  seat?: 'host' | 'coordinator' | 'helper' | null;
};

const HELPER_WORD = ACCESS_LEVEL_LABEL.limited_helper.toLowerCase();

/** The card's small line and the sheet's sentence. */
export function askSenderWords(input: {
  viewer: 'vendor' | 'couple';
  raisedBy: 'host' | 'supplier' | undefined;
  sender: AskSender;
  /** The reader is a host: "your coordinator". Anybody else on that side reads "the coordinator". */
  readerIsHost: boolean;
}): { kicker: string; from: string } {
  const { viewer, raisedBy, sender, readerIsHost } = input;
  const ownSide = (raisedBy === 'supplier') === (viewer === 'vendor');
  if (!ownSide) return viewer === 'vendor' ? { kicker: 'The hosts', from: 'the hosts' } : { kicker: 'The supplier', from: 'the supplier' };
  if (viewer === 'vendor' || sender.isYou !== false) return { kicker: 'You', from: 'you' };
  const name = sender.name?.trim() || null;
  const whose = readerIsHost ? 'your' : 'the';
  const said =
    sender.seat === 'coordinator' || sender.seat === 'helper'
      ? name
        ? `${name}, ${whose} ${sender.seat === 'coordinator' ? 'coordinator' : HELPER_WORD}`
        : sender.seat === 'coordinator'
          ? 'the coordinator'
          : `a ${HELPER_WORD}`
      : (name ?? 'a co-host');
  return { kicker: `Sent by ${said}`, from: said };
}
