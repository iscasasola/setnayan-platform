'use client';

/**
 * 🪪 THE DASHBOARD'S DOORS TO "YOUR LOGO" (owner 3 Dec 2026: "i was thinking to have the logo to be easily accessible
 * in the dashboard not inside event hub"; approved drawing `logo_dashboard_2026-12-03_fable.html` v2).
 *
 *   · `LogoTile` — Today's cover band: the logo as a 48 px tile beside the names; once the band pins, the same tile
 *     rides the pinned line at 28 px (a 44 px press area). No logo yet → the couple's initials, dashed.
 *   · `LogoDetailsRow` — Event Details › How it looks › Logo / monogram: the logo as a 28 px thumbnail; the row opens
 *     the same sheet, and the Maker is one tap further (Change your logo).
 *
 * Both open the ONE sheet (`LogoSheet`), loaded only at the first press, so Today and Event Details pay nothing for it.
 * The face is drawn on the server from the render's own event row (`lib/logo-tile.ts`).
 * 🔒 app/dashboard/[eventId]/_components/the-logo-is-on-the-dashboard.test.ts
 */

import dynamic from 'next/dynamic';
import { useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import type { LogoTileFace } from '@/lib/logo-tile';

const LogoSheet = dynamic(() => import('./logo-sheet').then((m) => m.LogoSheet), { ssr: false });

function useLogoSheet(eventId: string, makerHref?: string | null) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const sheet = mounted ? <LogoSheet eventId={eventId} open={open} onClose={() => setOpen(false)} makerHref={makerHref} /> : null;
  return {
    sheet,
    show: () => {
      setMounted(true);
      setOpen(true);
    },
  };
}

/** The face itself — the logo on its paper, or the initials dashed. */
export function LogoFace({ face, size }: { face: LogoTileFace; size: 'lg' | 'sm' }) {
  const box = size === 'lg' ? 'h-12 w-12 rounded-[var(--m-r-sm)]' : 'h-7 w-7 rounded-[var(--m-r-xs)]';
  if (!face.src) {
    return (
      <span aria-hidden data-logo-face="none" className={`${box} flex shrink-0 items-center justify-center border-[1.5px] border-dashed border-current text-xs opacity-75 font-semibold tracking-wide`}>
        {face.initials}
      </span>
    );
  }
  return (
    <span aria-hidden data-logo-face="logo" className={`${box} flex shrink-0 overflow-hidden border border-ink/10 bg-white`}>
      {/* A data: URI of the still, centred mark — a plain <img>, as every logo preview in the Maker draws it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={face.src} alt="" className="h-full w-full object-contain" decoding="async" />
    </span>
  );
}

/**
 * Today's tile. `pinned` is the 28 px copy on the pinned line: it is pressable only once the band has stuck (it is
 * invisible — and out of the tab order — until then), and the 48 px one is hidden once it has.
 */
export function LogoTile({ eventId, face, pinned = false }: { eventId: string; face: LogoTileFace; pinned?: boolean }) {
  const { sheet, show } = useLogoSheet(eventId);
  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label="Your logo"
        data-logo-tile={pinned ? 'pinned' : 'band'}
        className={
          pinned
            ? 'sn-press pointer-events-auto relative -m-2 flex !min-h-11 !min-w-11 shrink-0 items-center justify-center p-2 invisible group-data-[collapsed]/cover:visible'
            : 'sn-press relative flex shrink-0 rounded-[var(--m-r-sm)] group-data-[collapsed]/cover:invisible'
        }
      >
        <LogoFace face={face} size={pinned ? 'sm' : 'lg'} />
      </button>
      {sheet}
    </>
  );
}

/** Event Details › Logo / monogram — the row the record draws, opening the sheet instead of the Maker. */
export function LogoDetailsRow({
  eventId,
  face,
  label,
  tool,
  notSet,
}: {
  eventId: string;
  face: LogoTileFace;
  label: string;
  /** The Logo studio's address (null when this viewer cannot open the Maker) — the sheet's Change your logo. */
  tool: string | null;
  notSet: ReactNode;
}) {
  const { sheet, show } = useLogoSheet(eventId, tool);
  return (
    <>
      <button
        type="button"
        onClick={show}
        data-logo-row=""
        className="sn-press -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-4 rounded-lg px-2 py-2.5 text-left hover:bg-ink/[0.03]"
      >
        <span className="text-sm text-ink/60">{label}</span>
        <span className="flex min-w-0 flex-1 justify-end text-sm font-medium text-ink/85">
          {face.src ? <LogoFace face={face} size="sm" /> : notSet}
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-ink/40" strokeWidth={1.75} />
      </button>
      {sheet}
    </>
  );
}
