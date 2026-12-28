import { EVENT_CLOCK_COLUMNS } from '@/lib/event-clock';
import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readEventMemories } from '@/lib/event-memories.server';
import { countGalleryFrames } from '@/lib/papic-gallery';
import { viewerSeesCoupleScopedPapic } from '@/lib/papic-gallery-scope';
import { resolveStoredWindow } from '@/lib/papic-window';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { formatCount } from '@/lib/format-number';
import { getIapGate } from '@/lib/request-platform';
import { hostCameraSeat, provisionUploadsCameraAdmin, readHostCamera } from '@/lib/papic-cameras';
import { EventMemoriesGallery } from '@/app/_components/memories/event-memories-gallery';
import { Spotlight } from '@/app/_components/spotlight';
import { HOST_PAGE_TOURS, HOST_PAGE_TOURS_AFTER } from '@/lib/host-page-tours';
import { AddToLibrary } from '@/app/dashboard/[eventId]/studio/papic/_components/add-to-library';
import type { UploadPot } from '@/app/dashboard/[eventId]/studio/papic/_lib/upload-credits';
import { ActionButton } from '@/components/action-button';
import { Plus } from 'lucide-react';
import { routes } from '@/lib/routes';
import { IapPapicSheet } from '@/app/_components/iap/iap-papic-sheet';
import { MagazineCard, readMagazineCard } from '@/app/dashboard/[eventId]/studio/papic/_components/magazine-card';
import { RecapCard } from '@/app/dashboard/[eventId]/studio/papic/_components/recap-card';
import { LifeFlashCard, readLifeFlashCard } from '@/app/dashboard/[eventId]/studio/papic/_components/life-flash-card';
import { ServiceParts, readServicePart } from '@/app/dashboard/[eventId]/studio/_components/service-parts';
import { loadRecapCoupleSummary } from '@/lib/auto-recap';
import { SCOPE_MIN_MOMENTS } from '@/lib/life-story-moment-graph';
import { keepsakeDoors, type KeepsakeKey } from '@/lib/memories-keepsakes';
import { CountdownDoorCard } from './countdown/_components/countdown-door-card';
import { MemoriesKeepsakeRow } from '@/app/_components/memories/memories-keepsake-row';
import { UploadsOpenChoice } from '@/app/dashboard/[eventId]/studio/papic/_components/uploads-open-choice';
import { memoriesUnreadable } from '@/lib/event-memories-words';
import type { MemoriesAlbumKey } from '@/lib/event-memories';
import { MemoriesSettings } from './_components/memories-settings';
import { memoriesNotice } from '@/lib/memories-notice';
import { memoriesManagerRole } from '@/lib/memories-rules.server';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { memoriesKeptFromViewer } from '@/lib/memories-rules';
import { HostsKeepThis, MEMORIES_KEPT_WHY } from '../_components/hosts-keep-this';
import { Suspense } from 'react';
import { Sk } from '@/components/skeletons';
import { SERVICE_NAMES } from '@/lib/service-names';
import { resolvePapicHomeTile } from '@/lib/papic-home-tile';
import { papicGlance } from '@/lib/papic-glance';
import { papicCardPhase } from '@/lib/papic-home-card';
import { papicIsOn } from '@/lib/event-answers';
import { PapicCard, type PapicCardInput } from '@/app/dashboard/[eventId]/_components/home-first-screen';
import { PapicChapterRead } from '@/app/dashboard/[eventId]/_components/papic-chapter-read';
import { PapicCameraSettings, PapicHeadControl, PapicHeadLine } from '@/app/dashboard/[eventId]/studio/papic/_components/papic-camera-settings';
import { PAPIC_OUTCOME_KEYS, PapicOutcomeBanners, hasPapicOutcome, type PapicOutcomes } from '@/app/dashboard/[eventId]/studio/papic/_components/papic-outcome-banners';
import { PapicSelfHeal } from '@/app/dashboard/[eventId]/studio/papic/_components/papic-self-heal';
import { PapicCameraHelp } from '@/app/dashboard/[eventId]/studio/papic/_components/papic-camera-help';
import { readPapicHead } from '@/app/dashboard/[eventId]/studio/papic/_components/guest-cameras-choice';
import { papicGuestCamerasLines } from '@/lib/papic-guest-cameras-line';
import { MemoriesAddPhotosButton } from '@/app/_components/memories/memories-add-photos';
/* 🛑 KEEP. The Papic card moved here from Home (THE ONE BUILD, v113), and its settings open Event Settings with the
   server action `openEventSettings`, which RETURNS RENDERED ROWS (the Maker's editors). Next can only send those when
   THIS ROUTE's server files reach them — the same crash Home fixed on 2026-10-29 (see the matching import in
   `../page.tsx`). This side-effect import puts the action, and so the editors it draws, in Memories' server graph.
   🔒 `../_components/the-settings-sheet-is-in-homes-graph.test.ts`. */
import '../_components/open-event-settings';

/**
 * The outcome keys this page's OWN notice line already says (`memoriesNotice`: Google Drive, adding photos, a
 * supplier's photos) — never said twice, so the Papic card is handed every OTHER Papic outcome only.
 */
const SAID_BY_THE_NOTICE: ReadonlySet<string> = new Set([
  'drive_connected',
  'drive_disconnected',
  'drive_error',
  'uploads_ready',
  'uploads_error',
  'uploads_open_set',
  'vendorMedia',
]);
import type { MemoriesManagerRole } from '@/lib/memories-rules';
import '@/app/papic/guest/_components/papic-challenges.css';
import { BuyDoor } from '@/app/dashboard/[eventId]/_components/closed-controls';

const MEMORIES_PAGE_EVENT_COLUMNS =
  `event_id, event_type, papic_on, papic_window_start, papic_window_end, papic_uploads_open, ${EVENT_CLOCK_COLUMNS}` as const;

// "Turn off" on the face tagging row erases selfies for up to 15 s before it answers (lib/face-selfie-erase.ts).
export const maxDuration = 300;

export const metadata = { title: 'Memories' };

type Props = { params: Promise<{ eventId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * /dashboard/[eventId]/memories — THIS EVENT'S MEMORIES, the event bar's fifth tab (owner 2026-10-23, "Yes", on
 * `prototypes/event_bar_memories_tab_2026-10-23.html` — Memories is this event's gallery, the approved Apple-Photos
 * grid of `prototypes/papic_controller_one_page_2026-10-23.html`).
 *
 * ONE read for every album (`readEventMemories`: Papic · Challenges · Event Hub · Suppliers · Your uploads, the
 * compressed copies only) and one honest count beside it (`countGalleryFrames` — counted with the GRID'S OWN filters, so the number never counts a frame the grid will not draw). For the
 * couple it also draws what is theirs to run: ⚙ Gallery settings (`MemoriesSettings` — the controls that left the
 * Papic page) and + Add photos (the shipped uploader — one press: pick, the camera is claimed on the way; when adding by
 * hand is off, the sheet offers that switch), with its second door, the grid's ＋ Add cell (owner 2026-10-31) — and
 * the KEEPSAKE ROW under the top row: Magazine · Recap · Flash · Thank You, each its shipped card in the house sheet.
 *
 * 🔑 A REFUSED READ IS NEVER AN EMPTY GALLERY — `memoriesUnreadable`, and each album's own read (`refused`).
 * And `refused.photos` is set when ANY capture read errored — said as "couldn't load", never as a smaller gallery.
 * 🔒 A non-couple viewer whose "which suppliers did the couple hide?" read failed sees NO supplier shots
 * (`viewerIsCouple: false` → fail closed) — a refusal must never show what the couple chose to hide (review of #6851).
 */
export default async function EventMemoriesPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  const search = await searchParams;
  // What the last press answered (moderation, + Add photos, a supplier's photos, Google Drive) — said, never silent.
  const notice = memoriesNotice(search);
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const supabase = await createClient();

  const [eventRes, membershipRes, seesAll, count, iap] = await Promise.all([
    supabase
      .from('events')
      .select(MEMORIES_PAGE_EVENT_COLUMNS)
      .eq('event_id', eventId)
      .maybeSingle(),
    supabase.from('event_members').select('member_type').eq('event_id', eventId).eq('user_id', user.id).maybeSingle(),
    // Asked separately, as the Papic page does: an RLS refusal on the couple-only sources is an empty list with no
    // error, indistinguishable from a day nobody shot.
    viewerSeesCoupleScopedPapic(supabase, eventId),
    countGalleryFrames(supabase, eventId),
    getIapGate(),
  ]);
  if (eventRes.error) logQueryError('EventMemoriesPage.event', eventRes.error, { event_id: eventId }, 'graceful_degrade');
  const ev = eventRes.data as
    | {
        event_type: string | null;
        event_date: string | null;
        event_date_precision: string | null;
        event_end_date: string | null;
        papic_on?: unknown;
        papic_window_start: string | null;
        papic_window_end: string | null;
        papic_uploads_open: boolean | null;
        venue_latitude: number | null;
        venue_longitude: number | null;
      }
    | null;
  if (!ev && !eventRes.error) notFound();
  const host = membershipRes.data?.member_type === 'couple';
  /* 🔒 MEMORIES ARE THE HOSTS' (owner 2026-11-21: *"their whole dashboard minus the memories"*). A delegate seat whose
     grant does not open Photos — the booked coordinator's never does — gets the shut tab, said, and NOTHING below
     reads a frame for them. Asked only of a `coordinator` member (a guest's Memories are untouched). */
  if (membershipRes.data?.member_type === 'coordinator') {
    const viewer = await fetchEventViewer(supabase, eventId, user.id);
    if (memoriesKeptFromViewer(viewer)) {
      return <HostsKeepThis title="Memories" kicker="Photos and videos" why={MEMORIES_KEPT_WHY} />;
    }
  }
  /* 👥 WHO MANAGES THE MEMORIES RULES (owner 2026-10-30): the hosts — `host` above, the couple + every co-host — and
     the event's coordinator. Asked only of a non-host (a host needs no second read); a failed read answers null, so a
     refusal hides the ⚙ rather than drawing a control whose save would be refused (`lib/memories-rules.server.ts`). */
  /* ⚡ STARTED TOGETHER, NOT IN TURN (speed pass, 2 Dec 2026 — owner: *"memories loading time so long"*). The album read,
     the ⚙ role read, and (below, for a host) the camera, the keepsakes and the Papic card all ask only for this event and
     this viewer, so none waits for another. The photo grid needs only the album read; everything else is streamed in
     behind its own <Suspense>, so the grid paints first. */
  const managerRoleRead: Promise<MemoriesManagerRole | null> = host
    ? Promise.resolve('host')
    : memoriesManagerRole(supabase, eventId, user.id);

  // `seesAll` = the couple's own sources reach this viewer; a viewer they do not fails closed on the hidden suppliers.
  const isCouple = seesAll;
  const memoriesRead = readEventMemories(supabase, eventId, { host, viewerIsCouple: isCouple });
  // Marked handled at once — the `await` below still throws a refusal into the page, as before.
  memoriesRead.catch(() => undefined);
  managerRoleRead.catch(() => undefined);

  const win = ev
    ? resolveStoredWindow({ windowStart: ev.papic_window_start, windowEnd: ev.papic_window_end, eventDate: ev.event_date, eventDatePrecision: ev.event_date_precision, eventEndDate: ev.event_end_date, eventType: ev.event_type })
    : null;
  // 🍎 In the app — whether or not Apple sells there yet — the sheet names no web price and offers no web checkout
  // (Keep full resolution, the photo wall): `storeShell` OR the Apple gate, never only the gate (review 2026-10-24).
  const appleIap = iap.iap || iap.storeShell;

  // + ADD PHOTOS — the shipped uploader on the uploads camera (owner 2026-10-23: the one upload door, in the thumb
  // row). ONE PRESS (owner 2026-10-26, live: "it seems there is no add photos" · "the turn on is not working as well
  // fix it"): "Choose photos" opens the picker at once, and the camera is claimed on the way (`startAddingPhotos`).
  let addPhotos: React.ReactNode = null;
  // ＋ The thumb row's ＋ only where no Papic block is drawn — the block's Add photos is otherwise the one way to add.
  let rowAdds = false;
  // ＋ The Papic block's "Add photos" opens the picker in the same tap where the uploader is the door (adding is open).
  let addPicksAtOnce = false;
  let keepsakes: React.ReactNode = null;
  let papicCard: React.ReactNode = null;
  if (host) {
    /* 📖 THE KEEPSAKE ROW'S READS (owner 2026-10-31, "Build both") — each card's OWN read, started now so they run beside
       the camera work below, and read ONCE: the answer sizes the row's button AND is handed to the card in its sheet.
       (Marked handled at once; the `await` below still throws a refusal into the page, as the cards' own reads did.) */
    const keepsakeReads = Promise.all([
      readMagazineCard(eventId),
      loadRecapCoupleSummary(eventId),
      readLifeFlashCard(eventId),
      readServicePart(eventId, 'papic'),
    ]);
    keepsakeReads.catch(() => undefined);
    /* 📷 THE PAPIC CARD'S ONE READ (2026-11-08, Papic moved here from Today) — the SAME reader Today uses
       (`resolvePapicHomeTile`), started now beside the keepsakes. A refusal is 'failed' → the card's counts say "—",
       never 0. Drawn where Today drew it: the couple's, on the web, and in the app only where Apple sells. */
    const papicCardShown = !iap.storeShell || iap.iap;
    rowAdds = !papicCardShown;
    const papicTileRead = papicCardShown
      ? resolvePapicHomeTile(createAdminClient(), eventId, true).catch((): 'failed' => 'failed')
      : null;
    // ⚠ ABSENT MEANS OPEN — the switch's own rule (`the-uploads-switch-is-real.test.ts`), read off the one event select.
    const uploadsRow = ev;
    const uploadsOpen = uploadsRow?.papic_uploads_open ?? true;
    const admin = createAdminClient();
    /* 🪪 THE CAMERA IS MINTED HERE TOO — this render already ran the couple check (`host`, the viewer's OWN membership
       read on their own session), and the event id is the route's, never a form field: the same two facts that make
       the studio render safe (`the-uploads-camera-has-no-back-door.test.ts`). Until 2026-10-26 only the studio page
       minted it, and since 2026-10-24 that page sends the couple to Home before it gets there — so on 7 of 13 live
       events the sheet's press found no camera and could only ever answer "please try again". Idempotent (the
       UNIQUE upsert), best-effort, never throws; the same capture window as every camera.
       👥 ONE PER HOST (owner 2026-10-31, "yes. papic credits still"): it mints THIS host's own camera (the 4th argument
       is the viewer's own id, never a form field) when they have none and no spare is waiting, so each couple member and
       each co-host adds photos on their own camera — all from the one shared pool. */
    /* ⚡ THE CAMERA'S CHAIN RUNS BESIDE THE ALBUM READ (speed pass, 2 Dec 2026) — mint → this host's camera → what it can
       spend, in that order (each needs the one before), but no longer in front of the photo grid: the uploader it feeds
       is streamed in (`HostAddToLibrary`). Same calls, same order, same arguments. */
    const seatRead: Promise<{ token: string | null; pot: UploadPot }> = (async () => {
      if (uploadsOpen && win) {
        await provisionUploadsCameraAdmin(admin, eventId, { validFrom: win.startIso, validUntil: win.endIso }, user.id);
      }
      const hostCam = await readHostCamera(admin, eventId, user.id);
      if (hostCam.readFailed) logQueryError('EventMemoriesPage.uploadsSeat', { message: 'host camera read refused' }, { event_id: eventId }, 'graceful_degrade');
      const seat = hostCameraSeat(hostCam.pick);
      // The token reaches the browser only once the camera is THIS person's; a spare is claimed by the picker on the pick.
      const mineSeat = hostCam.pick?.kind === 'mine' ? hostCam.pick.seat : null;
      const token = mineSeat && mineSeat.claimer_user_id === user.id ? (mineSeat.claim_qr_token ?? null) : null;
      /* 🪙 WHAT THIS CAMERA CAN STILL SPEND (owner 2026-10-25: "adding photos will use up papic credits") — the presign
         gate's OWN question (`papic_capture_points_available`: the seat's own credits + the event's one pot), so the
         number on the sheet is the number the server refuses at. (The Unlock pass that once shot unmetered is retired, 2026-11-05.)
         A read that failed is null — "Couldn't check", never 0. Asked whenever the uploader is drawn — claimed or not. */
      let pot: UploadPot = null;
      if (uploadsOpen && seat?.seat_id) {
        const { data: left, error: potErr } = await admin.rpc('papic_capture_points_available', {
          p_seat_id: seat.seat_id,
          p_event_id: eventId,
        });
        if (potErr) logQueryError('EventMemoriesPage.uploadsPot', potErr, { event_id: eventId }, 'graceful_degrade');
        pot = typeof left === 'number' ? Math.max(0, left) : null;
      }
      return { token, pot };
    })();
    seatRead.catch(() => undefined);
    addPhotos = !uploadsOpen ? (
      <UploadsOpenChoice eventId={eventId} open={false} variant="row" back="memories" />
    ) : (
      <Suspense fallback={<Sk className="h-12 w-full rounded-xl" />}>
        <HostAddToLibrary eventId={eventId} seatRead={seatRead} iap={iap} />
      </Suspense>
    );
    addPicksAtOnce = uploadsOpen;

    /* 📖 Streamed (speed pass, 2 Dec 2026): the row waits for its four reads on its own, never in front of the grid.
       No fallback — a row with nothing to offer draws nothing, so a placeholder would promise a row that may not come. */
    keepsakes = (
      <Suspense key="keepsakes" fallback={null}>
        <KeepsakeRowRead eventId={eventId} reads={keepsakeReads} />
      </Suspense>
    );

    /*
      📷 PAPIC — ONE CARD, IN MEMORIES (THE ONE BUILD, owner 8 Nov 2026: *"Papic + Thank You into Memories"*; supersedes
      2026-10-26 "THE PAPIC CARD LIVES ON HOME › TODAY"), FIRST ON THE PAGE since 20 Nov (owner, "memories approved":
      `prototypes/memories_redesign_2026-11-20/`): the head switch, ONE state line (the gate's answer —
      `papicGuestCamerasLines`), ONE big "credits left" (Total · Taken in its ⓘ), Add photos · Get more credits, and every Papic
      setting RISEN full screen from the block ("Shooting into" first; `seat="memories"`, so each save lands back HERE).
      Thank You is already this page's keepsake door — never two doors (`thankYouHref: null`). Old links
      (`/studio/papic…`, `/dashboard/<id>?papic=open…`) forward here (`lib/legacy-redirects.ts`).
    */
    if (papicCardShown) {
      const outcomes: PapicOutcomes = {};
      for (const k of PAPIC_OUTCOME_KEYS) {
        const v = search[k];
        if (!SAID_BY_THE_NOTICE.has(k) && typeof v === 'string') outcomes[k] = v;
      }
      const poolError = typeof search.papic_pool_error === 'string' ? search.papic_pool_error : null;
      // 📷 Streamed (speed pass, 2 Dec 2026): the card waits for its tile + head reads on its own. Its placeholder keeps
      // the card's place at the top, so the grid under it does not jump when it lands.
      papicCard = (
        <Suspense key="papic" fallback={<Sk className="mx-4 mt-3 h-36 rounded-2xl" />}>
          <PapicCardRead
            eventId={eventId}
            papicSwitch={ev?.papic_on}
            win={win}
            eventDate={ev?.event_date ?? null}
            tileRead={papicTileRead}
            iap={iap}
            addPhotos={addPhotos !== null}
            outcomes={outcomes}
            poolError={poolError}
          />
        </Suspense>
      );
    }
  }

  const [read, managerRole] = await Promise.all([memoriesRead, managerRoleRead]);
  const items = read.items;
  const papicItems = items.filter((i) => i.memSource !== 'hub');
  const hubCount = items.length - papicItems.length;
  const vendorShown = papicItems.filter((p) => p.source === 'vendor').length;
  // 📸 The measured count less what a chapter holds back from this viewer (Memories by chapter) — never a frame the grid
  // will not draw.
  const papicTotal = seesAll ? (count === null ? null : Math.max(0, count - read.withheldCount) + vendorShown) : papicItems.length;
  const unreadable = read.refused.photos || (memoriesUnreadable(papicItems.length, papicTotal) && hubCount === 0);
  if (read.refused.photos) {
    // The reads themselves swallow their errors into [] — say so here, so the refusal reaches Sentry too.
    logQueryError('EventMemoriesPage.gallery', { message: 'a capture read was refused' }, { event_id: eventId });
  }
  const refusedParts: MemoriesAlbumKey[] = [
    ...(read.refused.hub ? (['hub'] as const) : []),
    ...(read.refused.challenges ? (['challenges'] as const) : []),
  ];

  return (
    /* 🖥 From 701 the library sits in the 48-rem reading column, centred (owner 2026-11-16, DECISION_LOG 75a46e3c
       item 12: "Memories on desktop is a 48rem column" — it was the 64-rem wide stage, RW-343); FROM 1024 IT TAKES THE
       FULL WIDTH (owner "Yes, all 8", the later 16 Nov row — event dashboard drawing v13 Q4: "Memories full width
       (6 photos/row at 1280, 8 at 1600)"; the columns are `lib/gallery-zoom.ts`). Below 701 this div is an unstyled
       block, so the phone is unchanged. 🔒 `the-memories-stage-is-48rem-then-full-width.test.ts`. */
    <div className="tab:mx-auto tab:w-full tab:max-w-3xl lg:max-w-none" data-memories-stage="">
    {/* 🔒 WITHHELD, NOT ABSENT — a viewer the couple's sources do not reach (a coordinator) is told the guests' and
        crew's photos exist and are the couple's; zero photos must never read as "there are none". Moved with the
        library from the Papic page (`lib/papic-gallery-scope.test.ts`). */}
    {notice ? (
      <p
        role={notice.tone === 'bad' ? 'alert' : 'status'}
        className={`mx-4 mt-3 rounded-xl px-3 py-2 text-[13px] ${notice.tone === 'bad' ? 'bg-danger-50 text-danger-900' : 'bg-success-50 text-success-900'}`}
        data-memories-notice={notice.tone}
      >
        {notice.text}
      </p>
    ) : null}
    {seesAll ? null : (
      <p className="px-4 pt-3 text-[13px] text-ink/60" data-memories-withheld="">
        You&rsquo;re seeing what the couple&rsquo;s suppliers shot for their records. The photos the crew and guests took belong to the couple and aren&rsquo;t
        shared with you.
      </p>
    )}
    <EventMemoriesGallery
      eventId={eventId}
      items={items}
      host={host}
      challenges={read.challenges}
      chapters={read.chapters}
      programByDay={read.programByDay}
      chapterList={read.chapterList}
      totals={{ all: papicTotal === null ? null : papicTotal + hubCount, papic: papicTotal === null ? null : papicTotal - vendorShown - papicItems.filter((p) => p.uploads).length }}
      cappedLine={
        !unreadable && papicTotal !== null && papicTotal > papicItems.length && papicItems.length > 0
          ? `${formatCount(papicTotal)} kept · the latest from each camera shown here`
          : null
      }
      emptyLine={seesAll ? 'Your photos land here as your guests and suppliers shoot.' : 'Nothing has been shared with you yet.'}
      unreadable={unreadable}
      refusedParts={refusedParts}
      timeZone={ev ? eventTimezoneFromCoords(ev.venue_latitude, ev.venue_longitude) : null}
      settings={
        managerRole ? (
          <MemoriesSettings eventId={eventId} loginEmail={user.email ?? null} appleIap={appleIap} role={managerRole} />
        ) : null
      }
      addPhotos={addPhotos}
      rowAdds={rowAdds}
      addPicksAtOnce={addPicksAtOnce}
      keepsakes={keepsakes}
      papic={papicCard}
      blockedGuests={read.blockedGuests}
      suppliers={read.suppliers}
      // 🏷 Tag in the viewer — the hosts and the coordinator (the 2026-10-30 Memories ruling); the action re-checks.
      canTag={managerRole !== null}
    />
    {/* 🔦 First visit only — a new feature gets its spotlight (house rule), after the host journey. */}
    <Spotlight tourKey={HOST_PAGE_TOURS.memories} after={HOST_PAGE_TOURS_AFTER} replay="page" />
    </div>
  );
}

/**
 * ＋ THE UPLOADER, streamed (speed pass, 2 Dec 2026) — the shipped `AddToLibrary` on this host's own camera, handed the
 * camera chain's answer (`seatRead`: the token once the camera is theirs, and what it can still spend). Moved out of the
 * page body unchanged so the photo grid never waits for the mint → camera → pot round trips.
 */
async function HostAddToLibrary({
  eventId,
  seatRead,
  iap,
}: {
  eventId: string;
  seatRead: Promise<{ token: string | null; pot: UploadPot }>;
  iap: { iap: boolean; storeShell: boolean };
}) {
  const { token, pot } = await seatRead;
  // The ONE Get more credits (it read "Add more" until walkthrough 5 § 2c, 1 Dec 2026) — Apple's sheet in the app (it sells there), the web's sheet on the web; the app without Apple's
  // shop offers no web checkout (the rule `appleIap` above records), so no door there.
  const buy = iap.iap ? (
    <BuyDoor><IapPapicSheet eventId={eventId} left={typeof pot === 'number' ? pot : null} label="Get more credits" /></BuyDoor>
  ) : iap.storeShell ? null : (
    // 🛒 On the web, "Get more credits" opens Event services with the photo sizes ready (owner 2026-11-23: one place to buy).
    <BuyDoor><ActionButton tone="brand" icon={<Plus aria-hidden strokeWidth={1.9} />} label="Get more credits" href={routes.dashboard.eventServices(eventId, 'photos')} /></BuyDoor>
  );
  return <AddToLibrary token={token} eventId={eventId} pot={pot} buy={buy} />;
}

/** 📖 THE KEEPSAKE ROW, streamed (speed pass, 2 Dec 2026) — its four reads, read ONCE, sized the row and handed to each card. */
async function KeepsakeRowRead({
  eventId,
  reads,
}: {
  eventId: string;
  reads: Promise<[Awaited<ReturnType<typeof readMagazineCard>>, Awaited<ReturnType<typeof loadRecapCoupleSummary>>, Awaited<ReturnType<typeof readLifeFlashCard>>, Awaited<ReturnType<typeof readServicePart>>]>;
}) {
  const [magazine, recap, flash, thankYou] = await reads;
  // Each door opens its SHIPPED card, handed the read above, in its sheet seat (2026-11-20: the sheet's head says the
  // title once; the card gives its one line + ⓘ and one main button).
  const cards: Record<KeepsakeKey, React.ReactNode> = {
    magazine: <MagazineCard eventId={eventId} state={magazine} seat="sheet" />,
    recap: <RecapCard eventId={eventId} state={recap} seat="sheet" />,
    flash: <LifeFlashCard eventId={eventId} state={flash} seat="sheet" />,
    // 🎬 The Thank-You Video door — out of the ⚙, ONE home: this row (owner 2026-10-31).
    'thank-you': <ServiceParts eventId={eventId} service="papic" door={thankYou} seat="sheet" />,
    // ⏳ The Event Ultra countdown video (owner, planning session 7 Dec 2026) — its page answers the lock itself.
    countdown: <CountdownDoorCard eventId={eventId} />,
  };
  const doors = keepsakeDoors({
    magazine,
    recap,
    flash,
    flashMin: SCOPE_MIN_MOMENTS.event,
    thankYou: thankYou !== null,
  });
  /* 🔑 Keyed: its props carry ASYNC server cards, so the element reaches the client still resolving, and React (dev)
     then asks it for a list key where the gallery draws it among its siblings (measured in the lab, 2026-10-31). */
  return <MemoriesKeepsakeRow key="keepsakes" doors={doors} cards={cards} />;
}

/**
 * 📷 THE PAPIC CARD, streamed (speed pass, 2 Dec 2026) — FIRST ON THE PAGE since 20 Nov (owner, "memories approved":
 * `prototypes/memories_redesign_2026-11-20/`); the same card, the same reads (`resolvePapicHomeTile` + `readPapicHead`),
 * only no longer in front of the photo grid. A refused tile read is 'failed' → the card's counts say "—", never 0.
 */
async function PapicCardRead({
  eventId,
  papicSwitch,
  win,
  eventDate,
  tileRead,
  iap,
  addPhotos,
  outcomes,
  poolError,
}: {
  eventId: string;
  papicSwitch: unknown;
  win: ReturnType<typeof resolveStoredWindow> | null;
  eventDate: string | null;
  tileRead: Promise<Awaited<ReturnType<typeof resolvePapicHomeTile>> | 'failed'> | null;
  iap: { iap: boolean };
  addPhotos: boolean;
  outcomes: PapicOutcomes;
  poolError: string | null;
}) {
  const papicOn = papicSwitch === undefined ? null : papicIsOn(papicSwitch);
  // The head's facts — the SAME cached read the head's control and its line make (`readPapicHead`), so the line the
  // switch says on a pick and the line the server draws are one wording (`lineFor`).
  const [tile, head] = await Promise.all([tileRead ?? ('failed' as const), readPapicHead(eventId, papicOn)]);
  const cameras = head.dates ? papicGuestCamerasLines(head, head.dates, Date.now()) : null;
  const now = papicGlance({
    permitted: true,
    tile,
    window: { startDate: win?.startDate ?? null, endIso: win?.endIso ?? null },
    eventDate,
    papicOn,
  });
  // Get more credits is this page's own, exactly: Apple's sheet in the app · the web's sheet on the web — opened on
  // arrival when a purchase answered with an error or `?buy=1`. Beside "Add photos" (the main button) since 20 Nov.
  const cardBuy = iap.iap ? (
    <BuyDoor><IapPapicSheet eventId={eventId} left={now.count} label="Get more credits" /></BuyDoor>
  ) : (
    // 🛒 One place to buy (owner 2026-11-23): the web's "Get more credits" is Event services, photo sizes open.
    <BuyDoor><ActionButton tone="neutral" icon={<Plus aria-hidden strokeWidth={1.9} />} label="Get more credits" href={routes.dashboard.eventServices(eventId, 'photos')} /></BuyDoor>
  );
  const card: PapicCardInput = {
    phase: win ? papicCardPhase(win.startIso, win.endIso, Date.now()) : null,
    thankYouHref: null,
    headControl: (
      <Suspense fallback={null}>
        <PapicHeadControl eventId={eventId} papicOn={papicOn} />
      </Suspense>
    ),
    headLine: (
      <Suspense fallback={SERVICE_NAMES.papic.brand}>
        <PapicHeadLine eventId={eventId} papicOn={papicOn} />
      </Suspense>
    ),
    lineFor: cameras?.byHead ?? null,
    counts: { total: now.total, left: now.count },
    buy: cardBuy,
    add: addPhotos ? <MemoriesAddPhotosButton /> : null,
    chapter: (
      <Suspense fallback={null}>
        <PapicChapterRead eventId={eventId} />
      </Suspense>
    ),
    defaultOpen: hasPapicOutcome(outcomes) || Boolean(poolError),
    settings: (
      <>
        {hasPapicOutcome(outcomes) ? (
          <div className="pb-4" data-papic-card-outcome="">
            <PapicOutcomeBanners eventId={eventId} search={outcomes} appleIap={iap.iap} />
          </div>
        ) : null}
        <Suspense fallback={null}>
          <PapicCameraSettings eventId={eventId} seat="memories" />
        </Suspense>
        <PapicCameraHelp appleIap={iap.iap} />
        <Suspense fallback={null}>
          <PapicSelfHeal eventId={eventId} />
        </Suspense>
      </>
    ),
  };
  return <PapicCard key="papic" card={card} />;
}
