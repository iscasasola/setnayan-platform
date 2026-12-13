/**
 * 🗓 THE EVENT LINE AND THE PROOF MARKS, IN WORDS (Articles Stage 5b; drawing 5 Dec 2026, screens 25 · 33 · 35 · 36).
 *
 * Pure: the database decides every value (`creator_chapters_event_line_stamp`, `article_proof_marks`, migration
 * 20271383194147) — this only says them. Ranges and the month only: never the date, the names or the venue. A mark is
 * words only, never a number. The event's own word comes from the one vocabulary (`eventTypeWord`).
 */
import { eventTypeWord } from '@/lib/event-vocabulary';
import { PH_REGIONS } from '@/lib/regions';

export type EventLine = { type: string; pax: number | null; region: string | null; month: number | null };
export type EventLinePart = 'type' | 'pax' | 'region' | 'month';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** "IV-A · CALABARZON (Cavite, …)" → "CALABARZON"; an unknown code is not said. */
function regionWord(code: string): string | null {
  const name = PH_REGIONS.find((r) => r.code === code)?.name;
  if (!name) return null;
  const after = name.includes(' · ') ? name.slice(name.indexOf(' · ') + 3) : name;
  return after.replace(/\s*\(.*$/, '').trim() || null;
}

/** The parts of a line, each with its key (the Write sheet lets the writer leave a part out). */
export function eventLineParts(line: EventLine): { key: EventLinePart; text: string }[] {
  const out: { key: EventLinePart; text: string }[] = [{ key: 'type', text: cap(eventTypeWord(line.type)) }];
  if (line.pax && line.pax > 0) out.push({ key: 'pax', text: `about ${line.pax} guests` });
  const place = line.region ? regionWord(line.region) : null;
  if (place) out.push({ key: 'region', text: place });
  if (line.month && line.month >= 1 && line.month <= 12) out.push({ key: 'month', text: MONTHS[line.month - 1]! });
  return out;
}

/** "Wedding · about 150 guests · CALABARZON · March". */
export function eventLineText(line: EventLine): string {
  return eventLineParts(line)
    .map((p) => p.text)
    .join(' · ');
}

/** A proof mark in words: "Hosted a wedding on Setnayan" · "Booked this supplier · completed". */
export function proofMarkText(mark: { kind: 'hosted' | 'booked'; eventType: string }): string {
  if (mark.kind === 'booked') return 'Booked this supplier · completed';
  const word = eventTypeWord(mark.eventType);
  return `Hosted ${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word} on Setnayan`;
}
