'use client';

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  PRINTED_CHANGED_EVENT,
  PRINT_VERSION_HEADER,
  changedSincePrinted,
  printedDayLabel,
  printedTarget,
  readPrintedStamp,
  writePrintedStamp,
  type PrintedStamp,
} from '@/lib/printed-stamp';
import { Share, Loader2 } from 'lucide-react';
import { ActionButton, type ActionTone } from '@/components/action-button';
import dynamic from 'next/dynamic';
import { usePrintFetch } from './print-fetch-context';
import { STUDIO_SAVE_CHIP } from '@/lib/studio-skin';
import { StatusLine } from '@/app/_components/status-line';
import { partsOf, type PrintPart } from '@/lib/print-parts';
import { saveInDesktopApp, savesThroughDesktopApp } from '@/lib/desktop-save';

/**
 * PrintSaveButton — every Prints & Tickets button SAVES a file and never opens
 * a page (owner 2026-09-25, "PRINTS & TICKETS HOLDS EVERY PRINT"; the same rule
 * the Guest list's QR download follows: "it should just save and not open a
 * new page").
 *
 * Why not a bare `<a download>`: iOS Safari and the App Store app's web view
 * can ignore `download` on a same-origin GET and simply SHOW the PDF — a new
 * page, from the chair holding the phone. So: fetch → Blob → File, then
 *   1. the native share sheet (`navigator.share({ files })`) where the device
 *      can share a file — the one path that saves from the Capacitor app,
 *      whose web view has no Downloads folder; "Save to Files" on iPhone;
 *   2. inside the desktop app (Mac / Windows), the app's own `save_download`:
 *      its web view has no Downloads bar, so the click below saved NOTHING there
 *      while this button said "Sent to your downloads" (owner 14 Dec 2026, "save
 *      excel is not working"). Rust writes the file into Downloads and answers
 *      whether it did (`lib/desktop-save.ts`); a refusal is the error line;
 *   3. otherwise an object-URL `<a download>` click (desktop, Android Chrome).
 *
 * 🪤 A share needs a FRESH tap. A PDF of 200 guests takes seconds to draw, and
 * by the time it arrives the tap that asked for it has expired — iOS then
 * refuses the share (`NotAllowedError`). That refusal must not look like
 * success or like nothing: the file is kept, and the button becomes "Tap to
 * save" so the next tap shares the file already in hand.
 *
 * 🔑 A FAILURE MUST NOT RENDER LIKE SUCCESS. A refused or failed request says
 * so, in words, on the button's own line (the route's own message when it
 * sent one — "The print-ready file in your theme comes with Event Pro").
 *
 * `href` + `download` stay on the anchor so a click before hydration (or with
 * scripting off) still gets the file the old way.
 */
export type PrintSaveState = { k: 'idle' } | { k: 'working' } | { k: 'ready'; file: File } | { k: 'saved'; via: 'share' | 'download' | 'desktop'; file: File } | { k: 'parts'; parts: readonly PrintPart[]; href: string; file: string } | { k: 'error'; message: string };
type State = PrintSaveState;

/** Loaded with the first list that needs it: most never do. */
const PrintPartsSheet = dynamic(() => import('./print-parts-sheet').then((m) => m.PrintPartsSheet), { ssr: false });

/** The parts of a long list, once a save was answered with them. A new press lists them again. */
export function PrintParts({ state }: { state: PrintSaveState }) {
  return state.k === 'parts' ? <PrintPartsSheet key={state.parts.map((p) => p.query).join()} parts={state.parts} href={state.href} file={state.file} /> : null;
}

/** What a finished save says, by how it went. `desktop` is the app's own write, confirmed by Rust. */
export function savedWords(via: 'share' | 'download' | 'desktop'): string {
  return via === 'share' ? 'Saved.' : via === 'desktop' ? 'Saved to Downloads.' : 'Sent to your downloads.';
}

/** A phone or tablet that can share this file. A desktop browser that can also
 *  share (Safari, Chrome on macOS) still downloads — a share sheet is not what
 *  a laptop expects from "Save". */
function canShare(file: File): boolean {
  const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return (
    touch &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

function downloadBlob(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * 🎠 THE SAVE ITSELF, as a hook — the same fetch → File → share / download, the same states ("Preparing…" · "Tap to save" · the
 * plain error · "Saved."), for a control that is not this button: the Prints carousel's Download ▾, whose pick names the file
 * (This one · All guests) and whose one button then wears the state (`studio-prints-carousel.tsx`). One save, two looks.
 */
export function usePrintSave(): { state: PrintSaveState; save: (href: string, fileName: string, body?: string) => Promise<void> } {
  /* The file's fetch — the real one, or (only in the dev lab) a stand-in that reaches no route. */
  const printFetch = usePrintFetch();
  const [state, setState] = useState<State>({ k: 'idle' });
  const busy = useRef(false);
  const held = useRef(state);
  held.current = state;

  const hand = async (file: File) => {
    // The desktop app: Rust writes the file and says whether it did — "saved" only on its word.
    if (savesThroughDesktopApp()) {
      const done = await saveInDesktopApp(file);
      setState(done.ok ? { k: 'saved', via: 'desktop', file } : { k: 'error', message: done.message });
      return;
    }
    if (canShare(file)) {
      try {
        await navigator.share({ files: [file] });
        setState({ k: 'saved', via: 'share', file });
        return;
      } catch (e) {
        // Dismissed — they saw the sheet; nothing to say.
        if (e instanceof DOMException && e.name === 'AbortError') {
          setState({ k: 'idle' });
          return;
        }
        // The tap expired while the file was being drawn: keep it, ask for one more tap.
        if (e instanceof DOMException && e.name === 'NotAllowedError') {
          setState({ k: 'ready', file });
          return;
        }
      }
    }
    downloadBlob(file);
    setState({ k: 'saved', via: 'download', file });
  };

  /** `body` — a file drawn from what the screen holds (one person's day, slice 6) is POSTed; otherwise a GET. */
  const save = async (href: string, fileName: string, body?: string) => {
    if (busy.current) return;
    const now = held.current;
    if (now.k === 'ready' && now.file.name === fileName) {
      busy.current = true;
      await hand(now.file);
      busy.current = false;
      return;
    }
    busy.current = true;
    setState({ k: 'working' });
    try {
      const res = await printFetch(href, body === undefined ? { credentials: 'same-origin' } : { credentials: 'same-origin', method: 'POST', body, headers: { 'Content-Type': 'application/json' } });
      if (!res.ok) {
        // A list too long for one file is answered with its parts: they are listed, each with its own Save.
        const parts = partsOf(res);
        if (parts) {
          setState({ k: 'parts', parts, href, file: fileName });
          return;
        }
        const text = (await res.text().catch(() => '')).trim();
        setState({ k: 'error', message: text && text.length < 200 && !text.startsWith('<') ? text : 'That file could not be made just now. Please try again.' });
        return;
      }
      const blob = await res.blob();
      // 🖨 Keep what this paper was drawn from (lib/printed-stamp.ts) — the
      // piece says "Changed since you printed" once the inputs move on.
      const version = res.headers.get(PRINT_VERSION_HEADER);
      const target = printedTarget(href);
      if (version && target) writePrintedStamp(target.eventId, target.piece, version);
      await hand(new File([blob], fileName, { type: blob.type || 'application/octet-stream' }));
    } catch {
      setState({ k: 'error', message: 'That file could not be saved — check your connection and try again.' });
    } finally {
      busy.current = false;
    }
  };
  return { state, save };
}

export function PrintSaveButton({
  href,
  file: fileName,
  children,
  variant = 'secondary',
  className = '',
  label,
  icon,
  main = false,
  quiet = false,
  tone,
  wide = false,
}: {
  href: string;
  /** The saved file's name — `<event slug>-<print>.pdf`. */
  file: string;
  children?: ReactNode;
  /**
   * `chip` — the old Studio › Prints look (a small bordered Save, words only).
   * `action` — the new Maker's Studio › Prints wears THE ONE ActionButton (`components/action-button.tsx`): the same save, the same
   * states ("Preparing…" · "Tap to save" · the plain error line · "Saved."), drawn by the template. Takes `label` (and `icon`, `main`, `tone`)
   * instead of children.
   */
  variant?: 'primary' | 'secondary' | 'link' | 'chip' | 'action';
  className?: string;
  /** `action` only: the button's word. */
  label?: string;
  /** `action` only: a mark in the icon's place (the Pro mark on the zip). Default: the download arrow. */
  icon?: ReactElement;
  /** `action` only: the row's one filled forward step (terracotta). */
  main?: boolean;
  /** `action` only: default `brand` for the filled step, `neutral` for the rest. */
  tone?: ActionTone;
  /** `action` only: the quiet look (the status line's "Save again" — one quiet word, not a second button competing). */
  quiet?: boolean;
  /** `action` only: the button takes the room left in its row (the Event pass's "Every guest's pass", owner 2026-10-16). */
  wide?: boolean;
}) {
  const { state, save } = usePrintSave();
  const run = () => save(href, fileName);
  const onClick = (ev: React.MouseEvent<HTMLAnchorElement>) => {
    ev.preventDefault();
    void run();
  };

  /* 🧭 The new Maker's Studio: the ONE ActionButton — the same states, in the template's words and marks. */
  if (variant === 'action') {
    const word = state.k === 'working' ? 'Preparing…' : state.k === 'ready' ? 'Tap to save' : (label ?? fileName);
    return (
      <span data-print-save={fileName} className={wide ? 'flex min-w-0 flex-1 flex-col items-stretch gap-1' : 'inline-flex flex-col items-start gap-1'}>
        <ActionButton
          className={wide ? 'w-full justify-center' : undefined}
          tone={tone ?? (main ? 'brand' : 'neutral')}
          main={main}
          quiet={quiet}
          waiting={state.k === 'working'}
          icon={state.k === 'working' ? <Loader2 aria-hidden className="animate-spin" strokeWidth={1.9} /> : (icon ?? Share)}
          label={word}
          name={state.k === 'idle' || state.k === 'saved' || state.k === 'error' ? (label ?? fileName) : word}
          onClick={() => void run()}
        />
        {state.k === 'error' ? (
          <span role="alert" className="max-w-[18rem] text-xs text-danger-700">
            {state.message}
          </span>
        ) : state.k === 'ready' ? (
          <span role="status" className="text-xs text-ink/60">
            Your file is ready.
          </span>
        ) : state.k === 'saved' ? (
          <span role="status" className="text-xs text-ink/60">
            {savedWords(state.via)}
          </span>
        ) : null}
        <PrintParts state={state} />
      </span>
    );
  }

  const base =
    variant === 'primary'
      ? 'button-primary inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap text-sm'
      : variant === 'secondary'
        ? 'button-secondary inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap text-sm'
        : variant === 'chip'
          ? `${STUDIO_SAVE_CHIP} gap-1.5 whitespace-nowrap`
          : 'inline-flex min-h-10 items-center gap-1 text-sm font-medium text-mulberry underline underline-offset-2';

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <a
        href={href}
        download={fileName}
        onClick={onClick}
        aria-busy={state.k === 'working' || undefined}
        data-print-save={fileName}
        className={`${base} ${className}`}
      >
        {state.k === 'working' ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" strokeWidth={1.75} />
        ) : variant !== 'link' && variant !== 'chip' ? (
          <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        ) : null}
        {state.k === 'working' ? 'Preparing…' : state.k === 'ready' ? 'Tap to save' : children}
      </a>
      {state.k === 'error' ? (
        <span role="alert" className="max-w-[18rem] text-xs text-danger-700">
          {state.message}
        </span>
      ) : state.k === 'ready' ? (
        <span role="status" className="text-xs text-ink/60">
          Your file is ready.
        </span>
      ) : state.k === 'saved' ? (
        <span role="status" className="text-xs text-ink/60">
          {savedWords(state.via)}
        </span>
      ) : null}
      <PrintParts state={state} />
    </span>
  );
}

/**
 * 🖨 "CHANGED SINCE YOU PRINTED" (owner 2026-09-29, OWNER ANSWERS (5)) — shown on
 * a printed piece when this browser saved it and what it is drawn from has
 * changed since (`printInputsVersion`; lib/printed-stamp.ts). Says nothing when
 * it never saw a save — never a false "changed".
 */
export function ChangedSincePrinted({
  eventId,
  piece,
  version,
  again,
}: {
  eventId: string;
  piece: string;
  version: string | null | undefined;
  /**
   * 🧭 The new Maker's Studio › Prints (owner "approved" 2026-10-13, kind 12): the line is the amber STATUS LINE under the piece's saves,
   * with ONE quiet "Save again" — the piece's own main file, through the same save. Gone once that piece is saved (the stamp moves on).
   */
  again?: { href: string; file: string };
}) {
  const [stamp, setStamp] = useState<PrintedStamp | null>(null);
  useEffect(() => {
    const read = () => setStamp(readPrintedStamp(eventId, piece));
    read();
    window.addEventListener(PRINTED_CHANGED_EVENT, read);
    return () => window.removeEventListener(PRINTED_CHANGED_EVENT, read);
  }, [eventId, piece]);
  if (!changedSincePrinted(stamp, version)) return null;
  if (again) {
    return (
      <span data-changed-since-printed={piece} className="block pb-2">
        <StatusLine tone="warn" data="changed-since-printed" action={<PrintSaveButton href={again.href} file={again.file} variant="action" quiet label="Save again" />}>
          <b className="font-bold">Changed since you printed</b>
          {stamp ? ` on ${printedDayLabel(stamp.at)}` : ''} — save it again so the paper matches.
        </StatusLine>
      </span>
    );
  }
  return (
    <p role="status" data-changed-since-printed={piece} className="border-l-2 border-mulberry/60 pl-3 text-[13px] text-ink/80">
      <span className="font-semibold text-ink">Changed since you printed</span>
      {stamp ? ` on ${printedDayLabel(stamp.at)}` : ''} — save it again so the paper matches.
    </p>
  );
}
