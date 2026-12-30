/**
 * 🤝 ONE LIVE CHANNEL, HELD BY EVERY COPY ON THE PAGE (30 Dec 2026). A chat can be drawn twice at once — on a computer
 * the thread floats over a page that draws it too — and presence must be ONE topic (it is who sees whom), so a second
 * copy cannot take a name of its own the way a message channel can. supabase-js hands both copies the same channel and
 * throws when the second adds its listeners after it joined, which took the whole page down. Here the first copy opens
 * it, each copy listens through `tell`, and it closes only when the last has gone.
 *
 * The short wait before closing covers a swap: the old copy leaves, the new one arrives, and the channel stays.
 * No Supabase in here: the caller opens and closes its own channel. 🔒 held-channel.test.ts
 */
export const HOLD_AFTER_LAST_MS = 1000;

type Held = { channel: unknown; ears: Set<unknown>; closing: ReturnType<typeof setTimeout> | null };
const held = new Map<string, Held>();

export function holdChannel<C, Ear>(
  key: string,
  ear: Ear,
  open: (tell: (say: (ear: Ear) => void) => void) => C,
  close: (channel: C) => void,
): { channel: C; first: boolean; leave: () => void } {
  let it = held.get(key);
  const first = !it;
  if (it) {
    if (it.closing) clearTimeout(it.closing);
    it.closing = null;
    it.ears.add(ear);
  } else {
    const ears = new Set<unknown>([ear]);
    it = { channel: open((say) => [...ears].forEach((e) => say(e as Ear))), ears, closing: null };
    held.set(key, it);
  }
  const mine = it;
  let left = false;
  return {
    channel: mine.channel as C,
    first,
    leave: () => {
      if (left) return;
      left = true;
      mine.ears.delete(ear);
      if (mine.ears.size > 0) return;
      mine.closing = setTimeout(() => {
        held.delete(key);
        close(mine.channel as C);
      }, HOLD_AFTER_LAST_MS);
    },
  };
}
