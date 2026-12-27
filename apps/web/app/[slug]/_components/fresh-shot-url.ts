import type { OneShot } from '@/lib/fresh-shot-address.server';

/** Where a picture (or, `clip`, the guest's own video) whose address has ended is asked for again: their own pass answers. */
export function freshShotUrl(eventId: string, s: OneShot, clip = false): string {
  return `/api/papic/my-shots-save?event=${encodeURIComponent(eventId)}&fresh=${encodeURIComponent(s.id)}&src=${s.sourceTable === 'papic_photos' ? 'seat' : 'guest'}${clip ? '&clip=1' : ''}`;
}
