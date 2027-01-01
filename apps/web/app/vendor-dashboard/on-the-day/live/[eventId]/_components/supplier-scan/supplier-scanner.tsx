'use client';

/**
 * 🎟 THE SUPPLIER CLAIM SCANNER — the Event Hub's Scanner view, for a service whose scanner is ON (approved prototype
 * `prototypes/supplier_scan_2026-10-03_fable.html`, frames B · C · C′; DECISION_LOG 2026-09-25 / 2026-10-03 /
 * 2026-10-29). Closed: the service, its mode, the last number and the count, and Start scanning. Open: the camera,
 * the mode in the chip, NFC listening where this phone can, and ONE result line per scan:
 *
 * 📷 OPEN = THE CAMERA, FULL SCREEN (owner 7 Dec 2026 "make it similar to the camera page"; drawing
 * `supplier_scan_camera_2026-12-07_fable.html`, approved 8 Dec "Approve, no extras"): Start scanning opens
 * `SupplierScanCamera` over the page — the Papic camera's scanner look, the answer in its chip, Your numbers · Done ·
 * Read a tag at the thumb. Only the look moved: every scan, count, queue and read below is as it was. Closed, the page
 * is unchanged.
 *
 *   ✓ #0042 · Claimed 142 of 176   ·   Already claimed · #0017   ·   Not a guest of this event
 *
 * 🔢 Count only — a name shows only when the scan action read it under this person's own access (a coordinator the
 * hosts approved).
 * 📶 NO SIGNAL (owner 2026-10-28 EV3 "scans … QUEUE offline and sync later; double claims surfaced, never lost";
 * 2026-11-23 "Scanner … must work offline"): the scan is KEPT on this phone, on the shipped offline daemon's
 * `supplier_scan` queue (`lib/offline/supplier-scan-queue.ts` — the Check-in desk's shape, never a second queue) →
 * "✓ Saved on this phone". The number is still the database's: it is given when the scan is sent, and "Already
 * claimed" / "Not a guest of this event" come back then under "Needs a look". The same guest twice for one service on
 * this phone is caught at once ("Already saved on this phone"). Ready, New shot and Done need internet (R15 grey).
 *
 * The camera half is the shared `useLiveQrScan` (one camera at a time on iOS; it comes back when iOS takes it); the
 * tag half is the shared `useNfcTagReader`; a tag and a QR are judged by the ONE parser (`guestTokenFromTag` →
 * `parseGuestQrPayload`). The phone's own camera app is never used — it would open the guest's link and sign the
 * supplier in AS the guest (DECISION_LOG 2026-09-25, the `/[slug]/redeem` trap).
 *
 * 🔎 FIND BY NAME (fault B2, owner 9 Dec 2026 "Yes, add it"): a guest whose QR will not read is found by first name
 * (`FindByName`, one quiet button beside Start scanning) and claimed through the SAME `send` — the same claim op
 * (via 'manual', the picked guest's id), the same answer line, offline queue and refusals. A plain supplier sees
 * "Ana R."; a coordinator the hosts approved, the full name they already read.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Nfc, RotateCw, ScanLine, Search } from 'lucide-react';
import type { QueuedSupplierScan, SupplierScanNote } from '@/lib/offline/supplier-scan-queue';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { Explain } from '@/app/_components/explain';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { formatCount } from '@/lib/format-number';
import { NO_CAMERA_ACCESS, useLiveQrScan } from '@/lib/use-live-qr-scan';
import { useNfcTagReader } from '@/app/_components/use-nfc-tag-reader';
import { guestTokenFromTag, nfcReadFailureCopy } from '@/lib/nfc-tag';
import { parseGuestQrPayload } from '@/lib/checkin';
import { deviceOs } from '@/lib/apple-device';
import {
  NFC_DEVICE_TABLE,
  nfcLine,
  nfcPlace,
  scanModeLabel,
  scanNumberLabel,
  tallyWords,
  isSessionMode,
  withPickedName,
  type FoundGuest,
  type ScanAnswer,
  type ScanNumberRow,
} from '@/lib/supplier-scan';
import { liveViewFilter } from '@/lib/papic-photo-styles';
import type { ShotSetup } from '@/lib/supplier-shot-photos';
import { FindByName } from './find-by-name';
import { useShotPhotos } from './use-shot-photos';
import { useCameraChoice, useWatchCameras } from './use-camera-choice';
import { CameraGone, CameraPick, IphoneAsCamera } from './camera-pick';
import { CableAbout, CableStrip, PluggedShot, PoseStage, ProofStage, RoamingShoot } from './shot-stages';
import { ShotPanel } from './shot-panel';
import { NumbersList, YourNumbers, useScanNumbers } from './your-numbers';
import { TALLY_UNREAD_ONE, TALLY_UNREAD_SESSION, SupplierScanCamera } from './supplier-scan-camera';
import { NeedsALook, QueueLine, ScannerAboutWords, queueState, useScanWords, type QueueState } from './scan-lines';
import type { EventScanService, ScanTally } from '@/lib/supplier-scan.server';
import { SCANS_ARE_FOR } from '@/lib/vendor-duties';
import { supplierScan } from '@/app/_actions/supplier-scan-actions';
import { Sk } from '@/components/skeletons';

type Tally = ScanTally | null;

// The daemon-backed queue, loaded on first need — none of it is in the console's first load.
const offlineQueue = () => import('@/lib/offline/supplier-scan-queue');
const browserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export function SupplierClaimScanner({
  eventId,
  services,
  viewer = null,
  initialAnswer = null,
  labNumbers = null,
  lab = null,
}: {
  /** The dev lab's camera frames only (`/dev/supplier-lab?s=event-hub&view=scanner&cam=…`): the camera drawn open with
   *  no real camera behind it, and the states a lab cannot reach (no camera, a phone that reads tags, no signal). */
  lab?: {
    open?: boolean;
    noCamera?: boolean;
    nfc?: 'reads' | 'listening' | 'iphone-browser';
    queue?: QueueState;
    notes?: SupplierScanNote[];
    checking?: boolean;
    shots?: ShotSetup;
  } | null;
  /** The signed-in account (its user id) — the offline queue keeps and sends only this account's scans. None (the dev
   *  lab) → a scan with no signal is not kept, and says so. */
  viewer?: string | null;
  /** The dev lab's "Your numbers", drawn open (its frames only). */
  labNumbers?: ScanNumberRow[] | null;
  eventId: string;
  services: EventScanService[];
  /** The result line to open on — the dev lab's frames only (`/dev/supplier-lab?s=event-hub&view=scanner&scan=…`). */
  initialAnswer?: ScanAnswer | null;
}) {
  const [coverageId, setCoverageId] = useState<number>(services[0]!.coverageId);
  const service = services.find((s) => s.coverageId === coverageId) ?? services[0]!;
  // 🎟 Your numbers, held once: the page's list and the camera's sheet draw the same rows, so a Ready in one shows in the other.
  const numbers = useScanNumbers(eventId, service.coverageId, labNumbers);
  // Each service keeps its own count on this screen; a scan moves it at once (a save never resets the screen).
  const [tallies, setTallies] = useState<Record<number, Tally>>(() =>
    Object.fromEntries(
      services.map((s) => [
        s.coverageId,
        s.tally ?? null,
      ]),
    ),
  );
  // A fresh server answer (the refresh after saved scans were sent) brings the database's counts — take them.
  const firstServices = useRef(services);
  useEffect(() => {
    if (firstServices.current === services) return;
    firstServices.current = services;
    setTallies((all) => ({ ...all, ...Object.fromEntries(services.filter((s) => s.tally).map((s) => [s.coverageId, s.tally])) }));
  }, [services]);
  const tally = tallies[service.coverageId] ?? null;
  // 🔁 The count could not be read (`tally` null): the page and the camera both say so, with Try again — the page's own
  // read once more (the fresh answer's counts are taken above). Never drawn as an empty camera.
  const [countRetrying, startCountRetry] = useTransition();
  const [answer, setAnswer] = useState<ScanAnswer | null>(initialAnswer);
  const router = useRouter();
  const toast = useToast();
  const retryCount = () =>
    startCountRetry(() => {
      // one-render: keep (retry) — a person's Try again after the count's read failed; no server action ran before it.
      router.refresh();
    });
  const [busy, setBusy] = useState(lab?.checking ?? false);
  // 📷 The camera is up (Start scanning) until Done or Back — it stays up with no camera access, to say so and Try again.
  const [camOpen, setCamOpen] = useState(lab?.open ?? false);
  // 🔎 Find by name is open (the sheet over the page).
  const [findOpen, setFindOpen] = useState(false);
  const busyRef = useRef(false);

  // 📶 The offline queue: this account's scans still waiting on this phone, what came back when they were sent, and
  // whether the last pass got through.
  const [queued, setQueued] = useState<QueuedSupplierScan[]>([]);
  const [notes, setNotes] = useState<SupplierScanNote[]>(lab?.notes ?? []);
  const [online, setOnline] = useState(true);
  const [sent, setSent] = useState<number | null>(null);
  const sending = useRef(false);

  const refreshQueue = useCallback(async () => {
    if (!viewer) return 0;
    const q = await offlineQueue();
    const items = await q.queuedSupplierScans(viewer, eventId);
    setQueued(items);
    setNotes(q.readSupplierScanNotes(viewer, eventId));
    return items.length;
  }, [viewer, eventId]);

  const sendQueued = useCallback(async () => {
    if (!viewer || sending.current || browserOffline()) return;
    sending.current = true;
    try {
      const q = await offlineQueue();
      const waiting = (await q.queuedSupplierScans(viewer, eventId)).length;
      if (waiting === 0) return;
      const n = await q.sendQueuedSupplierScans(viewer);
      const left = await refreshQueue();
      if (left < waiting) {
        setOnline(true);
        setSent(n);
        // The counts moved on the server while this phone was away — read them again (the page's own answer).
        // one-render: keep (retry) — the offline daemon sent kept scans through its own handler; no server action here rendered.
        router.refresh();
      }
    } catch {
      // Still no way through — the scans stay on this phone for the next try.
    } finally {
      sending.current = false;
    }
  }, [viewer, eventId, refreshQueue, router]);

  useEffect(() => {
    if (!viewer) return;
    setOnline(!browserOffline());
    void refreshQueue()
      .then((n) => (n > 0 ? sendQueued() : undefined))
      .catch(() => undefined);
    const back = () => {
      setOnline(true);
      void sendQueued();
    };
    const gone = () => setOnline(false);
    window.addEventListener('online', back);
    window.addEventListener('offline', gone);
    return () => {
      window.removeEventListener('online', back);
      window.removeEventListener('offline', gone);
    };
  }, [viewer, refreshQueue, sendQueued]);

  const dismissNote = useCallback(
    async (itemId: string) => {
      if (!viewer) return;
      const q = await offlineQueue();
      q.dismissSupplierScanNote(viewer, itemId);
      setNotes(q.readSupplierScanNotes(viewer, eventId));
    },
    [viewer, eventId],
  );

  /** No signal: keep the scan on this phone — never a silent loss. */
  const keep = useCallback(
    async (token: string, via: 'qr' | 'nfc' | 'manual') => {
      setOnline(false);
      if (!viewer) {
        setAnswer({ outcome: 'no_signal' });
        return;
      }
      try {
        const q = await offlineQueue();
        const waiting = await q.queuedSupplierScans(viewer, eventId);
        // Unlimited counts every scan; every other mode counts a guest once per service until it is sent.
        if (service.mode !== 'unlimited' && waiting.some((w) => w.coverageId === service.coverageId && w.token === token)) {
          setAnswer({ outcome: 'kept_again' });
          return;
        }
        const kept = await q.queueSupplierScan({ viewer, eventId, coverageId: service.coverageId, service: service.label, token, via });
        const all = [...waiting, kept];
        setQueued(all);
        setSent(null);
        setAnswer({ outcome: 'kept', waiting: all.length });
      } catch {
        // 🔑 Never a silent loss: if this phone cannot even keep it (private window, storage full), say so.
        setAnswer({ outcome: 'no_signal' });
      }
    },
    [viewer, eventId, service.coverageId, service.label, service.mode],
  );

  const send = useCallback(
    async (raw: string, via: 'qr' | 'nfc' | 'manual', picked: string | null = null) => {
      if (busyRef.current) return;
      // A pick by name carries the guest's id (the database checks it is a guest of THIS event); a scan, its code.
      const token = via === 'manual' ? raw : parseGuestQrPayload(raw);
      if (!token) {
        setAnswer({ outcome: 'unreadable' });
        return;
      }
      busyRef.current = true;
      setBusy(true);
      try {
        if (browserOffline()) {
          await keep(token, via);
          return;
        }
        let reply: Awaited<ReturnType<typeof supplierScan>>;
        try {
          reply = await supplierScan({ op: 'claim', eventId, coverageId: service.coverageId, raw: token, via });
        } catch {
          // The request did not get through — whatever the browser says about its connection. Keep it.
          await keep(token, via);
          return;
        }
        setOnline(true);
        const a: ScanAnswer = withPickedName(
          reply.op === 'claim' ? reply.result : { outcome: 'refused', message: 'Something stopped the scan. Try again.' },
          picked,
        );
        setAnswer(a.outcome === 'already' || a.outcome === 'added' || a.outcome === 'no_session' ? { ...a, mode: service.mode } : a);
        // The count moves with the answer — a save never resets the screen.
        setTallies((all) => {
          const t = all[service.coverageId];
          if (!t) return all;
          const next =
            a.outcome === 'claimed'
              ? { ...t, claimed: a.claimed, total: a.total, lastNumber: Math.max(t.lastNumber, a.number) }
              : a.outcome === 'ordered'
                ? { ...t, ordered: t.ordered + 1, lastNumber: Math.max(t.lastNumber, a.number) }
                : a.outcome === 'received'
                  ? { ...t, claimed: a.claimed, total: a.total, ready: Math.max(0, t.ready - 1) }
                  : a.outcome === 'served'
                    ? { ...t, served: a.served, unique: a.unique, claimed: a.unique, lastNumber: Math.max(t.lastNumber, a.number) }
                    : a.outcome === 'added'
                      ? { ...t, ordered: t.ordered + 1, open: { number: a.number, guests: a.guests } }
                      : a.outcome === 'picked_up'
                        ? { ...t, claimed: t.claimed + 1, ready: Math.max(0, t.ready - 1) }
                        : t;
          return { ...all, [service.coverageId]: next };
        });
        // A scan got through — anything this phone kept goes now too.
        if (queued.length > 0) void sendQueued();
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [eventId, service.coverageId, service.mode, keep, queued.length, sendQueued],
  );

  // 📸 The shot's photos (P2) — null-ready unless this shop holds the Photobooth tool.
  const shots = useShotPhotos({
    eventId,
    coverageId: service.coverageId,
    roaming: service.mode === 'roaming',
    wanted: isSessionMode(service.mode),
    open: tally?.open ?? null,
    cameraOpen: camOpen,
    lab: lab?.shots ?? null,
  });
  const posing = shots.ready !== null && shots.stage !== 'scan';
  const choice = useCameraChoice();
  const { scanning, cameraError, videoRef, start, stop, forget } = useLiveQrScan((raw) => (posing ? undefined : send(raw, 'qr')), {
    repeatAfterMs: 2500,
    photos: shots.ready !== null,
    camera: choice,
  });
  useWatchCameras(choice, scanning, videoRef);
  const cameras = { ...choice.view, pick: (id: string) => void (choice.choose(id, choice.view.cameras) && start()) };
  // A new service on screen: forget the last code seen, so a guest's QR still in frame is read again — for the new
  // service — on the next frame (review of PR #8869: the switch was silent until the code left view for 2.5 s). It runs
  // after the switch is drawn, when the camera already answers with the new service's `send`; the camera stays open.
  useEffect(() => {
    forget();
  }, [service.coverageId, forget]);

  const reader = useNfcTagReader((urls) => {
    const hit = guestTokenFromTag(urls, parseGuestQrPayload);
    if (hit.token) void send(hit.token, 'nfc');
    else setAnswer({ outcome: 'unreadable' });
  });
  const [isIos, setIsIos] = useState(false);
  useEffect(() => {
    setIsIos(['iphone', 'ipad'].includes(deviceOs(navigator.userAgent, navigator.maxTouchPoints)));
  }, []);
  const nfc = lab?.nfc ? { ...reader, supported: lab.nfc !== 'iphone-browser', listening: lab.nfc === 'listening' } : reader;
  const place = lab?.nfc === 'iphone-browser' ? 'iphone-browser' : nfcPlace({ nfcSupported: nfc.supported, isIos });
  const camError = lab?.noCamera ? NO_CAMERA_ACCESS : cameraError;

  // Switching service closes the reader — the next scan must count for the service on screen. On the page it closes the
  // camera too (as shipped); in the full-screen camera the pill names the new service, so the camera scans on for it.
  const pick = (k: string) => {
    const id = Number(k);
    if (id === service.coverageId) return;
    if (!camOpen) stop();
    nfc.stop();
    setAnswer(null);
    setCoverageId(id);
  };

  // A guest picked by name: the sheet closes and the claim goes through the scan's own `send`.
  const pickFound = (g: FoundGuest) => {
    setFindOpen(false);
    setAnswer(null);
    void send(g.guestId, 'manual', g.name);
  };

  const words = useScanWords(answer);
  const options = useMemo(() => services.map((s) => ({ key: String(s.coverageId), label: s.label })), [services]);
  // Done (or Back): the camera and the reader close, and the page behind is as it was.
  const done = () => {
    stop();
    nfc.stop();
    setCamOpen(false);
    setAnswer(null);
  };
  const queue = lab?.queue !== undefined ? lab.queue : queueState({ viewer, online, queued: queued.length, sent });
  const look = service.mode === 'roaming' ? 'roaming' : service.mode === 'group_session' ? 'group' : 'one';
  const readyMoved = (told: number) =>
    setTallies((all) => {
      const t = all[service.coverageId];
      return t ? { ...all, [service.coverageId]: { ...t, ordered: Math.max(0, t.ordered - told), ready: t.ready + told } } : all;
    });
  /** A shot closed (Done · Next group · Finish): the count follows; an empty one gives its number back. */
  const shotClosed = (outcome: 'done' | 'cancelled' | 'none_open') =>
    setTallies((all) => {
      const t = all[service.coverageId];
      if (!t) return all;
      if (outcome === 'cancelled') {
        return { ...all, [service.coverageId]: { ...t, open: null, sessions: Math.max(0, t.sessions - 1), lastNumber: t.open ? t.open.number - 1 : t.lastNumber } };
      }
      return { ...all, [service.coverageId]: { ...t, open: null } };
    });
  // 📷 Roaming's Finish: close the last shot, then the camera goes. If it did not get through, the shot is still open and
  // the page behind shows it with its own Done — never a shot quietly left behind.
  const [finishing, setFinishing] = useState(false);
  const [shotWorking, setShotWorking] = useState(false);
  const finishRoaming = async () => {
    if (!tally?.open) return;
    setFinishing(true);
    try {
      const reply = await supplierScan({ op: 'session_done', eventId, coverageId: service.coverageId, prints: null, photos: shots.roll.length });
      if (reply.op !== 'session_done' || !reply.result.ok) {
        if (reply.op === 'session_done' && !reply.result.ok && reply.result.error === SCANS_ARE_FOR) toast.error(SCANS_ARE_FOR);
        else toast.error('The last shot is still open. Close it here.');
        return;
      }
      const r = reply.result;
      shotClosed(r.outcome);
      if (r.outcome === 'done') toast.success(`${scanNumberLabel(r.number)} · ${formatCount(r.guests)} ${r.guests === 1 ? 'guest' : 'guests'}`);
    } catch {
      toast.error('No signal. The last shot is still open. Close it here when the signal is back.');
    } finally {
      setFinishing(false);
    }
  };
  const shot = (shotLook: 'page' | 'group' | 'roaming') =>
    isSessionMode(service.mode) && tally ? (
      <ShotPanel
        key={`${service.coverageId}-${shotLook}`}
        roaming={service.mode === 'roaming'}
        look={shotLook}
        tally={tallyWords(service.mode, tally)}
        eventId={eventId}
        coverageId={service.coverageId}
        open={tally.open}
        checking={busy || finishing || shots.making}
        onWorking={setShotWorking}
        photos={shots.ready ? shots : null}
        shoot={shots.ready && shotLook === 'roaming' && !shots.cable.connected ? <RoamingShoot shots={shots} videoRef={videoRef} open={tally.open} /> : null}
        onOpened={(number, guests) =>
          setTallies((all) => {
            const t = all[service.coverageId];
            return t ? { ...all, [service.coverageId]: { ...t, open: { number, guests }, sessions: t.open ? t.sessions : t.sessions + 1, lastNumber: Math.max(t.lastNumber, number) } } : all;
          })
        }
        onClosed={(outcome) => {
          setAnswer(null);
          shotClosed(outcome);
        }}
      />
    ) : null;

  // 📸 What takes the scan window's place: the booth's pose or print, or the photoman's picture once somebody is scanned.
  const shotStage =
    !shots.ready || !tally?.open
      ? null
      : look === 'group' && shots.stage !== 'scan'
        ? {
            view: shots.stage === 'pose' ? <PoseStage shots={shots} videoRef={videoRef} /> : <ProofStage shots={shots} />,
            covers: shots.stage === 'review',
            pill:
              shots.stage === 'pose' ? (
                <>
                  <b>{scanNumberLabel(tally.open.number)}</b> · {formatCount(tally.open.guests)} {tally.open.guests === 1 ? 'guest' : 'guests'}
                </>
              ) : undefined,
            onBack: shots.back,
          }
        : look === 'roaming' && tally.open.guests > 0
          ? { view: shots.cable.connected ? <PluggedShot shots={shots} /> : null }
          : null;

  return (
    <section className="space-y-4 py-2" data-supplier-scanner={service.coverageId} aria-label={`Scan · ${service.label}`}>
      {services.length > 1 ? (
        <PickMenu label="Which service you are scanning for" value={String(service.coverageId)} options={options} onPick={pick} dataAttr="data-supplier-scan-service" />
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-base font-semibold text-ink">
          {service.label} <span className="font-normal text-[color:var(--m-slate-2)]">· {scanModeLabel(service.mode)}</span>
        </p>
        <Explain title="Scanner" label="About the scanner">
          <ScannerAboutWords />
        </Explain>
      </div>

      {/* 📶 THE QUEUE LINE and 🔎 NEEDS A LOOK — on the page while the camera is down; in the camera they are the row
          above Done and the top of Your numbers. */}
      {camOpen ? null : (
        <>
          <QueueLine state={queue} />
          <NeedsALook notes={notes} onOk={(id) => void dismissNote(id)} />
        </>
      )}

      {/* The closed page: the last number and the count (prototype frame B). */}
      <div className="flex items-end justify-between gap-3" data-supplier-scan-tally="">
        <p>
          <span className="block font-pahina text-4xl font-light tabular-nums text-ink">
            {tally ? (tally.lastNumber > 0 ? scanNumberLabel(tally.lastNumber) : '—') : '—'}
          </span>
          <span className="block text-sm text-[color:var(--m-slate-2)]">{tally ? (tally.lastNumber > 0 ? 'last' : 'no scans yet') : 'couldn’t load'}</span>
        </p>
        <p className="text-right text-sm font-medium text-ink">
          {tally ? tallyWords(service.mode, tally) : 'Count couldn’t load'}
        </p>
      </div>
      {tally ? null : (
        <div role="alert" className="flex flex-wrap items-center gap-2" data-supplier-scan-count-failed="page">
          <p className="min-w-0 flex-1 text-sm text-warn-700">{isSessionMode(service.mode) ? TALLY_UNREAD_SESSION : TALLY_UNREAD_ONE}</p>
          <ActionButton tone="neutral" icon={RotateCw} label="Try again" disabled={countRetrying} onClick={retryCount} data-supplier-scan-count-retry="" />
        </div>
      )}

      {/* The ONE result line (frame C′) — a tag read on the page answers here; in the camera the chip says it. */}
      {camOpen ? null : (
        <div aria-live="polite" className="min-h-14" data-supplier-scan-answer={answer?.outcome ?? ''}>
          {busy ? (
            // The house shimmer in the result line's own shape — never a spinner.
            <div className="py-1" aria-busy="true">
              <span className="sr-only">Checking…</span>
              <Sk className="block h-5 w-48 rounded-md" />
              <Sk className="mt-1.5 block h-4 w-32 rounded-md" />
            </div>
          ) : words ? (
            <p className="py-1">
              <span
                className={`block text-lg font-semibold ${
                  words.tone === 'ok' ? 'text-success-700' : words.tone === 'warn' ? 'text-warn-700' : 'text-ink'
                }`}
              >
                {words.title}
              </span>
              {words.line ? <span className="block text-sm text-[color:var(--m-slate-2)]">{words.line}</span> : null}
            </p>
          ) : null}
        </div>
      )}

      {!camOpen && camError ? (
        <p role="alert" className="text-sm text-warn-700">
          {camError}
        </p>
      ) : null}
      {!camOpen && nfc.failure ? (
        <p role="alert" className="text-sm text-warn-700">
          {nfcReadFailureCopy(nfc.failure)}
        </p>
      ) : null}

      {/* 📸 GROUP SESSION — New shot · scan everyone in it · prints –/+ · Done (frames C · C′). In the camera it is the
          7 Dec station (Group session) or camera (Roaming). */}
      {camOpen ? null : shot('page')}

      <div className="flex flex-wrap gap-2" data-supplier-scan-actions="">
        <ActionButton
          tone="brand"
          main
          icon={Camera}
          label="Start scanning"
          data-testid="supplier-scan-start"
          onClick={() => {
            setAnswer(null);
            choice.begin();
            setCamOpen(true);
            void start();
          }}
        />
        <ActionButton
          tone="neutral"
          icon={Search}
          label="Find by name"
          data-supplier-scan-find=""
          onClick={() => {
            setAnswer(null);
            setFindOpen(true);
          }}
        />
        {place === 'reads' ? (
          nfc.listening ? (
            <ActionButton tone="neutral" icon={Nfc} label="Stop tags" onClick={nfc.stop} />
          ) : (
            <ActionButton
              tone="neutral"
              icon={Nfc}
              label="Read a tag"
              onClick={() => {
                setAnswer(null);
                void nfc.start();
              }}
            />
          )
        ) : null}
      </div>

      {/* "Your numbers" — tap one to open it; an ordered number offers Ready (frames D · F). */}
      <YourNumbers key={service.coverageId} eventId={eventId} coverageId={service.coverageId} numbers={numbers} onReady={readyMoved} />

      {/* QR vs NFC, said by the screen itself — only what works on THIS phone, the device table behind the ⓘ. */}
      {camOpen ? null : (
        <div className="flex items-start gap-2" data-supplier-scan-nfc-line={place}>
          <ScanLine aria-hidden className="mt-0.5 h-4 w-4 flex-none text-terracotta" strokeWidth={1.8} />
          <p className="min-w-0 flex-1 text-sm leading-snug text-[color:var(--m-slate-2)]">{nfcLine(place)}</p>
          <Explain title="QR and NFC" label="About QR and NFC">
            {NFC_DEVICE_TABLE}
          </Explain>
        </div>
      )}

      {/* 🔎 FIND BY NAME — the house sheet over the page; a pick claims through `send`, exactly as a scan. */}
      <FindByName
        open={findOpen}
        onClose={() => setFindOpen(false)}
        eventId={eventId}
        coverageId={service.coverageId}
        service={service.label}
        onPick={pickFound}
      />

      {/* 📷 THE CAMERA, FULL SCREEN — over the page until Done or Back. */}
      {camOpen ? (
        <SupplierScanCamera
          look={look}
          label={service.label}
          mode={service.mode}
          services={services}
          coverageId={service.coverageId}
          onPick={pick}
          videoRef={videoRef}
          cameraError={camError}
          onRetry={() => void start()}
          words={busy ? null : words}
          checking={busy}
          tally={tally ? tallyWords(service.mode, tally) : null}
          onCountRetry={retryCount}
          countRetrying={countRetrying}
          place={place}
          listening={nfc.listening}
          onTag={() => {
            if (nfc.listening) {
              nfc.stop();
              return;
            }
            setAnswer(null);
            void nfc.start();
          }}
          nfcFailure={nfc.failure ? nfcReadFailureCopy(nfc.failure) : null}
          queue={<QueueLine state={queue} cam />}
          notes={notes}
          onNoteOk={(id) => void dismissNote(id)}
          numbers={() => <NumbersList key={service.coverageId} eventId={eventId} coverageId={service.coverageId} numbers={numbers} onReady={readyMoved} />}
          session={look === 'one' || (look === 'group' && shots.ready && shots.stage === 'pose') ? null : shot(look)}
          stage={shotStage}
          videoFilter={shots.ready ? liveViewFilter(shots.style) : undefined}
          cameraPick={<CameraPick choice={cameras} />}
          strip={
            <>
              <CameraGone choice={cameras} />
              <CableStrip shots={shots} />
            </>
          }
          aboutMore={
            <>
              <IphoneAsCamera choice={cameras} />
              <CableAbout shots={shots} />
            </>
          }
          onFinish={finishRoaming}
          finishWaits={busy || finishing || shotWorking || shots.making}
          onDone={done}
        />
      ) : null}
    </section>
  );
}
