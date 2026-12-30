'use client';

/**
 * 📷 THE SUPPLIER'S SCANNER, IN THE CAMERA'S LOOK — the claim scanner's open state, full screen (owner 7 Dec 2026: "you
 * have our camera page. we want the scanner to perform and show its controls and make it similar to the camera page";
 * drawing `supplier_scan_camera_2026-12-07_fable.html`, approved 8 Dec "Approve, no extras", specs DECISION_LOG 622e1aae).
 *
 * Presentation only. Every scan, count, queue and read stays in `supplier-scanner.tsx`, which mounts this while the
 * camera is up; Done (or the phone's Back) closes it and the page behind is as it was. It wears the Papic camera's own
 * pieces (`papic-challenges.css`, `.pc-*`, the scan window from `tag-scanner-overlay.tsx`), never a second set:
 *
 *   top      (nothing · ✕ Group session · Finish Roaming) · the service pill — the shipped service list as a sheet · ⓘ
 *   picture  the live video, the dimmed window with its sweeping line, the chip that drops in, the caption's line under
 *            the window, the count bottom right, "NFC on" bottom left
 *   rows     the queue line · Your numbers (a sheet, Needs a look on top) · the round Done · Read a tag · the NFC line
 *
 * Group session keeps its 7 Dec station (the shot under the picture, Done at the thumb); Roaming its 7 Dec camera (the
 * number and the one button over the picture, a quiet Finish). No typed code and no buzz: "no extras".
 *
 * 🔁 THE COUNT COULD NOT BE READ (review of PR #8869): said, with Try again — never an empty camera. One guest: in the
 * row above Done (scans still go through). Group session · Roaming: where New shot would be, saying why it is not there.
 * 🔒 the-scanner-is-the-camera.test.ts
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AlertTriangle, Camera, CameraOff, Check, ChevronDown, Info, ListOrdered, Nfc, RotateCw, ScanLine, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { CameraPageLock } from '@/app/papic/_components/camera-page-lock';
import { ScanWindow } from '@/app/papic/guest/_components/tag-scanner-overlay';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { PickSheetContext } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-place';
import { RiseScreen, useRiseClose } from '@/app/_components/rise/rise-screen';
import { createLoadGate, type LoadGate } from '@/lib/load-rules';
import { formatCount } from '@/lib/format-number';
import { NFC_DEVICE_TABLE, nfcLine, scanModeLabel, type NfcPlace, type ScanMode, type ScanWords } from '@/lib/supplier-scan';
import type { SupplierScanNote } from '@/lib/offline/supplier-scan-queue';
import { NeedsALook, ScannerAboutWords } from './scan-lines';
import { ScanSheet, serviceSheet } from './scan-sheet';

/** The caption under the window when there is nothing else to say (one of the drawing's two new lines). */
export const SCAN_CAPTION = 'Point at the QR on a guest’s invitation or pass';

/** The count could not be read — the words, on the page and in the camera (one guest · a shot). */
export const TALLY_UNREAD_ONE = 'The count couldn’t load. Scans still go through.';
export const TALLY_UNREAD_SESSION = 'The count couldn’t load, so New shot can’t start yet.';

export type CameraLook = 'one' | 'group' | 'roaming';

type CameraProps = Parameters<typeof CameraStage>[0];

/**
 * 🪟 The camera floats as the ONE full screen (`RiseScreen`, its head-less `bare` form: the camera draws its own top),
 * never a pop-up of its own (`lint:one-pop-up`). The screen brings what the camera used to wire by hand — the pop layer,
 * the bars away, the house modal contract (focus in, Tab kept, Escape), the phone's Back — and Done, ✕ and Finish step out
 * through it (`useRiseClose`), then `onDone`.
 */
export function SupplierScanCamera(props: CameraProps) {
  return (
    <RiseScreen bare={`Scanner · ${props.label}`} kind="zoom" data="supplier-scan" onClose={props.onDone}>
      <CameraStage {...props} />
    </RiseScreen>
  );
}

function CameraStage({
  look,
  label,
  mode,
  services,
  coverageId,
  onPick,
  videoRef,
  cameraError,
  onRetry,
  words,
  checking,
  tally,
  onCountRetry,
  countRetrying,
  place,
  listening,
  onTag,
  nfcFailure,
  queue,
  notes,
  onNoteOk,
  numbers,
  session,
  onFinish,
  finishWaits = false,
  stage: shotStage = null,
  videoFilter,
  cameraPick,
  strip = null,
  aboutMore = null,
  onDone,
}: {
  look: CameraLook;
  label: string;
  mode: ScanMode;
  services: { coverageId: number; label: string }[];
  coverageId: number;
  onPick: (key: string) => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** The shipped `NO_CAMERA_ACCESS` line, or null. */
  cameraError: string | null;
  /** Try again — the camera's own `start`. */
  onRetry: () => void;
  /** The last answer (`scanAnswerWords`), shown until the next scan or Done. */
  words: ScanWords | null;
  /** A scan is with Setnayan. */
  checking: boolean;
  /** The count (`tallyWords`), or null when it could not be read — then said, with Try again. */
  tally: string | null;
  /** Try again for the count — the page's own read once more. */
  onCountRetry: () => void;
  /** That read is on its way (Try again waits for it). */
  countRetrying: boolean;
  place: NfcPlace;
  listening: boolean;
  onTag: () => void;
  /** The tag reader's failure line (`nfcReadFailureCopy`), or null. */
  nfcFailure: string | null;
  /** The queue line (`QueueLine cam`), or null when there is nothing to say. */
  queue: ReactNode;
  notes: SupplierScanNote[];
  onNoteOk: (itemId: string) => void;
  /** The Your numbers list (`NumbersList`), drawn when its sheet opens. */
  numbers: () => ReactNode;
  /** Group session / Roaming: the shot (`ShotPanel` in its camera look); null when the count could not be read. */
  session: ReactNode;
  /** Roaming's Finish: the last shot closes FIRST, then the camera. Leaving steps the page back, and a step back can
   *  overtake an answer still on its way — the page would show a closed shot as open. Back and Escape only close the
   *  camera — the shot stays open. */
  onFinish?: () => Promise<void>;
  /** A shot is closing or opening, or a scan is on its way: Finish waits for it. */
  finishWaits?: boolean;
  /**
   * 📸 The shot's photos (P2, `shot-stages.tsx`). `view` takes the scan window's place over the live picture; `covers` = it
   * hides the picture (the print). `pill` names the shot instead of the service, and `onBack` is what ✕ does there.
   * Null = the scanner, as it was.
   */
  stage?: { view: ReactNode; covers?: boolean; pill?: ReactNode; onBack?: () => void } | null;
  /** The look, on the live picture. */
  videoFilter?: string;
  /** 📷 A camera on the cable (`CableStrip`), between the top and the picture. */
  strip?: ReactNode;
  /** 📷 Choose camera (`CameraPick`), beside the ⓘ; nothing on a phone or with one camera. */
  cameraPick?: ReactNode;
  /** More for the ⓘ sheet (`CableAbout`). */
  aboutMore?: ReactNode;
  onDone: () => void;
}) {
  const [sheet, setSheet] = useState<'numbers' | 'about' | null>(null);
  // ← Done, ✕, Finish, Escape and the phone's Back all leave through the screen's one close (the reverse, the Back entry);
  // outside a screen (a test's render) Done is the caller's own.
  const close = useRiseClose() ?? onDone;
  const up = useRef(true);
  useEffect(() => {
    up.current = true;
    return () => {
      up.current = false;
    };
  }, []);
  const finish = async () => {
    await onFinish?.();
    // Back may have closed the camera while the shot was closing — never leave twice.
    if (up.current) close();
  };

  // ⏳ Checking: the chip's own shape in grey — only if Setnayan is still answering after 150 ms, and once shown it stays
  // 400 ms, so it never blinks (the one load gate, lib/load-rules.ts).
  const [ghost, setGhost] = useState(checking);
  const gate = useRef<LoadGate | null>(null);
  useEffect(() => {
    gate.current = createLoadGate({ show: () => setGhost(true), hide: () => setGhost(false) });
    return () => gate.current?.cancel();
  }, []);
  useEffect(() => {
    if (checking) gate.current?.start();
    else gate.current?.finish();
  }, [checking]);

  // A good scan pulses the window once; a refused one turns its corners soft warn and nothing moves.
  const seen = useRef<ScanWords | null>(null);
  const pulses = useRef(0);
  if (words && words !== seen.current && words.tone === 'ok') pulses.current += 1;
  seen.current = words;
  const warn = words?.tone === 'warn' && !ghost;

  const chip = ghost ? (
    <p className="pc-sconf" data-ghost="" aria-busy="true" data-supplier-scan-answer="checking">
      <span className="sr-only">Checking…</span>
      <i />
    </p>
  ) : words ? (
    <p role="status" className="pc-sconf" data-tone={words.tone} key={`${pulses.current}-${words.title}`} data-supplier-scan-answer={words.tone}>
      {words.tone === 'ok' ? (
        <Check aria-hidden strokeWidth={3} />
      ) : words.tone === 'warn' ? (
        <AlertTriangle aria-hidden strokeWidth={2} />
      ) : (
        <ScanLine aria-hidden strokeWidth={2} />
      )}
      {/* The ✓ is the chip's icon, so the words drop their own leading "✓ " (the words themselves are unchanged). */}
      <span>{words.title.replace(/^✓\s*/, '')}</span>
    </p>
  ) : null;
  const caption = nfcFailure ?? words?.line ?? (look === 'one' ? SCAN_CAPTION : null);

  // 🔁 No count: one guest says so above Done; Group session and Roaming say it where New shot would be.
  const readFailedNote =
    tally !== null ? null : look === 'one' ? (
      <div role="alert" className="pc-cfail" data-supplier-scan-count-failed="one">
        <p className="pc-qline" data-tone="warn">
          <AlertTriangle aria-hidden strokeWidth={2} />
          {TALLY_UNREAD_ONE}
        </p>
        <button type="button" className="pc-glassbtn" onClick={onCountRetry} disabled={countRetrying} data-supplier-scan-count-retry="">
          <RotateCw aria-hidden strokeWidth={2} />
          Try again
        </button>
      </div>
    ) : (
      <div role="alert" className={look === 'roaming' ? 'pc-over' : 'pc-panel bg-page text-ink'} data-supplier-scan-count-failed={look}>
        <p className={look === 'roaming' ? 'text-sn-md font-medium' : 'pb-3 text-sm text-warn-700'}>{TALLY_UNREAD_SESSION}</p>
        <ActionButton tone="brand" main icon={RotateCw} label="Try again" disabled={countRetrying} onClick={onCountRetry} data-supplier-scan-count-retry="" />
      </div>
    );
  const shotOrWhy = look === 'one' ? null : (session ?? readFailedNote);

  const one = services.length < 2;
  const pillFace = (
    <i>
      <span className="pc-lbl">
        <b>{label}</b> · {scanModeLabel(mode)}
      </span>
      {one ? null : (
        <span className="pc-dd" aria-hidden>
          <ChevronDown strokeWidth={2.4} />
        </span>
      )}
    </i>
  );

  const stage = (
    <section
      className="pc-cam pc-sup relative flex min-h-0 w-full flex-1 flex-col overflow-hidden overscroll-none"
      data-supplier-scan-camera={look}
    >
      <CameraPageLock />
      <header className="pc-hdr pb-1 pl-[max(0.5rem,var(--sn-safe-l))] pr-[max(0.5rem,var(--sn-safe-r))] pt-[max(0.25rem,env(safe-area-inset-top,0px))]" data-camera-top="">
        {look === 'group' ? (
          <button type="button" className="pc-x" aria-label={shotStage?.onBack ? 'Back to the shot' : 'Close the camera'} onClick={shotStage?.onBack ?? close} data-supplier-scan-close="">
            <i>
              <X aria-hidden strokeWidth={2.4} />
            </i>
          </button>
        ) : look === 'roaming' ? (
          <button
            type="button"
            className="pc-tx"
            disabled={finishWaits}
            onClick={() => void finish()}
            data-supplier-scan-close=""
          >
            Finish
          </button>
        ) : (
          <span aria-hidden className="pc-spacer h-11 w-11 flex-none" />
        )}
        <div className="pc-hgroup">
          {shotStage?.pill ? (
            <span className="pc-chal" data-one="" data-shot-pill="">
              <i>
                <span className="pc-lbl">{shotStage.pill}</span>
              </i>
            </span>
          ) : one ? (
            <span className="pc-chal" data-one="" data-supplier-scan-service="">
              {pillFace}
            </span>
          ) : (
            <PickSheetContext.Provider value={serviceSheet}>
              <PickMenu
                label="Which service you are scanning for"
                value={String(coverageId)}
                options={services.map((s) => ({ key: String(s.coverageId), label: s.label }))}
                onPick={onPick}
                dataAttr="data-supplier-scan-service"
                className="pc-chal"
                trigger={pillFace}
              />
            </PickSheetContext.Provider>
          )}
        </div>
        {cameraPick}
        <button type="button" className="pc-x" aria-label="About the scanner" aria-haspopup="dialog" onClick={() => setSheet('about')} data-supplier-scan-about="">
          <i>
            <Info aria-hidden strokeWidth={2} />
          </i>
        </button>
      </header>
      {strip}

      <div className="pc-vf">
        {cameraError ? (
          <>
            {/* No camera: the shipped line, said plainly, with the way forward. Read a tag still works below. */}
            <div className="pc-nocam" data-supplier-scan-nocam="">
              <div>
                <CameraOff aria-hidden strokeWidth={1.75} />
                <p role="alert">{cameraError}</p>
                <button type="button" className="pc-glassbtn" onClick={onRetry} data-supplier-scan-retry="">
                  <Camera aria-hidden strokeWidth={2} />
                  Try again
                </button>
              </div>
            </div>
            {chip}
          </>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className={`absolute inset-0 h-full w-full object-cover ${shotStage?.covers ? 'invisible' : ''}`}
              style={videoFilter ? { filter: videoFilter } : undefined}
            />
            {shotStage ? (
              <>
                {shotStage.view}
                {shotStage.covers ? null : chip}
              </>
            ) : (
              // The whole frame is still read; the window is a guide.
              <ScanWindow pulse={pulses.current} hit={pulses.current > 0} tone={warn ? 'warn' : undefined} data-supplier-scan-window="">
                {chip}
                {caption ? (
                  <p className="pc-scap" role={nfcFailure ? 'alert' : undefined}>
                    {caption}
                  </p>
                ) : null}
                {listening ? (
                  <span className="pc-scnt" data-left="">
                    NFC on
                  </span>
                ) : null}
                {tally && look !== 'roaming' ? (
                  <span className="pc-scnt" data-supplier-scan-count="">
                    {tally}
                  </span>
                ) : null}
              </ScanWindow>
            )}
          </>
        )}
        {look === 'roaming' ? shotOrWhy : null}
      </div>

      {look === 'group' ? (
        shotOrWhy
      ) : look === 'one' ? (
        <div className="pc-low pb-[max(1.75rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))]" data-camera-controls="">
          <div className="pc-qrow">
            {queue}
            {readFailedNote}
          </div>
          <div className="pc-shrow">
            <button
              type="button"
              className="pc-thumb"
              aria-label={notes.length > 0 ? `Your numbers · ${formatCount(notes.length)} need a look` : 'Your numbers'}
              aria-haspopup="dialog"
              onClick={() => setSheet('numbers')}
              data-supplier-scan-numbers=""
            >
              <span className="pc-pic">
                <ListOrdered aria-hidden strokeWidth={2} />
              </span>
              {notes.length > 0 ? <em className="pc-badge">{formatCount(notes.length)}</em> : null}
            </button>
            <button type="button" className="pc-shutter" onClick={close} data-supplier-scan-done="">
              <span className="pc-donemark">
                <Check aria-hidden strokeWidth={2.25} />
                Done
              </span>
            </button>
            {place === 'reads' ? (
              <button type="button" className="pc-flipcam" aria-pressed={listening} aria-label={listening ? 'Stop tags' : 'Read a tag'} onClick={onTag} data-supplier-scan-tag="">
                <i>
                  <Nfc aria-hidden strokeWidth={2} />
                </i>
              </button>
            ) : null}
          </div>
          <p className="pc-hint" data-supplier-scan-nfc-line={place}>
            {nfcLine(place)}
          </p>
        </div>
      ) : null}

      <ScanSheet open={sheet === 'numbers'} onClose={() => setSheet(null)} title="Your numbers" line={`${label} · ${scanModeLabel(mode)}`} data="numbers">
        <NeedsALook sheet notes={notes} onOk={onNoteOk} />
        {sheet === 'numbers' ? numbers() : null}
      </ScanSheet>
      <ScanSheet open={sheet === 'about'} onClose={() => setSheet(null)} title="Scanner" data="about">
        {/* Today's two ⓘ notes (Scanner · QR and NFC) in one sheet, word for word. */}
        <p className="text-sn-base leading-relaxed text-ink-soft">
          <ScannerAboutWords />
        </p>
        <h4 className="mb-2 mt-4 text-sn-lg font-bold text-ink">QR and NFC</h4>
        <p className="mb-3 flex items-start gap-2 text-sn-base font-semibold text-ink">
          <ScanLine aria-hidden className="mt-0.5 h-4 w-4 flex-none text-sn-accent" strokeWidth={1.8} />
          <span>{nfcLine(place)}</span>
        </p>
        <p className="text-sn-base leading-relaxed text-ink-soft">{NFC_DEVICE_TABLE}</p>
        {aboutMore}
      </ScanSheet>
    </section>
  );
  return stage;
}
