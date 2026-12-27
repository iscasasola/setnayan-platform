/**
 * /dev/supplier-lab?s=event-hub&view=day|scanner|announce — 🧭 THE SUPPLIER'S EVENT HUB (the live day-of page,
 * `on-the-day/live/[eventId]`) in its v13 frame, on the prototype's people (owner "Approved." 2026-10-29; prototype
 * `renderEventHub`). DEV-ONLY. It draws the REAL pieces the live page draws — `EventHubBar`, `EventHubCounts`, the
 * Scanner and Announce views, the `FloorClock` and the `RunOfShowHeader` — over fixtures; the specialization desks
 * (Floor Command's requests and seat finder, the song desk, the stage script) read the database and are stood in by a
 * line naming them. Nothing is written from here.
 */
import type { ShotSetup } from '@/lib/supplier-shot-photos';
import { EventHubBar, EventHubCounts } from '@/app/vendor-dashboard/on-the-day/live/[eventId]/_components/event-hub-bar';
import { EventHubAnnounce, EventHubScanner } from '@/app/vendor-dashboard/on-the-day/live/[eventId]/_components/event-hub-views';
import { NeedsInternetGuard } from '@/app/_components/offline-ready/needs-internet-guard';
import { FloorClock } from '@/app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-clock';
import { RunOfShowHeader } from '@/app/_components/run-of-show-header';
import { ScheduleUpdater } from '@/app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/schedule-updater';
import { nextAdvanceAction, remainingBlockCount } from '@/lib/floor-command';
import { eventHubViewOf } from '@/lib/event-hub-views';
import type { EventYouRun } from '@/lib/events-you-run';
import type { RunOfShowBlock } from '@/lib/run-of-show';
import type { EventScanService } from '@/lib/supplier-scan.server';
import type { ScanAnswer, ScanNumberRow } from '@/lib/supplier-scan';
import type { SupplierScanNote } from '@/lib/offline/supplier-scan-queue';
import type { ComponentProps } from 'react';

const at = (hhmm: string) => `2026-12-18T${hhmm}:00Z`; // the venue's wall clock in a UTC column
const block = (id: string, hhmm: string, label: string, run_state: RunOfShowBlock['run_state']): RunOfShowBlock => ({
  block_id: id,
  label,
  start_at: at(hhmm),
  end_at: null,
  location: null,
  run_state,
  actual_start_at: null,
});
const BLOCKS: RunOfShowBlock[] = [
  block('b1', '13:00', 'Call time · crew at Seda Vertis North', 'done' as RunOfShowBlock['run_state']),
  block('b2', '14:00', 'Styling walk-through · ceremony arch', 'live' as RunOfShowBlock['run_state']),
  block('b3', '14:30', 'Guests arrive · check-in at the door', 'upcoming' as RunOfShowBlock['run_state']),
  block('b4', '15:00', 'Processional', 'upcoming' as RunOfShowBlock['run_state']),
  block('b5', '18:30', 'Dinner is served', 'upcoming' as RunOfShowBlock['run_state']),
];
const RUN = {
  eventId: 'ic',
  name: 'Indalecio & Claire',
  line: 'Wedding · Coordinator',
  seatWord: 'Coordinator',
  canAnnounce: true,
  placeLine: 'Wedding · Seda Vertis North',
  status: 'Today',
  needs: '',
  anchor: { event_type: 'wedding', event_date: '2026-12-18', date_candidates: null, date_window_start: null, created_at: null },
  href: '/dashboard/ic',
  rank: 0,
  date: '2026-12-18',
} as unknown as EventYouRun;

/**
 * 🎟 `&scan=` on the Scanner view — the supplier claim scanner on lab numbers (prototype
 * `supplier_scan_2026-10-03_fable.html` frames B · C′): `on` a photo booth in Once, 41 claimed of 118 · `two` a second
 * service (the service dropdown) · `fresh` no scans yet · `unread` the list could not be read · `no-count` /
 * `group-no-count` the count could not be read. `&answer=` opens on a
 * result line: claimed · already · souvenir-desk · not · nosignal · name (a host-approved coordinator's view).
 */
const SCAN_SERVICES: Record<string, EventScanService[] | 'unreadable'> = {
  on: [{ coverageId: 1, label: 'Photo booth', mode: 'once', tally: { claimed: 41, total: 118, lastNumber: 41, souvenir: false, ordered: 0, ready: 0, served: 0, unique: 0, sessions: 0, open: null } }],
  // The drawing's service (`supplier_scan_camera_2026-12-07_fable.html`): Souvenir / Giveaways in Once, 96 of 118.
  souvenir: [{ coverageId: 2, label: 'Souvenir / Giveaways', mode: 'once', tally: { claimed: 96, total: 118, lastNumber: 88, souvenir: true, ordered: 0, ready: 0, served: 0, unique: 0, sessions: 0, open: null } }],
  two: [
    { coverageId: 1, label: 'Photo booth', mode: 'once', tally: { claimed: 41, total: 118, lastNumber: 41, souvenir: false, ordered: 0, ready: 0, served: 0, unique: 0, sessions: 0, open: null } },
    { coverageId: 2, label: 'Souvenir / Giveaways', mode: 'once', tally: { claimed: 96, total: 118, lastNumber: 88, souvenir: true, ordered: 0, ready: 0, served: 0, unique: 0, sessions: 0, open: null } },
  ],
  fresh: [{ coverageId: 1, label: 'Photo booth', mode: 'once', tally: { claimed: 0, total: 118, lastNumber: 0, souvenir: false, ordered: 0, ready: 0, served: 0, unique: 0, sessions: 0, open: null } }],
  unread: 'unreadable',
  // Ordered → Received (slice 2): prints — 38 numbers, 12 ordered, 3 ready, 20 received.
  // Unlimited (slice 3): 214 scans, 96 guests.
  unlimited: [{ coverageId: 4, label: 'Photo booth', mode: 'unlimited', tally: { claimed: 96, total: 118, lastNumber: 214, souvenir: false, ordered: 0, ready: 0, served: 214, unique: 96, sessions: 0, open: null } }],
  // Group session (slice 3): shot #0107 open with 3 guests; 41 shots so far.
  group: [{ coverageId: 5, label: 'Photo booth', mode: 'group_session', tally: { claimed: 88, total: 118, lastNumber: 107, souvenir: false, ordered: 9, ready: 6, served: 0, unique: 103, sessions: 41, open: { number: 107, guests: 3 } } }],
  // The count could not be read (`tally` null) — said with Try again, on the page and in the camera.
  'no-count': [{ coverageId: 2, label: 'Souvenir / Giveaways', mode: 'once', tally: null }],
  'group-no-count': [{ coverageId: 5, label: 'Photo booth', mode: 'group_session', tally: null }],
  'group-idle': [{ coverageId: 5, label: 'Photo booth', mode: 'group_session', tally: { claimed: 88, total: 118, lastNumber: 106, souvenir: false, ordered: 6, ready: 6, served: 0, unique: 100, sessions: 40, open: null } }],
  // Roaming (slice 4): shot #0231 open with 2 guests.
  roaming: [{ coverageId: 6, label: 'Photo & video', mode: 'roaming', tally: { claimed: 57, total: 118, lastNumber: 231, souvenir: false, ordered: 4, ready: 8, served: 0, unique: 70, sessions: 64, open: { number: 231, guests: 2 } } }],
  // The same shot on a shop that holds the Photobooth tool (P2): Shots · Sent · Seen. Use with `&cam=shots`.
  'roaming-photos': [{ coverageId: 6, label: 'Photo & video', mode: 'roaming', tally: { claimed: 57, total: 118, lastNumber: 231, souvenir: false, ordered: 4, ready: 8, served: 0, unique: 70, sessions: 64, photos: { sent: 143, seen: 96 }, open: { number: 231, guests: 2 } } }],
  prints: [{ coverageId: 3, label: 'Photo booth prints', mode: 'ordered_received', tally: { claimed: 20, total: 118, lastNumber: 38, souvenir: false, ordered: 12, ready: 3, served: 0, unique: 0, sessions: 0, open: null } }],
};
const SCAN_ANSWERS: Record<string, ScanAnswer> = {
  claimed: { outcome: 'claimed', number: 42, claimed: 42, total: 118 },
  already: { outcome: 'already', number: 17 },
  unreadable: { outcome: 'unreadable' },
  'drawing-claimed': { outcome: 'claimed', number: 89, claimed: 97, total: 118 },
  'souvenir-desk': { outcome: 'already', number: null },
  not: { outcome: 'not_guest' },
  nosignal: { outcome: 'no_signal' },
  // 📶 No signal, kept on the phone (the offline queue) — and the same guest again for the same service.
  kept: { outcome: 'kept', waiting: 3 },
  'kept-again': { outcome: 'kept_again' },
  first: { outcome: 'claimed', number: 42, claimed: 42, total: 118, name: 'Ana' },
  name: { outcome: 'claimed', number: 42, claimed: 42, total: 118, name: 'Ana Reyes' },
  ordered: { outcome: 'ordered', number: 42 },
  'not-ready': { outcome: 'not_ready', number: 42 },
  received: { outcome: 'received', number: 42, claimed: 21, total: 118 },
  served: { outcome: 'served', number: 215, served: 215, unique: 96 },
  added: { outcome: 'added', number: 107, guests: 3 },
  'picked-up': { outcome: 'picked_up', number: 107, claimed: 3, of: 5 },
  'no-session': { outcome: 'no_session' },
  'roam-added': { outcome: 'added', number: 231, guests: 2, mode: 'roaming' },
};

const at2 = (hhmm: string) => `2026-12-18T${hhmm}:00+08:00`;
/** `&numbers=1` — "Your numbers" drawn open on lab rows (frames D · F). */
const LAB_NUMBERS: ScanNumberRow[] = [
  { number: 43, guests: 1, ordered: 1, ready: 0, received: 0, firstAt: at2('20:05'), readyAt: null, receivedAt: null, prints: null, open: false },
  { number: 42, guests: 3, ordered: 0, ready: 3, received: 0, firstAt: at2('19:41'), readyAt: at2('19:58'), receivedAt: null, prints: 3, open: false },
  { number: 41, guests: 2, ordered: 0, ready: 0, received: 2, firstAt: at2('19:36'), readyAt: at2('19:50'), receivedAt: at2('20:01'), prints: 2, open: false },
  { number: 40, guests: 5, ordered: 0, ready: 2, received: 3, firstAt: at2('19:30'), readyAt: at2('19:45'), receivedAt: at2('19:59'), prints: 5, open: false },
];

/**
 * 📷 `&cam=` — the scanner's full-screen camera (drawing `supplier_scan_camera_2026-12-07_fable.html`), drawn open with
 * no camera behind it. Flags, comma-joined: `1` open · `checking` the grey chip · `offline` no signal, 3 kept ·
 * `sent` back online, 3 sent, 2 need a look · `listening` Read a tag pressed · `iphone` a phone that can't read tags ·
 * `nocam` no camera access · `page` the camera down (the page after sending). A phone that reads tags unless `iphone`. Press Your numbers, ⓘ or the pill to open a sheet.
 */
const LAB_NOTES: SupplierScanNote[] = [
  { itemId: 'n1', viewer: 'lab', eventId: 'ic', coverageId: 2, service: 'Souvenir / Giveaways', scannedAt: at2('19:42'), kind: 'already', detail: 'Scanned at 7:42 PM · already claimed · #0017 — nothing new was recorded.' },
  { itemId: 'n2', viewer: 'lab', eventId: 'ic', coverageId: 2, service: 'Souvenir / Giveaways', scannedAt: at2('19:44'), kind: 'refused', detail: 'Scanned at 7:44 PM · not a guest of this event — nothing was recorded.' },
];
/** 📸 `&cam=shots` — the shot's photos (approved 27 Dec 2026) on a shop that holds the tool. Nothing is saved or sent. */
const LAB_SHOTS: ShotSetup = {
  access: 'open',
  seatToken: null,
  ownerTag: null,
  credits: 962,
  creditsLowAt: 100,
  look: {
    names: 'Maria & Jose',
    dateLabel: '12 December 2026',
    shopName: 'Luz & Light Photobooth',
    shopLogoUrl: null,
    shopUrl: 'https://www.setnayan.com/v/luz-and-light',
    storyUrl: 'https://www.setnayan.com/maria-and-jose',
    monogramSvg: null,
  },
};
/** `&cam=shots,low` · `&cam=shots,out` — few credits, and none. */
const LAB_LOW: ShotSetup = { ...LAB_SHOTS, credits: 80 };
const LAB_OUT: ShotSetup = { ...LAB_SHOTS, credits: 0 };
function camLab(cam: string | undefined): ComponentProps<typeof EventHubScanner>['scanLab'] {
  if (!cam) return null;
  const f = new Set(cam.split(','));
  return {
    open: !f.has('page'),
    noCamera: f.has('nocam'),
    nfc: f.has('iphone') ? 'iphone-browser' : f.has('listening') ? 'listening' : 'reads',
    checking: f.has('checking'),
    shots: f.has('shots') ? (f.has('low') ? LAB_LOW : f.has('out') ? LAB_OUT : LAB_SHOTS) : undefined,
    queue: f.has('offline') ? { kind: 'offline', waiting: 3 } : f.has('sent') ? { kind: 'sent', sent: 3 } : null,
    notes: f.has('sent') ? LAB_NOTES : [],
  };
}

/**
 * 🗓 The run of show after a Change the schedule (2026-11-04): `moved` = Guests arrive moved later 10 min, the parts after
 * it with it; `skipped` = Processional skipped. Fixtures only — the lab's Move / Skip write nothing (no database here).
 */
function blocksAfter(state: string | undefined): RunOfShowBlock[] {
  if (state === 'moved') {
    return BLOCKS.map((b, i) => (i >= 2 ? { ...b, start_at: new Date(Date.parse(b.start_at) + 10 * 60_000).toISOString().replace('.000Z', 'Z') } : b));
  }
  if (state === 'skipped') return BLOCKS.map((b) => (b.block_id === 'b4' ? { ...b, run_state: 'skipped' } : b));
  return BLOCKS;
}

export function EventHubLab({ view: rawView, scan, answer, numbers, state, cam }: { view?: string; scan?: string; answer?: string; numbers?: string; state?: string; cam?: string }) {
  const view = eventHubViewOf(rawView);
  const blocks = blocksAfter(state);
  return (
    // The supplier's blue look, as the live page wears it (the supplier shell's `data-supplier-look`).
    <div className="min-h-screen bg-paper" data-supplier-lab="event-hub" data-supplier-look="">
      {/* the live page's "Needs internet" guard (frame `numbers-offline`: Ready greys with no signal) */}
      <NeedsInternetGuard />
      <section className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6" data-event-hub-view={view}>
        <div>
          <EventHubBar
            eventId="ic"
            name="Indalecio & Claire"
            dayWords="Fri, Dec 18"
            view={view}
            exitHref="/vendor-dashboard/on-the-day?event=ic"
            chatHref="/vendor-dashboard/messages/t-ic"
            about="Seda Vertis North, Quezon City · 162 of 180 guests coming · Your tools for the day — only this event."
          />
          <EventHubCounts
            tiles={[
              { key: 'now', value: '2:00 PM', word: 'now · Styling walk-through', href: '#schedule', hot: true },
              { key: 'next', value: state === 'moved' ? '2:40 PM' : '2:30 PM', word: 'next · Guests arrive', href: '#schedule' },
              { key: 'coming', value: '162/180', word: 'coming (RSVP)' },
            ]}
          />
        </div>
        {view === 'scanner' ? (
          <EventHubScanner
            eventId="ic"
            run={scan ? null : RUN}
            floorIsYours={!scan}
            scan={scan ? (SCAN_SERVICES[scan] ?? []) : []}
            scanAnswer={answer ? (SCAN_ANSWERS[answer] ?? null) : null}
            scanNumbers={numbers === '1' ? LAB_NUMBERS : null}
            scanLab={camLab(cam)}
          />
        ) : view === 'announce' ? (
          <EventHubAnnounce
            eventId="ic"
            run={RUN}
            enabled
            recent={[{ broadcast_id: 'a1', body: 'Please take your seats', sender_role: 'coordinator', created_at: '2026-12-18T06:20:00Z' } as never]}
          />
        ) : (
          <>
            <div id="schedule" className="sn-tile-dark relative p-5 sm:p-6">
              <p className="truncate text-2xl font-light text-paper">Indalecio &amp; Claire</p>
              <p className="mt-0.5 truncate text-sm text-paper/60">Seda Vertis North, Quezon City</p>
              <div className="mt-4">
                <FloorClock blocks={blocks} />
              </div>
            </div>
            <RunOfShowHeader eventId="ic" initial={blocks} />
            {/* Floor Command's running order — the REAL control (Start / Done · next and Change the schedule). */}
            <ScheduleUpdater
              eventId="ic"
              action={nextAdvanceAction(blocks, new Date('2026-12-18T14:10:00Z'))}
              remaining={remainingBlockCount(blocks)}
              driftMinutes={null}
              parts={blocks}
              crewAsks={
                state === 'asks'
                  ? [
                      { suggestionId: 's1', blockId: 'b4', who: 'Ate Joy Mendoza', label: 'Processional', startAt: at('15:00') },
                      { suggestionId: 's2', blockId: 'b5', who: 'Kuya Ben', label: 'Dinner is served', startAt: at('18:30') },
                    ]
                  : []
              }
            />
            <p className="text-[13px] text-ink/60" data-lab-standin="">
              Below this on the live page: Floor Command&rsquo;s requests and seat finder, the headcount, your tools and live
              reviews — read from the database, not drawn in the lab.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
