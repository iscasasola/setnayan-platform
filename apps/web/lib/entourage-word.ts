/**
 * 🕯 THE ENTOURAGE'S NAME BY EVENT (owner 30 Dec 2026: "Rename entourage to pallbearers for a wake").
 *
 * The people a host gives a role are "the entourage" — a wedding's word. At a wake they are the pallbearers. Keyed on
 * the type's register (`terminology.register === 'solemn'`, the wake's — the same key #9472 uses to stop a wake's
 * countdown), so every surface that already knows "solemn" asks here. Words only: the section's id (`site-entourage`),
 * its scene key (`f:entourage`) and the data behind it are unchanged.
 */
export type EntourageWord = {
  /** "Entourage" · "Pallbearers" — a row or chip label. */
  label: 'Entourage' | 'Pallbearers';
  /** "The entourage" · "The pallbearers" — a heading. */
  the: 'The entourage' | 'The pallbearers';
};

export function entourageWord(solemn: boolean | null | undefined): EntourageWord {
  return solemn ? { label: 'Pallbearers', the: 'The pallbearers' } : { label: 'Entourage', the: 'The entourage' };
}

/**
 * 🚶 THE MARCH'S NAME BY EVENT (owner 31 Dec 2026: "Match the entourage march name on debuts too"). A wedding's is
 * the "Wedding March"; every other celebration's is "The entourage march" — the name Guests › March already gives it
 * (`wholeMarchLabel`, lib/schedule-chapters.ts, pinned equal by test); a wake's is its pallbearers.
 */
export function marchWord(eventType: string | null | undefined, solemn: boolean | null | undefined): string {
  if (solemn) return entourageWord(true).the;
  return (eventType ?? 'wedding') === 'wedding' ? 'Wedding March' : 'The entourage march';
}
