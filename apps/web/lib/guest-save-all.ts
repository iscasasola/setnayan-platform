/**
 * lib/guest-save-all.ts — 📸 SAVE ALL on a guest's own "Were you there?" (owner 2026-11-13, DECISION_LOG "SIX CALLS
 * SETTLED" (4); owner 16 July 2026: a guest's save is FULL RESOLUTION). The pure half: what one press saves, and the words
 * beside it, so the count, the files and the sentence are one answer. The list is `readOwnSaveAll`
 * (lib/guest-save-all.server.ts); the button is `app/[slug]/_components/story/save-all-own-photos.tsx`.
 * 🔒 lib/a-guests-save-all-is-what-it-says.test.ts.
 */
import { formatCount } from './format-number';
import { SAVE_BATCH_FILES } from './papic-save-to-photos';

/** One file "Save all" hands over: a photo of them, or a photo or video they took. */
export type OwnSave = {
  /** `<table>:<id>`, once each however many ways it is theirs. */
  key: string;
  media: 'photo' | 'clip';
  /** They took it (else they are in it). */
  mine: boolean;
  /** A photo whose full-size file is still kept, and is theirs to have. A video has one copy, the one they watch. */
  full: boolean;
  /** Same-origin address of the file; the address asks every rule again when it is pressed. */
  url: string;
};

/** The list, and whether they have older ones that it does not hold. */
export type OwnSaves = { items: OwnSave[]; more: boolean };

const photosOf = (items: readonly OwnSave[]) => items.filter((i) => i.media === 'photo');

/** "3 photos", "1 video", "3 photos and 1 video". */
export function whatIsSaved(items: readonly OwnSave[]): string {
  const p = photosOf(items).length;
  const c = items.length - p;
  const parts = [p ? `${formatCount(p)} ${p === 1 ? 'photo' : 'photos'}` : '', c ? `${formatCount(c)} ${c === 1 ? 'video' : 'videos'}` : ''];
  return parts.filter(Boolean).join(' and ');
}

/**
 * Which size a press saves, said BEFORE it. `until`: the date the full-size files are kept to, null once it has passed (the
 * files may still be there a while: then each photo's own `full` decides, and no date is promised).
 */
export function saveSizeWords(items: readonly OwnSave[], until: string | null): string | null {
  const photos = photosOf(items);
  if (photos.length === 0) return null;
  const small = photos.filter((p) => !p.full).length;
  if (small === photos.length) return photos.length === 1 ? 'Your photo is saved as the smaller copy.' : 'Your photos are saved as the smaller copies.';
  const full = until ? `Keep them. Full size until ${until}.` : 'Keep them in full size.';
  if (small === 0) return full;
  return `${full} ${formatCount(small)} of ${formatCount(photos.length)} photos ${small === 1 ? 'is saved as a smaller copy' : 'are saved as smaller copies'}.`;
}

/** Where a round of saving stands. Each key is in at most one of the three. */
export type SaveRound = { saved: ReadonlySet<string>; missed: ReadonlySet<string>; gone: ReadonlySet<string> };
export const NEW_ROUND: SaveRound = { saved: new Set(), missed: new Set(), gone: new Set() };

/** What the next press saves: everything not tried yet; once that is done, what would not load. */
export function nextToSave(items: readonly OwnSave[], round: SaveRound): OwnSave[] {
  const left = items.filter((i) => !round.saved.has(i.key) && !round.gone.has(i.key));
  const untried = left.filter((i) => !round.missed.has(i.key));
  return untried.length > 0 ? untried : left;
}

/** The round after a batch: `saved` is on the phone, `missed` would not load, `gone` is no longer theirs to have. */
export function afterBatch(round: SaveRound, batch: { saved: readonly string[]; missed: readonly string[]; gone: readonly string[] }): SaveRound {
  const saved = new Set([...round.saved, ...batch.saved]);
  const gone = new Set([...round.gone, ...batch.gone]);
  const missed = new Set([...round.missed, ...batch.missed].filter((k) => !saved.has(k) && !gone.has(k)));
  return { saved, missed, gone };
}

/** The button's word, with how many files the press is for. */
export function saveAllLabel(items: readonly OwnSave[], round: SaveRound): string {
  const next = nextToSave(items, round);
  if (next.length === 0) return 'Saved';
  if (round.saved.size === 0 && round.missed.size === 0) return next.length === 1 ? `Save ${whatIsSaved(next)}` : `Save all · ${whatIsSaved(next)}`;
  return next.every((i) => round.missed.has(i.key)) ? `Try ${formatCount(next.length)} again` : `Save the rest · ${whatIsSaved(next)}`;
}

/** Said before a press that cannot take all of them at once: a phone's own sheet takes so many files. */
export function saveAllAtATime(items: readonly OwnSave[], round: SaveRound): string | null {
  return nextToSave(items, round).length > SAVE_BATCH_FILES ? `They are saved up to ${formatCount(SAVE_BATCH_FILES)} at a time.` : null;
}

/** "7 of 9 saved. 2 didn't load." Null before the first press. */
export function savedSoFar(items: readonly OwnSave[], round: SaveRound): string | null {
  const { saved, missed, gone } = round;
  if (saved.size === 0 && missed.size === 0 && gone.size === 0) return null;
  const said: string[] = [];
  if (saved.size > 0 || gone.size === items.length) said.push(`${formatCount(saved.size)} of ${formatCount(items.length)} saved.`);
  if (missed.size > 0) said.push(`${formatCount(missed.size)} didn’t load.`);
  if (gone.size > 0) said.push(`${formatCount(gone.size)} ${gone.size === 1 ? 'is' : 'are'} no longer here.`);
  return said.join(' ');
}
