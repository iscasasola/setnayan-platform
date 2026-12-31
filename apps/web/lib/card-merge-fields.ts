/** The two fields an edited card says where it started in, and how a form's boxes are read. The maker's half of `lib/card-merge.ts`, small enough for the page. */
export const CARD_BASE_FIELD = 'card_base';
export const CARD_OPENED_FIELD = 'card_opened';

export type Boxes = Record<string, string[]>;
/** Every box of a form: name → its values, in order. */
export function boxesOf(fd: Iterable<[string, unknown]>): Boxes {
  const out: Boxes = {};
  for (const [k, v] of fd) if (typeof v === 'string') (out[k] ??= []).push(v);
  return out;
}
