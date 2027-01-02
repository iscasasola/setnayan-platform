/**
 * 🕒 WHETHER THE CEREMONY-TIME BOX IS SHOWN, AND WHAT IT IS CALLED, FOR AN EVENT TYPE (owner 2026-12-24, "fix the
 * Ceremony time showing for non-weddings").
 *
 * The box under the Date writes the Schedule's `ceremony` block (`placeCeremonyBlock`, lib/ceremony-time.server.ts) —
 * the block the invitation prints. So:
 *   · a type whose program seeds a ceremony (lib/schedule-run-of-show.ts) gets the box in its OWN words — a
 *     christening's is the baptism, a wake's is the funeral service, a tournament's is the opening ceremony;
 *   · a type with no ceremony in its program (a debut, a birthday, a gender reveal, a corporate event, a reunion…)
 *     gets NO box — a time typed there would make a "Ceremony" block its program never had;
 *   · …unless the host put a ceremony in that Schedule themselves (or an anniversary kept its renewal of vows): then
 *     the box is back, for that block.
 * A null type is a wedding (rows from before `event_type` was filled; `isWeddingEvent`, lib/checklist.ts).
 *
 * A plain module: the loader (server) and the editor (client) both read it.
 * 🔒 lib/ceremony-time-label.test.ts
 */

/** Types whose program always seeds a ceremony — the box's words for each. */
export const CEREMONY_TIME_OWN_WORDS: Readonly<Record<string, string>> = {
  wedding: 'Ceremony time',
  christening: 'Baptism time',
  wake: 'Funeral service time',
  tournament: 'Opening ceremony time',
};

/** Types whose program seeds a ceremony only on a signal — shown only when the Schedule has one. */
const WORDS_WHEN_SCHEDULED: Readonly<Record<string, string>> = {
  anniversary: 'Renewal of vows time',
};

/**
 * The box's label — null when this event gets no box.
 * `scheduleHasCeremony`: the live Schedule has a ceremony block (timed or Time TBA).
 */
export function ceremonyTimeLabel(eventType: string | null | undefined, scheduleHasCeremony: boolean): string | null {
  const type = eventType ?? 'wedding';
  const own = CEREMONY_TIME_OWN_WORDS[type];
  if (own) return own;
  if (!scheduleHasCeremony) return null;
  return WORDS_WHEN_SCHEDULED[type] ?? 'Ceremony time';
}

/** The Event Details row's word for the same fact — "Ceremony", "Baptism", "Funeral service"… (null = no row). */
export function ceremonyRowLabel(eventType: string | null | undefined, scheduleHasCeremony: boolean): string | null {
  return ceremonyTimeLabel(eventType, scheduleHasCeremony)?.replace(/ time$/, '') ?? null;
}

/**
 * 🍽 THE RECEPTION ROW (owner 2026-12-26, "fix the Reception row for non-weddings too"). Event Details' "Reception"
 * time row reads the Schedule's first `reception` block. Only a wedding and a christening ("Reception / handaan")
 * seed one; every other type's program has none, so the row is drawn only when the host put a reception there.
 */
export const RECEPTION_IN_PROGRAM: readonly string[] = ['wedding', 'christening'];

/** The Event Details reception-time row's label — null = no row. */
export function receptionRowLabel(eventType: string | null | undefined, scheduleHasReception: boolean): string | null {
  const type = eventType ?? 'wedding';
  return RECEPTION_IN_PROGRAM.includes(type) || scheduleHasReception ? 'Reception' : null;
}

/**
 * The mood board's room part — "Reception" where the type's program has one (a wedding, a christening's
 * handaan), "Venue" everywhere else: a debut, a birthday or a wake has no reception. Follows `RECEPTION_IN_PROGRAM`.
 */
export function moodBoardRoomWord(eventType: string | null | undefined): 'Reception' | 'Venue' {
  return RECEPTION_IN_PROGRAM.includes(eventType ?? 'wedding') ? 'Reception' : 'Venue';
}
