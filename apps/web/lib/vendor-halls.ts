/**
 * vendor-halls.ts — A VENUE'S HALLS ON THE DAY (owner 2026-10-14 🏛 "Approve all"; prototype section 9 moments
 * "the day per hall" · "Joined halls" · "Add from outside · which halls").
 *
 * A hall is a schedule (`vendor_schedule_pools.is_hall`) with its own guests; a card USES one or more halls
 * (`vendor_service_halls`). Booking a joined hall takes a seat on each hall (`acquire_schedule_pools`), so:
 *   a hall is TAKEN on a day when its seats are used (Setnayan + outside) or an all-day closure covers it;
 *   a joined card is NOT AVAILABLE when any of its halls is taken — and says which;
 *   uninvolved halls stay free.
 * Pure — the page reads, this decides the words. The database answers the same question for the supplier's yes
 * (`vendor_card_halls_on`) and for the booking path; this is how the screen says it.
 */
import { BOOKED_DATE_HELD_LINE } from './booking-ask-words';
import { blockClosesDay, type DayPart, type RepeatRule } from './not-available';

export type Hall = { poolId: string; name: string; capacity: number; seated: number | null; standing: number | null };
export type HallBooking = { poolId: string; eventId: string; title: string; time?: string | null; outside?: boolean };
export type HallBlock = {
  poolId: string | null;
  source: 'manual' | 'setnayan_booking' | 'synced_calendar' | 'external_client';
  startDate: string;
  endDate: string;
  label?: string | null;
  clientName?: string | null;
  clientTime?: string | null;
  repeat?: RepeatRule | null;
  repeatUntil?: string | null;
  dayPart?: DayPart | null;
  /** The shop's own hold of the day (`holdsAsClosures`), not a day off. */
  held?: boolean;
};
/** Why a hall is taken: its bookings filled it, the shop holds the day, or it is closed. */
export type TakenBy = 'booked' | 'held' | 'not available';
export type HallCard = { serviceId: string; name: string; poolIds: string[] };

/** "150 seated · 250 standing" · "150 seated" · '' — a hall's guests in words. */
export function hallGuests(h: Pick<Hall, 'seated' | 'standing'>): string {
  return [h.seated ? `${h.seated} seated` : '', h.standing ? `${h.standing} standing` : ''].filter(Boolean).join(' · ');
}

/** What each hall holds on the day — its bookings (Setnayan + outside) and whether it is taken. */
const AGREED_KEY = 'agreed:';

export function hallsOnDay(
  day: string,
  halls: readonly Hall[],
  bookings: readonly HallBooking[],
  blocks: readonly HallBlock[],
): { hall: Hall; used: HallBooking[]; closedBy: string | null; taken: boolean; takenBy: TakenBy | null }[] {
  return halls.map((hall) => {
    const used: HallBooking[] = bookings.filter((b) => b.poolId === hall.poolId);
    for (const b of blocks) {
      if (b.source === 'external_client' && b.poolId === hall.poolId && blockClosesDay(b, day)) {
        used.push({ poolId: hall.poolId, eventId: `out:${b.clientName ?? ''}:${b.clientTime ?? ''}`, title: b.clientName?.trim() || 'Booking from outside', time: b.clientTime ?? null, outside: true });
      }
    }
    const closure = blocks.find(
      (b) => (b.source === 'manual' || b.source === 'synced_calendar') && (b.poolId === null || b.poolId === hall.poolId) && blockClosesDay(b, day),
    );
    const closedBy = closure ? (closure.label?.trim() && closure.label.trim() !== 'Unavailable' ? closure.label.trim() : 'Not available') : null;
    // A closed day refuses every service, so "full from the yes" says nothing about this hall: it is not available.
    if (closure) used.splice(0, used.length, ...used.filter((b) => !b.eventId.startsWith(AGREED_KEY)));
    const full = used.length >= Math.max(1, hall.capacity);
    const takenBy: TakenBy | null = full ? 'booked' : closure?.held ? 'held' : closure ? 'not available' : null;
    return { hall, used, closedBy, taken: takenBy !== null, takenBy };
  });
}

/** 🔢 A hall full from the yes on, with no paid booking on it yet, is booked (`lib/agreed-full-days.ts`): no name is given. */
export function withAgreedHalls(bookings: readonly HallBooking[], full: readonly { poolId: string }[]): HallBooking[] {
  const extra = full.filter((f) => !bookings.some((b) => b.poolId === f.poolId)).map((f) => ({ poolId: f.poolId, eventId: `${AGREED_KEY}${f.poolId}`, title: BOOKED_DATE_HELD_LINE }));
  return [...bookings, ...extra];
}

/** A day the shop holds is not free: it closes its halls as a day off does, in the hold's own words. */
export function holdsAsClosures(holds: readonly { poolId: string | null; stateDate: string; dayState: string }[]): HallBlock[] {
  return holds
    .filter((h) => h.dayState === 'locked')
    .map((h) => ({ poolId: h.poolId, source: 'manual', startDate: h.stateDate, endDate: h.stateDate, label: 'Held by you', held: true }));
}

const andList = (a: string[]) => (a.length <= 1 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

/** "Hall A booked", "Hall A and Hall B held", with the word between a name and its reason when it is a sentence ("is"). */
function takenWords(taken: readonly { hall: Hall; takenBy: TakenBy | null }[], sentence = false): string {
  return (['booked', 'held', 'not available'] as const)
    .map((why) => ({ why, names: taken.filter((s) => s.takenBy === why).map((s) => s.hall.name) }))
    .filter((g) => g.names.length > 0)
    .map((g) => (sentence ? `${andList(g.names)} ${g.names.length === 1 ? 'is' : 'are'} ${g.why}` : `${andList(g.names)} ${g.why}`))
    .join(sentence ? ', ' : ' · ');
}

/** The day's answer for a venue: "All halls free" · "Hall B · Hall C free · Hall A booked" · "All halls taken". A held
 *  hall is said as held, a closed one as not available: only a booking is "booked". */
export function hallsAnswer(state: ReturnType<typeof hallsOnDay>): { tone: 'ok' | 'bad'; word: string; line: string } | null {
  if (state.length === 0) return null;
  const free = state.filter((s) => !s.taken).map((s) => s.hall.name);
  const taken = state.filter((s) => s.taken);
  if (taken.length === 0) return { tone: 'ok', word: 'All halls free', line: 'nothing on this day' };
  if (free.length === 0) return { tone: 'bad', word: 'All halls taken', line: takenWords(taken) };
  return { tone: 'ok', word: `${free.join(' · ')} free`, line: takenWords(taken) };
}

/** A joined card on the day: free, or which of its halls is taken ("Hall A is booked that day"). */
export function joinedCardOnDay(card: HallCard, state: ReturnType<typeof hallsOnDay>, halls: readonly Hall[]): { free: boolean; line: string } {
  const mine = state.filter((s) => card.poolIds.includes(s.hall.poolId));
  const taken = mine.filter((s) => s.taken);
  if (taken.length > 0) return { free: false, line: `${takenWords(taken, true)} that day` };
  const names = halls.filter((h) => card.poolIds.includes(h.poolId)).map((h) => h.name);
  const seated = halls.filter((h) => card.poolIds.includes(h.poolId)).reduce((n, h) => n + (h.seated ?? 0), 0);
  return { free: true, line: [seated > 0 ? `${seated} seated` : '', names.join(' + ')].filter(Boolean).join(' · ') };
}

/** For the add sheet: of the halls picked, which are taken on the date — "Hall A is booked that day" / "A + B free that day". */
export function hallsPickLine(picked: readonly string[], state: ReturnType<typeof hallsOnDay>): { tone: 'ok' | 'bad'; text: string } | null {
  if (picked.length === 0) return null;
  const mine = state.filter((s) => picked.includes(s.hall.poolId));
  const taken = mine.filter((s) => s.taken);
  if (taken.length > 0) return { tone: 'bad', text: `${takenWords(taken, true)} that day` };
  return { tone: 'ok', text: `${mine.map((s) => s.hall.name).join(' + ')} free that day` };
}
