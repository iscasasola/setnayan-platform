'use client';

import { manilaTime } from '@/lib/manila-clock';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CameraOff, Check, Gift, Search, Undo2 } from 'lucide-react';
import { arrivalsAmongComing, parseGuestQrPayload, guestInitials } from '@/lib/checkin';
import { markSouvenirReceived, undoSouvenirReceived } from '../actions';
import { formatCount } from '@/lib/format-number';
import { PartControls, useClosedReason } from '../../../_components/closed-controls';
import { ActionButton } from '@/components/action-button';
import { useCameraThatComesBack } from '@/lib/use-camera-that-comes-back';

// Souvenir-table desk (owner 2026-06-28). Same scan-or-search → confirm flow as
// the check-in desk, pointed at guest_souvenir_claims: staff scan a guest's
// personal QR (or search by name) at the giveaway table to confirm they got
// their souvenir. Optimistic client state; the server actions are the source of
// truth. The scanner mirrors the check-in desk's jsQR loop intentionally —
// kept self-contained so the two stations stay independent.

export type DeskGuest = {
  guestId: string;
  name: string;
  /** Their reply — the progress counts souvenirs given among the guests coming (`arrivalsAmongComing`). */
  rsvpStatus: 'pending' | 'attending' | 'declined' | 'maybe';
  photoUrl: string | null;
  /** Who they bring, by name — every named seat (`companionNames`); `[]` when none is named. */
  plusOneNames: readonly string[];
  /** Their own code, for matching a scan — null for somebody who may look but not work this desk. */
  qrToken: string | null;
  tableLabel: string | null;
};

export type DeskClaim = { guestId: string; claimedAt: string };

function timeLabel(iso: string): string {
  return manilaTime(iso);
}

/** A press that got no answer. This desk keeps nothing on the phone, so it says so. */
/** Taken away this long and shown again is a new scan. Until then the same code changes nothing, so what a press said stays. */
const CODE_LEFT_VIEW_MS = 1500;
const NOT_REACHED = 'No signal: that wasn’t saved. Try again when you’re back online.';

export function SouvenirDesk({
  eventId,
  mayScan,
  guests,
  initialClaims,
  expected,
}: {
  eventId: string;
  /** The guests' codes are here to match a scan against. False: this person may only look, or the codes were not read. */
  mayScan: boolean;
  guests: DeskGuest[];
  initialClaims: DeskClaim[];
  /** Guests expected at the door (attending), from `headcountForBasis(computeGuestStats(…), 'attending')`. */
  expected: number;
}) {
  const [claims, setClaims] = useState<Map<string, string>>(
    () => new Map(initialClaims.map((c) => [c.guestId, c.claimedAt])),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const closedWhy = useClosedReason('guest_list');
  const [notice, setNotice] = useState<string | null>(null);

  // ---- scanner ------------------------------------------------------------
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const jsqrRef = useRef<typeof import('jsqr').default | null>(null);
  const rafRef = useRef<number>(0);
  const lastDecodeRef = useRef(0);
  const lastHitRef = useRef<string | null>(null);
  const lastSeenRef = useRef(0);

  const guestByToken = useMemo(() => {
    const m = new Map<string, DeskGuest>();
    for (const g of guests) if (g.qrToken) m.set(g.qrToken, g);
    return m;
  }, [guests]);
  const guestById = useMemo(() => {
    const m = new Map<string, DeskGuest>();
    for (const g of guests) m.set(g.guestId, g);
    return m;
  }, [guests]);

  const stopScanner = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  const onToken = useCallback(
    (token: string) => {
      const guest = guestByToken.get(token);
      if (!guest) {
        setNotice('That QR isn’t a guest on this event’s list.');
        return;
      }
      if (lastHitRef.current === guest.guestId) return;
      lastHitRef.current = guest.guestId;
      if (typeof navigator !== 'undefined') navigator.vibrate?.(80);
      setNotice(null);
      setQuery('');
      setSelectedId(guest.guestId);
    },
    [guestByToken],
  );

  const startScanner = useCallback(async () => {
    setCameraError(null);
    setNotice(null);
    try {
      const [{ default: jsQR }, stream] = await Promise.all([
        import('jsqr'),
        navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 } },
          audio: false,
        }),
      ]);
      jsqrRef.current = jsQR;
      streamRef.current = stream;
      setScanning(true);
    } catch {
      stopScanner();
      setCameraError('Camera unavailable — check permissions, or search by name below.');
    }
  }, [stopScanner]);

  // THE CAMERA COMES BACK (Duo + iPad audit 2026-10-19, W4): when iOS, a Duo
  // or a dead track takes the scanner's camera, reopen it through the same
  // start path (same rear camera) instead of leaving a frozen viewfinder.
  useCameraThatComesBack({
    streamRef,
    live: scanning,
    restart: () => {
      stopScanner();
      void startScanner();
    },
  });

  useEffect(() => {
    if (!scanning) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    const jsQR = jsqrRef.current;
    if (!video || !stream || !jsQR) return;

    let active = true;
    video.srcObject = stream;
    void video.play().catch(() => {});

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = (now: number) => {
      if (!active || !streamRef.current) return;
      if (now - lastDecodeRef.current > 200 && ctx && video.readyState >= 2) {
        lastDecodeRef.current = now;
        const scale = Math.min(1, 640 / (video.videoWidth || 640));
        canvas.width = Math.round((video.videoWidth || 640) * scale);
        canvas.height = Math.round((video.videoHeight || 480) * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height, {
          inversionAttempts: 'dontInvert',
        });
        if (code?.data) {
          lastSeenRef.current = now;
          const token = parseGuestQrPayload(code.data);
          if (token) onToken(token);
          else setNotice('That QR isn’t a Setnayan guest code.');
        } else if (now - lastSeenRef.current > CODE_LEFT_VIEW_MS) {
          lastHitRef.current = null;
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      active = false;
      cancelAnimationFrame(rafRef.current);
    };
  }, [scanning, onToken]);

  useEffect(() => stopScanner, [stopScanner]);

  // ---- search ------------------------------------------------------------
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return guests
      .filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.plusOneNames.some((n) => n.toLowerCase().includes(q)),
      )
      .slice(0, 12);
  }, [guests, query]);

  // ---- actions -----------------------------------------------------------
  const doMark = useCallback(
    async (guestId: string, method: 'qr_scan' | 'manual_search') => {
      setBusy(true);
      setNotice(null);
      try {
        const result = await markSouvenirReceived(eventId, guestId, method);
        if (result.ok) {
          setClaims((prev) => new Map(prev).set(guestId, result.claimedAt));
        } else {
          setNotice(result.error);
        }
      } catch {
        setNotice(NOT_REACHED);
      } finally {
        setBusy(false);
      }
    },
    [eventId],
  );

  const doUndo = useCallback(
    async (guestId: string) => {
      setBusy(true);
      setNotice(null);
      try {
        const result = await undoSouvenirReceived(eventId, guestId);
        if (result.ok) {
          setClaims((prev) => {
            const next = new Map(prev);
            next.delete(guestId);
            return next;
          });
          setSelectedId(null);
        } else {
          setNotice(result.error);
        }
      } catch {
        setNotice(NOT_REACHED);
      } finally {
        setBusy(false);
      }
    },
    [eventId],
  );

  // A2-E1: the expected-at-the-door count from the page's one headcount reader, never every row on the list.
  const total = expected;
  // 🚪 W1 (9 Dec 2026): and the given count is AMONG those same guests — a souvenir handed to anyone else is said apart,
  // so the two numbers always describe one group (`lib/checkin.ts` `arrivalsAmongComing`).
  const given = useMemo(() => arrivalsAmongComing(guests, claims.keys(), total), [guests, claims, total]);
  const selected = selectedId ? guestById.get(selectedId) ?? null : null;
  const selectedClaimedAt = selectedId ? claims.get(selectedId) ?? null : null;

  return (
    <div className="space-y-5">
      {/* Progress */}
      <div className="flex items-center justify-between rounded-2xl bg-[var(--m-paper-2)] px-4 py-3">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-ink">
          <Gift aria-hidden className="h-4 w-4 text-terracotta" strokeWidth={1.75} />
          Souvenirs given
        </p>
        <p className="text-sm tabular-nums text-ink/70">
          <span className="text-xl font-bold text-ink">{formatCount(given.arrived)}</span> <span className="text-ink/70">/ {formatCount(given.expected)}</span>
          {given.apart > 0 ? (
            <span className="block text-xs text-ink/70" data-souvenir-apart="">
              +{formatCount(given.apart)} to guests not on the list as coming
            </span>
          ) : null}
        </p>
      </div>

      {/* Scanner */}
      <section aria-label="QR scanner" className="overflow-hidden rounded-2xl">
        {closedWhy || !mayScan ? (
          <p role="status" data-desk-looks-only className="py-2 text-sm text-ink/70">
            {closedWhy ?? 'Scanning isn’t ready just now. Find the guest by name, or reload.'}
          </p>
        ) : scanning ? (
          <div className="relative bg-ink">
            <video
              ref={videoRef}
              playsInline
              muted
              className="mx-auto block max-h-[46vh] w-full object-cover"
            />
            <button
              type="button"
              onClick={stopScanner}
              className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-cream/95 px-4 py-2 text-sm font-medium text-ink shadow-lg"
            >
              <CameraOff className="h-4 w-4" strokeWidth={1.75} /> Stop scanning
            </button>
          </div>
        ) : (
          <ActionButton tone="brand" main icon={Camera} label="Scan a guest QR" onClick={startScanner} className="w-full" />
        )}
        {cameraError ? (
          <p className="py-2 text-sm text-warn-800">{cameraError}</p>
        ) : null}
      </section>

      {/* Search */}
      <div>
        <label className="relative block">
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/70"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedId(null);
            }}
            placeholder="…or find a guest by name"
            className="min-h-12 w-full rounded-xl border border-ink/15 bg-cream py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-ink/50 focus:border-terracotta focus:outline-none"
          />
        </label>
        {matches.length > 0 ? (
          <ul className="mt-2 divide-y divide-ink/10">
            {matches.map((g) => (
              <li key={g.guestId}>
                <button
                  type="button"
                  onClick={() => setSelectedId(g.guestId)}
                  className="flex min-h-14 w-full items-center justify-between gap-2 px-1 py-2 text-left text-sm hover:bg-ink/[0.03]"
                >
                  <span className="truncate text-ink">{g.name}</span>
                  {claims.has(g.guestId) ? (
                    <span className="inline-flex items-center gap-1 text-xs text-success-700">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> Given
                    </span>
                  ) : g.tableLabel ? (
                    <span className="shrink-0 text-xs text-ink/70">{g.tableLabel}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {notice ? (
        <p role="status" className="border-l-2 border-warn-600 py-1 pl-3 text-sm text-warn-900">
          {notice}
        </p>
      ) : null}

      {/* Selected guest action card */}
      {selected ? (
        <div className="border-l-2 border-terracotta py-1 pl-4">
          <div className="flex items-center gap-3">
            {selected.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selected.photoUrl}
                alt=""
                width={48}
                height={48}
                className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-ink/10"
              />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-mulberry/10 text-sm font-semibold text-mulberry">
                {guestInitials(selected.name)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-ink">{selected.name}</p>
              {selected.tableLabel ? (
                <p className="text-xs text-ink/70">{selected.tableLabel}</p>
              ) : null}
            </div>
          </div>

          <PartControls area="guest_list" className="mt-4">
            {selectedClaimedAt ? (
              <div className="flex flex-wrap items-center gap-3">
                <p className="inline-flex items-center gap-1.5 text-sm text-success-700">
                  <Check className="h-4 w-4" strokeWidth={2.5} />
                  Souvenir given{selectedClaimedAt ? ` · ${timeLabel(selectedClaimedAt)}` : ''}
                </p>
                <ActionButton tone="neutral" icon={Undo2} label="Undo" disabled={busy} onClick={() => doUndo(selected.guestId)} />
              </div>
            ) : (
              <ActionButton
                tone="brand"
                main
                icon={Gift}
                label="Confirm souvenir given"
                disabled={busy}
                onClick={() => doMark(selected.guestId, scanning ? 'qr_scan' : 'manual_search')}
                className="w-full"
              />
            )}
          </PartControls>
        </div>
      ) : null}
    </div>
  );
}
