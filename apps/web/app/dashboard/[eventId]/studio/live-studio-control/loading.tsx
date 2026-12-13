/**
 * 👻 Live Watch while it reads: the 16 Nov card's own Ghost (Phase 8, board 6, "Loading"), not the event's Today
 * Ghost it used to inherit. The name, the button word and "What you'll have" show at once; the price and the lines
 * are grey.
 */
import { LockCardGhost } from '@/app/_components/lock/lock-card';

export default function LiveWatchLoading() {
  return <LockCardGhost eyebrow="Live Watch" actionLabel="Unlock Live Watch" fine="one price per event" />;
}
