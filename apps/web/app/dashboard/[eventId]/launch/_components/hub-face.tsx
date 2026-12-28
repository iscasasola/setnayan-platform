'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, ExternalLink, Eye, Gem, Gift, type LucideIcon, Music, Palette, PenTool, Plus, Printer, Radio, Share, Sparkles, Video, BookHeart, X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { FormRow, FormRows } from '@/app/_components/form-row';
import { ActionButton } from '@/components/action-button';
import { MAKER_BAR_ICON } from '@/lib/maker-phone-room';
import { PREVIEW_SAME_VIEW_QUERY, previewOpensInSameView } from '@/lib/maker-preview-way-back';
import { HUB_TOOLS_LABEL, MAKER_OPEN_TOOLS_EVENT, hubToolOpensCard, type HubToolServiceKey, type HubToolServiceTile } from '@/lib/event-hub-tools';
import type { StudioTileKey } from '@/lib/studio-tile-defs';
import { PRINTS_PAGE_LABEL } from '@/lib/prints-page-href';
import { PRINTS_HOME_LINE } from '@/lib/prints-page';
import { MAKER_PREVIEW_EVENT } from './maker-context';
import { StudioQrActions } from './studio-tools';
import { BuyDoor } from '@/app/dashboard/[eventId]/_components/closed-controls';

/**
 * 🏠 THE HUB'S FACE — VIEW · SHARE · TOOLS (owner 1 Dec 2026, DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD DRAWING
 * APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/index.html` frames H1–H4; brief § 3.4). The Hub
 * opens on the page itself, edited in place. Three doors join it — each an EXISTING one, moved, never redrawn:
 *   · 👁 VIEW (H4) — "Preview as a guest" (the bar's one eye, `MAKER_PREVIEW_EVENT`) and "Open the live page" (the
 *     public Event Hub, a new tab — Today's "View Event Hub"). Folded into one button: the phone's row cannot hold
 *     seven at 375 px (the drawing's note).
 *   · ⇪ SHARE (H3) — the shipped strip under the event QR (`StudioQrActions` → `QrActions`: Download QR · Write to NFC ·
 *     Copy link), which left Hub ⚙ › Share and print for here: one place only.
 *   · 🧰 TOOLS (H2) — a grid of the existing doors (`lib/event-hub-tools.ts`), opened by the resting bar's third chip.
 *
 * ⚡ Its own module, reached through the lazy stand-ins (`details-lazy.tsx`), so none of it rides the Maker's first
 * load (`scripts/check-maker-js-budget.mjs`).
 */

/* ── 👁 VIEW ── */

/** The words of the View sheet (drawing H4). */
export const HUB_VIEW_ROWS = {
  preview: { name: 'Preview as a guest', line: 'Your edits, before ✓ Done' },
  live: { name: 'Open the live page', line: 'What guests see now' },
} as const;

/** 👁 The phone row's eye: one button, two choices (drawing H4). A desktop keeps its Preview menu, which gains the live page. */
export function HubViewButton({ livePath, storeShell = false }: { livePath: string | null; storeShell?: boolean }) {
  const [open, setOpen] = useState(false);
  /* A new tab only where one has a way back (a desktop browser); an app or a phone opens the live page in the same view
     (`previewOpensInSameView`, the Play menu's rule — `every-preview-has-a-way-back.test.ts`). */
  const [liveSameView, setLiveSameView] = useState(true);
  useEffect(() => {
    setLiveSameView(
      previewOpensInSameView({
        storeShell,
        userAgent: navigator.userAgent,
        cookie: document.cookie,
        standalone: window.matchMedia('(display-mode: standalone)').matches,
        narrow: window.matchMedia(PREVIEW_SAME_VIEW_QUERY).matches,
      }),
    );
  }, [storeShell]);
  const titleId = useId();
  return (
    <>
      <button type="button" aria-label="View" aria-haspopup="dialog" aria-expanded={open} data-hub-view="" onClick={() => setOpen(true)} className={MAKER_BAR_ICON}>
        <Eye aria-hidden className="h-5 w-5" strokeWidth={1.75} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} rise>
        <div className="px-4 pb-4 pt-4" data-hub-view-sheet="">
          <h2 id={titleId} className="pb-2 pr-10 text-sn-xl font-semibold text-ink">
            View
          </h2>
          <FormRows data="hub-view">
            <FormRow data="preview" name={HUB_VIEW_ROWS.preview.name} line={HUB_VIEW_ROWS.preview.line} attrs={{ 'data-hub-view-row': 'preview' }}>
              <ActionButton
                tone="neutral"
                iconOnly
                icon={Eye}
                label={HUB_VIEW_ROWS.preview.name}
                onClick={() => {
                  setOpen(false);
                  window.dispatchEvent(new Event(MAKER_PREVIEW_EVENT));
                }}
              />
            </FormRow>
            {livePath ? (
              <FormRow data="live" name={HUB_VIEW_ROWS.live.name} line={HUB_VIEW_ROWS.live.line} attrs={{ 'data-hub-view-row': 'live' }}>
                <ActionButton tone="neutral" iconOnly icon={ExternalLink} label={HUB_VIEW_ROWS.live.name} href={livePath} target={liveSameView ? undefined : '_blank'} />
              </FormRow>
            ) : null}
          </FormRows>
        </div>
      </Sheet>
    </>
  );
}

/* ── ⇪ SHARE ── */

/** ⇪ Share — the shipped Download QR · Write to NFC · Copy link, on the live address (drawing H3). */
export function HubShareButton({ slug, livePath, desk = false }: { slug: string | null; livePath: string | null; desk?: boolean }) {
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const titleId = useId();
  useEffect(() => {
    if (!livePath) return;
    const url = new URL(livePath, window.location.origin);
    setAddress(`${url.host}${url.pathname}`);
  }, [livePath]);
  if (!slug || !livePath) return null;
  return (
    <>
      {desk ? (
        <ActionButton tone="neutral" icon={Share} label="Share" aria-haspopup="dialog" onClick={() => setOpen(true)} data-hub-share="" />
      ) : (
        <button type="button" aria-label="Share" aria-haspopup="dialog" aria-expanded={open} data-hub-share="" onClick={() => setOpen(true)} className={MAKER_BAR_ICON}>
          <Share aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        </button>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} rise>
        <div className="px-4 pb-4 pt-4" data-hub-share-sheet="">
          <h2 id={titleId} className="pr-10 text-sn-xl font-semibold text-ink">
            Share
          </h2>
          {address ? <p className="truncate pb-1 text-sn-md text-ink/60" data-hub-share-address="">{address}</p> : null}
          <StudioQrActions slug={slug} path={livePath} />
        </div>
      </Sheet>
    </>
  );
}

/**
 * 🖥 A DESKTOP'S HUB DOORS (drawing, desktop frame: "View, Share and Apply carry words"): ⇪ Share and 🧰 Tools with their
 * words in the top row — a desktop has no resting bar (its tools column stands instead), so Tools sits here.
 */
export function HubDeskDoors({ slug, livePath }: { slug: string | null; livePath: string | null }) {
  return (
    <span className="flex items-center gap-1.5" data-hub-desk-doors="">
      <HubShareButton slug={slug} livePath={livePath} desk />
      <ActionButton tone="neutral" icon={Plus} label={HUB_TOOLS_LABEL} aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(MAKER_OPEN_TOOLS_EVENT))} data-hub-desk-tools="" />
    </span>
  );
}

/* ── 🧰 TOOLS ── */

export type HubToolsInput = {
  /** Studio's three — the Maker's own tiles (label + status), in Tools' order; a tile the event lacks is left out. */
  studio: ReadonlyArray<{ key: StudioTileKey; label: string; status: string }>;
  openStudio: (key: StudioTileKey) => void;
  /** 🖨 The shipped Prints page; null where the event has no Prints. */
  printsHref: string | null;
  /** Your services, as the server read them — 'pending': on its way · 'unread': the read failed · null: not offered here. */
  services: readonly HubToolServiceTile[] | 'pending' | 'unread' | null;
  /** 🎁 E-Gifts — its line and its editor; null where the event draws no E-Gifts. */
  gifts: { line: string; open: () => void } | null;
  /** 🛒 Event services — the one place to buy for the event; null in the store shell. */
  eventServicesHref: string | null;
};

const STUDIO_ICON: Record<string, LucideIcon> = { logo: PenTool, mood: Palette, story: BookHeart };
const SERVICE_ICON: Record<HubToolServiceKey, LucideIcon> = { live: Radio, music: Music, booth: Video, ai: Sparkles };

/** One tile of the grid — a press that lands: a link, or a button that opens something real. */
function ToolTile({ icon: Icon, name, line, href, onPress, mark }: { icon: LucideIcon; name: string; line?: string; href?: string; onPress?: () => void; mark: Record<`data-${string}`, string> }) {
  const body = (
    <>
      <Icon aria-hidden className="h-5 w-5 shrink-0 text-ink/70" strokeWidth={1.75} />
      {/* 🧱 NOTHING CROSSES A TILE (owner screenshot 2 Dec 2026, #77: "Mark · fonts · animation" ran into the next tile and
          "Palette + Dress Code" wrapped over its own line): the name takes at most two lines, the line one, each as wide
          as the tile and cut with … — never wider. */}
      <span data-hub-tool-name="" className="line-clamp-2 w-full min-w-0 text-sn-md font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
        {name}
      </span>
      {line ? (
        <span data-hub-tool-line="" className="block w-full min-w-0 truncate text-sn-xs leading-snug text-ink/70">
          {line}
        </span>
      ) : null}
    </>
  );
  // The drawing's tool (H2): a soft filled block, no frame and no lift — a door in a grid, not a card (rows on white).
  const cls = 'sn-press flex min-h-20 min-w-0 flex-col items-stretch gap-1 overflow-hidden rounded-lg bg-ink/[0.05] p-3 text-left dark:bg-white/[0.07]';
  return href ? (
    <Link href={href} className={cls} {...mark}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onPress} className={cls} {...mark}>
      {body}
    </button>
  );
}

/** 🧰 The Tools sheet — opened by the resting bar's Tools chip (`MAKER_OPEN_TOOLS_EVENT`), a grid of existing doors. */
export function HubToolsSheet({ tools }: { tools: HubToolsInput }) {
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState<HubToolServiceKey | null>(null);
  const titleId = useId();
  const cardTitleId = useId();
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(MAKER_OPEN_TOOLS_EVENT, on);
    return () => window.removeEventListener(MAKER_OPEN_TOOLS_EVENT, on);
  }, []);
  const go = (act: () => void) => () => {
    setOpen(false);
    act();
  };
  const serviceTiles: readonly HubToolServiceTile[] = typeof tools.services === 'object' && tools.services !== null ? tools.services : [];
  const shownCard = card ? serviceTiles.find((s) => s.key === card) ?? null : null;
  return (
    <>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        labelledById={titleId}
        rise
        wide
        /* ✕ IN THE HEAD ROW (owner screenshot 2 Dec 2026, #77: the ✕ floated over the sheet's top edge): "Tools" and its
           ✕ share one row under the handle — the sheet's own `head`, so nothing is laid over the body. */
        head={
          <div className="flex items-center justify-between gap-3 pl-4 pr-2" data-hub-tools-head="">
            <h2 id={titleId} className="min-w-0 truncate text-sn-2xl font-semibold text-ink">
              {HUB_TOOLS_LABEL}
            </h2>
            <ActionButton tone="neutral" quiet iconOnly icon={X} label="Close" onClick={() => setOpen(false)} data-hub-tools-close="" />
          </div>
        }
      >
        <div className="px-4 pb-4 pt-2" data-hub-tools="">
          <div className="grid grid-cols-3 gap-2" data-hub-tools-grid="">
            {tools.studio.map((t) => (
              <ToolTile key={t.key} icon={STUDIO_ICON[t.key] ?? Palette} name={t.label} line={t.status} onPress={go(() => tools.openStudio(t.key))} mark={{ 'data-hub-tool': t.key }} />
            ))}
            {tools.printsHref ? <ToolTile icon={Printer} name={PRINTS_PAGE_LABEL} line={PRINTS_HOME_LINE} href={tools.printsHref} mark={{ 'data-hub-tool': 'prints' }} /> : null}
            {serviceTiles.map((s) =>
              s.card && hubToolOpensCard(s.key, s.state) ? (
                <ToolTile key={s.key} icon={SERVICE_ICON[s.key]} name={s.name} line={s.line} onPress={go(() => setCard(s.key))} mark={{ 'data-hub-tool': s.key, 'data-hub-tool-state': s.state }} />
              ) : (
                <ToolTile key={s.key} icon={SERVICE_ICON[s.key]} name={s.name} line={s.line} href={s.href} mark={{ 'data-hub-tool': s.key, 'data-hub-tool-state': s.state }} />
              ),
            )}
            {tools.gifts ? <ToolTile icon={Gift} name="E-Gifts" line={tools.gifts.line} onPress={go(tools.gifts.open)} mark={{ 'data-hub-tool': 'gifts' }} /> : null}
            {tools.eventServicesHref ? <BuyDoor><ToolTile icon={Gem} name="Event services" href={tools.eventServicesHref} mark={{ 'data-hub-tool': 'event-services' }} /></BuyDoor> : null}
          </div>
          {tools.services === 'pending' ? (
            <p role="status" className="pt-3 text-sn-sm text-ink/55" data-hub-tools-services="pending">
              Loading your services…
            </p>
          ) : tools.services === 'unread' ? (
            <p role="alert" className="pt-3 text-sn-sm text-danger-700" data-hub-tools-services="unread">
              Your services couldn’t be read just now. Nothing was changed — please reopen Tools in a moment.
            </p>
          ) : null}
        </div>
      </Sheet>
      {/* 🧩 A service's card — the SAME card Today grew in place (`home-cards/`), moved here, never redrawn. */}
      <Sheet open={shownCard !== null} onClose={() => setCard(null)} labelledById={cardTitleId} rise back={{ label: HUB_TOOLS_LABEL, onBack: () => (setCard(null), setOpen(true)) }} title={shownCard?.name ?? ''}>
        <div className="px-4 pb-4 pt-2" data-hub-tool-card={shownCard?.key ?? ''}>
          <span id={cardTitleId} className="sr-only">
            {shownCard?.name}
          </span>
          {shownCard?.card}
          {shownCard ? (
            <div className="pt-3">
              <ActionButton tone="neutral" quiet icon={ChevronRight} label="Open its page" href={shownCard.href} data-hub-tool-card-page="" />
            </div>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}
