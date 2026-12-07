'use client';

/**
 * 🎟 THE SUPPLIER CLAIM SCANNER — the Event Hub's Scanner view, for a service whose scanner is ON (approved prototype
 * `prototypes/supplier_scan_2026-10-03_fable.html`, frames B · C · C′; DECISION_LOG 2026-09-25 / 2026-10-03 /
 * 2026-10-29). Closed: the service, its mode, the last number and the count, and Start scanning. Open: the camera,
 * the mode in the chip, NFC listening where this phone can, and ONE result line per scan:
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
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, CameraOff, CircleCheck, CircleDot, Nfc, ScanLine } from 'lucide-react';
import { formatCount } from '@/lib/format-number';
import type { QueuedSupplierScan, SupplierScanNote } from '@/lib/offline/supplier-scan-queue';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { Explain } from '@/app/_components/explain';
import { ActionButton } from '@/components/action-button';
import { useLiveQrScan } from '@/lib/use-live-qr-scan';
import { useNfcTagReader } from '@/app/_components/use-nfc-tag-reader';
import { guestTokenFromTag, nfcReadFailureCopy } from '@/lib/nfc-tag';
import { parseGuestQrPayload } from '@/lib/checkin';
import { deviceOs } from '@/lib/apple-device';
import {
  NFC_DEVICE_TABLE,
  nfcLine,
  nfcPlace,
  scanAnswerWords,
  scanModeLabel,
  scanNumberLabel,
  tallyWords,
  isSessionMode,
  type ScanAnswer,
  type ScanNumberRow,
} from '@/lib/supplier-scan';
import { ShotPanel } from './shot-panel';
import { YourNumbers } from './your-numbers';
import type { EventScanService, ScanTally } from '@/lib/supplier-scan.server';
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
}: {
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
  const [answer, setAnswer] = useState<ScanAnswer | null>(initialAnswer);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // 📶 The offline queue: this account's scans still waiting on this phone, what came back when they were sent, and
  // whether the last pass got through.
  const [queued, setQueued] = useState<QueuedSupplierScan[]>([]);
  const [notes, setNotes] = useState<SupplierScanNote[]>([]);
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
    async (token: string, via: 'qr' | 'nfc') => {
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
    async (raw: string, via: 'qr' | 'nfc') => {
      if (busyRef.current) return;
      const token = parseGuestQrPayload(raw);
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
        const a: ScanAnswer = reply.op === 'claim' ? reply.result : { outcome: 'refused', message: 'Something stopped the scan. Try again.' };
        setAnswer(a.outcome === 'already' || a.outcome === 'added' ? { ...a, mode: service.mode } : a);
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

  const { scanning, cameraError, videoRef, start, stop } = useLiveQrScan((raw) => send(raw, 'qr'), { repeatAfterMs: 2500 });

  const nfc = useNfcTagReader((urls) => {
    const hit = guestTokenFromTag(urls, parseGuestQrPayload);
    if (hit.token) void send(hit.token, 'nfc');
    else setAnswer({ outcome: 'unreadable' });
  });
  const [isIos, setIsIos] = useState(false);
  useEffect(() => {
    setIsIos(['iphone', 'ipad'].includes(deviceOs(navigator.userAgent, navigator.maxTouchPoints)));
  }, []);
  const place = nfcPlace({ nfcSupported: nfc.supported, isIos });

  // Switching service closes the camera and the reader — the next scan must count for the service on screen.
  const pick = (k: string) => {
    const id = Number(k);
    if (id === service.coverageId) return;
    stop();
    nfc.stop();
    setAnswer(null);
    setCoverageId(id);
  };

  const words = answer ? scanAnswerWords(answer) : null;
  const options = useMemo(() => services.map((s) => ({ key: String(s.coverageId), label: s.label })), [services]);
  const done = () => {
    stop();
    nfc.stop();
  };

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
          Each guest you scan gets the next number — the same number shows on the guests’ page. In Once, a guest is
          counted one time; a second scan says “Already claimed”. In Ordered → Received, the first scan orders, Ready
          on the number tells the guest it is waiting, and the second scan hands it over. In Unlimited, every scan
          counts with a new number. In Group session, tap New shot, scan everyone in the photo — they share one
          number — then Done with the prints; Ready tells each of them, and each pickup scan counts “3 of 5 claimed”.
          Roaming is the same with no station: New shot, scan the guests in frame, then take the photo.
          You see the number and the guest’s first name. The mode is set once per service, under Shop › Services.
        </Explain>
      </div>

      {/* 📶 THE QUEUE LINE — the Check-in desk's words: "● No signal · N scans saved on this phone" → "✓ Back online ·
          N sent". Shown only when there is something to say. */}
      {viewer && !online ? (
        <p role="status" data-supplier-scan-queue="offline" className="flex items-center gap-1.5 text-[13.5px] font-semibold text-warn-800">
          <CircleDot aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />
          No signal · {queued.length === 0 ? 'scans will be saved on this phone' : `${formatCount(queued.length)} scan${queued.length === 1 ? '' : 's'} saved on this phone`}
        </p>
      ) : viewer && queued.length > 0 ? (
        <p role="status" data-supplier-scan-queue="waiting" className="flex items-center gap-1.5 text-[13.5px] font-semibold text-warn-800">
          <CircleDot aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />
          {formatCount(queued.length)} scan{queued.length === 1 ? '' : 's'} saved on this phone · sending when Setnayan answers
        </p>
      ) : sent !== null ? (
        <p role="status" data-supplier-scan-queue="sent" className="flex items-center gap-1.5 text-[13.5px] font-semibold text-success-700">
          <CircleCheck aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />
          Back online · {formatCount(sent)} sent
        </p>
      ) : null}

      {/* 🔎 NEEDS A LOOK — what came back when the saved scans were sent: a guest already claimed (by another phone, or
          before the signal went), not a guest of this event, or refused by the live check. Never dropped silently. */}
      {notes.length > 0 ? (
        <section aria-label="Needs a look" data-supplier-scan-notes="" className="space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink/70">Needs a look</h3>
          <ul className="divide-y divide-ink/10">
            {notes.map((n) => (
              <li key={n.itemId} className="flex items-start gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{n.service}</span>
                  <span className="block text-xs text-ink/70">{n.detail}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void dismissNote(n.itemId)}
                  className="min-h-11 shrink-0 rounded-lg border border-ink/15 px-3 text-sm font-medium text-ink/75"
                >
                  OK
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* The closed page: the last number and the count (prototype frame B). */}
      {!scanning ? (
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
      ) : null}

      {scanning ? (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video ref={videoRef} playsInline muted className="aspect-[3/4] w-full object-cover" />
          <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3">
            <span className="rounded-full bg-black/55 px-3 py-1 text-xs text-white">
              {service.label} · {scanModeLabel(service.mode)}
            </span>
            {nfc.listening ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
                <Nfc aria-hidden className="h-3.5 w-3.5" strokeWidth={2} /> NFC on
              </span>
            ) : null}
          </div>
          {tally ? (
            <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-right text-sm text-white">
              {tallyWords(service.mode, tally)}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* The ONE result line (frame C′). */}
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

      {cameraError ? (
        <p role="alert" className="text-sm text-warn-700">
          {cameraError}
        </p>
      ) : null}
      {nfc.failure ? (
        <p role="alert" className="text-sm text-warn-700">
          {nfcReadFailureCopy(nfc.failure)}
        </p>
      ) : null}

      {/* 📸 GROUP SESSION — New shot · scan everyone in it · prints –/+ · Done (frames C · C′). */}
      {isSessionMode(service.mode) && tally ? (
        <ShotPanel
          roaming={service.mode === 'roaming'}
          eventId={eventId}
          coverageId={service.coverageId}
          open={tally.open}
          onOpened={(number, guests) =>
            setTallies((all) => {
              const t = all[service.coverageId];
              return t ? { ...all, [service.coverageId]: { ...t, open: { number, guests }, sessions: t.open ? t.sessions : t.sessions + 1, lastNumber: Math.max(t.lastNumber, number) } } : all;
            })
          }
          onClosed={(outcome) => {
            setAnswer(null);
            setTallies((all) => {
              const t = all[service.coverageId];
              if (!t) return all;
              if (outcome === 'cancelled') {
                return { ...all, [service.coverageId]: { ...t, open: null, sessions: Math.max(0, t.sessions - 1), lastNumber: t.open ? t.open.number - 1 : t.lastNumber } };
              }
              return { ...all, [service.coverageId]: { ...t, open: null } };
            });
          }}
        />
      ) : null}

      <div className="flex flex-wrap gap-2" data-supplier-scan-actions="">
        {scanning ? (
          <ActionButton tone="neutral" icon={CameraOff} label="Done" onClick={done} />
        ) : (
          <ActionButton
            tone="brand"
            main
            icon={Camera}
            label="Start scanning"
            data-testid="supplier-scan-start"
            onClick={() => {
              setAnswer(null);
              void start();
            }}
          />
        )}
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
      <YourNumbers
        key={service.coverageId}
        labRows={labNumbers}
        eventId={eventId}
        coverageId={service.coverageId}
        onReady={(told) =>
          setTallies((all) => {
            const t = all[service.coverageId];
            return t ? { ...all, [service.coverageId]: { ...t, ordered: Math.max(0, t.ordered - told), ready: t.ready + told } } : all;
          })
        }
      />

      {/* QR vs NFC, said by the screen itself — only what works on THIS phone, the device table behind the ⓘ. */}
      <div className="flex items-start gap-2" data-supplier-scan-nfc-line={place}>
        <ScanLine aria-hidden className="mt-0.5 h-4 w-4 flex-none text-terracotta" strokeWidth={1.8} />
        <p className="min-w-0 flex-1 text-sm leading-snug text-[color:var(--m-slate-2)]">{nfcLine(place)}</p>
        <Explain title="QR and NFC" label="About QR and NFC">
          {NFC_DEVICE_TABLE}
        </Explain>
      </div>
    </section>
  );
}
