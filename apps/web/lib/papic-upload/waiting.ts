import { shotLandedForTheChip, type QueuedShot } from './schedule';
import { loadShots } from './store';

export { loadShots };

/** The event's shots that are on THIS phone only: the photo itself is not on Setnayan yet. */
export async function shotsWaitingHere(eventId: string): Promise<QueuedShot[]> {
  return (await loadShots()).filter((s) => s.eventId === eventId && !shotLandedForTheChip(s));
}
