/**
 * 🚪 "MORE FROM YOUR DAY": THE THREE DOORS MEMORIES' ⚙ CARRIES (Phase 8 · Host 2, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-photo-gallery.html`, owner question 27, answered 8 Dec as recommended:
 * "Add them as rows in the Memories ⚙ sheet, each shown only when it has something to open. No door is lost, and the
 * first screen stays the photos.")
 *
 * ONE list, read by both places that draw these doors, so their words, addresses and when-shown rules never drift:
 *   · `/dashboard/[eventId]/galleries` ("More from your day", and its Live Watch source card);
 *   · the Memories ⚙ sheet (`memories/_components/memories-settings.tsx`).
 *
 * When each is shown — the rules the Galleries page already used, moved here unchanged:
 *   · the Live Watch recording: only when the event holds Live Watch (`resolveAddOnState(…, 'live-studio-roam', …)` is
 *     'launch') and never in the iPhone app, which opens no paid web extra (`isStoreShellRequest`, lib/store-shell.ts);
 *   · Photo delivery and Guest Stories: always. Both open a page that always has something to do (connect the
 *     photographer's gallery to Drive · set Story Assignments and read the notes), so neither is ever an empty door.
 * Photo delivery's words come from its catalogue record (`addOnHeroCopy`), never a second copy.
 * 🔒 lib/memories-more-doors.test.ts
 */
import { addOnHeroCopy } from '@/lib/add-ons-catalog';
import { liveStudioControllerHref } from '@/lib/live-studio-control';

export type MemoriesMoreDoorKey = 'live-recording' | 'photo-delivery' | 'memories';

export type MemoriesMoreDoor = {
  key: MemoriesMoreDoorKey;
  name: string;
  line: string;
  href: string;
};

const PHOTO_DELIVERY = addOnHeroCopy('photo-delivery');

/** The Live Watch recording's words (the Galleries source card's, unchanged). */
export const LIVE_RECORDING_WORDS = {
  name: 'Live Watch — livestream',
  line: 'Re-watch the day and share the recording with everyone who tuned in.',
  open: 'Watch the recording',
} as const;

/**
 * The doors for this event, in the ⚙'s order: the recording (when it has one to open), then Photo delivery, then Guest
 * Stories. `ownsLiveWatch` = the event holds Live Watch ('launch'); `storeShell` = the iPhone app.
 */
export function memoriesMoreDoors(eventId: string, opts: { ownsLiveWatch: boolean; storeShell: boolean }): MemoriesMoreDoor[] {
  const base = `/dashboard/${eventId}`;
  const out: MemoriesMoreDoor[] = [];
  if (opts.ownsLiveWatch && !opts.storeShell) {
    out.push({ key: 'live-recording', name: LIVE_RECORDING_WORDS.open, line: LIVE_RECORDING_WORDS.line, href: liveStudioControllerHref(eventId) });
  }
  out.push(...galleriesDoorways(base));
  return out;
}

/** The two doorways the Galleries page draws under its sources ("More from your day"). */
export function galleriesDoorways(base: string): MemoriesMoreDoor[] {
  return [
    { key: 'photo-delivery', name: PHOTO_DELIVERY.label, line: PHOTO_DELIVERY.blurb, href: `${base}/studio/photo-delivery` },
    { key: 'memories', name: 'Guest Stories', line: 'The stories your guests left, and who tells each moment.', href: `${base}/alaala` },
  ];
}
