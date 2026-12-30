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
