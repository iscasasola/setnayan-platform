/**
 * sent-from-base.ts — what one Maker screen last knew its columns to hold: the BASE of its next save
 * (`lib/merge-from-base.ts`). It moves only when a save landed, so a save that was refused, or that a later one took
 * the place of, is still part of what the next save changed.
 */
export type SentFromBase = {
  /** Sent beside the patch (`MERGE_BASE_FIELD`), asked as the save leaves. */
  base: (sending: Record<string, unknown>) => Record<string, unknown>;
  /** Nothing to save: this is what the last save sent, or what its answer said stands. */
  same: (events: Record<string, unknown>) => boolean;
  /** A save landed: what it sent, and what the answer says stands instead (`elsewhere.merged`). */
  landed: (sent: Record<string, unknown>, merged?: Record<string, unknown>) => void;
};

export function sentFromBase(start: Record<string, unknown>): SentFromBase {
  let held = start;
  let last = start;
  return {
    base: (sending) => {
      last = { ...last, ...sending };
      return held;
    },
    same: (events) => Object.entries(events).every(([k, v]) => last[k] === v),
    landed: (sent, merged) => {
      held = { ...held, ...sent, ...merged };
      last = { ...last, ...merged };
    },
  };
}

/** What a screen shows when another host's change came back with its save. */
export type FromElsewhere = { events: Record<string, unknown>; note: string };

/** The two people as this screen should now show them: a person changed here since the save left stays as typed. */
export function peopleNow<P>(
  shown: readonly [P, P],
  sent: Record<string, unknown>,
  from: Record<string, unknown>,
  column: (p: P) => string | null,
  read: (stored: string | null) => P,
): [P, P] {
  return (['bride_name', 'groom_name'] as const).map((c, i) =>
    c in from && column(shown[i as 0 | 1]) === (sent[c] ?? null) ? read((from[c] as string | null) ?? null) : shown[i as 0 | 1],
  ) as [P, P];
}

type Place = { name: string; address: string; pin: { lat: number; lng: number } | null };
/**
 * 📍 ONE PLACE IS ONE THING: the columns of the places changed on this screen — a place's name, address and pin
 * together (a pin that is a shop's own is never sent). A place that was not changed here is not in the save at all.
 */
export function placesToSend<S extends { slot: string; columns: { name: string; address: string; lat: string; lng: string } }>(
  slots: readonly S[],
  now: Readonly<Record<string, Place>>,
  kept: Readonly<Record<string, Place>>,
  pinIsTheShops: (s: S) => boolean,
): { events: Record<string, unknown>; places: Record<string, Place> } {
  const events: Record<string, unknown> = {};
  const places: Record<string, Place> = {};
  for (const s of slots) {
    const v = now[s.slot];
    if (!v || JSON.stringify(v) === JSON.stringify(kept[s.slot])) continue;
    places[s.slot] = v;
    events[s.columns.name] = v.name.trim() || null;
    events[s.columns.address] = v.address.trim() || null;
    if (pinIsTheShops(s)) continue;
    events[s.columns.lat] = v.pin?.lat ?? null;
    events[s.columns.lng] = v.pin?.lng ?? null;
  }
  return { events, places };
}
