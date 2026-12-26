import type { GuestOwnShot } from '@/lib/guest-live-gallery';

/** The full-size, metadata-free copy of a guest's own shot (`/papic/me/[token]/photo`), which Save fetches. */
export function ownShotSaveUrl(qrToken: string, s: Pick<GuestOwnShot, 'id' | 'sourceTable'>): string {
  return `/papic/me/${encodeURIComponent(qrToken)}/photo?id=${encodeURIComponent(s.id)}&src=${s.sourceTable === 'papic_photos' ? 'seat' : 'guest'}`;
}
