'use client';

import { useContext, useEffect, useId, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ChevronRight, Link2, Play, Plus, Send } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { TOP_UP_WORDS } from '@/lib/booking-fee-top-up';
import type { KeepAnswer } from '@/lib/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { DatesRow } from '../../customers/_components/dates-row';
import { BodyPanel } from '../../_components/body-panel';
import { useRevealOnOpen } from '@/app/_components/reveal-on-open';
import { updateVendorProfileField } from '../../actions';
import { formatCount } from '@/lib/format-number';
import { parseVideoLink } from '@/lib/video-embed';
import { VIDEO_TITLE_MAX, videoRowName, videoTitlesFor } from '@/lib/video-link-titles';
import { PhotoViewer } from '@/app/_components/gallery/photo-viewer';
import { PhotoChatContext, SendPhotoToChat, PHOTO_CHAT_WORDS } from './send-photo-to-chat';
import { GridTile, GridZoomButtons, MEMORIES_GRID_CLASS, MemoriesGridFrame, MomentHead, useGridZoom, type GridZoom } from '@/app/_components/memories/memories-grid';
import { SelectRow } from '@/app/_components/memories/photo-select-bar';
import { PortfolioSelectLayer, usePortfolioGridSelect, type PortfolioGridSelect } from './portfolio-select';
import { DRAWN_FOR_SHOP } from '@/lib/shop-page-editor';
import { notThrough } from '@/lib/not-through';

/**
 * 🖼 THE OPENED COLLECTION (approved Portfolio, owner 9 Nov — "And this is how it expands if we open an album", with
 * iOS Photos › Library; DECISION_LOG "PORTFOLIO PROTOTYPE APPROVED FOR BUILD 5" (1) and (2)).
 *
 *   · It RISES out of the tapped tile or section head through the ONE in-body panel (`BodyPanel`, §10 #40): the top
 *     bar and the bottom nav stay, × shrinks it back into the same tile at the exact prior scroll.
 *   · Its head is the collection's name — a long album name WRAPS TO TWO LINES before it is cut — and its count.
 *   · Its body is THE MEMORIES GRID ITSELF (owner 3 Dec 2026: *"the portfolio should look similar to the grid styles of
 *     memories. it should display the similar practices"* → "Approve all" on `prototypes/long_press_select_2026-12-03/`):
 *     `memories-grid.tsx` — edge to edge, square tiles, 1.5 px gaps, the columns following the pinch (phone) or − / +
 *     (desktop), sticky album heads. Every photo the album holds is drawn and each picture loads as it scrolls in, like
 *     Memories (answer 8) — no "+N" tile; the album's own screen stays one row under it.
 *   · ✋ HOLD a photo half a second (or Select on a desktop, or ⚙ › Select photos) and the Memories select machine
 *     runs here too — the same hook, row, bar, marks and sheets (`portfolio-select.tsx`), with the Portfolio's own two
 *     actions: Move to group · Delete (owner 3 Dec 2026; a photo filed into a client's event files stays).
 *   · One tap on a photo opens it in THE shared photo viewer (`PhotoViewer`, ruling 5951), on that photo: it SLIDES to
 *     its neighbours, and its one action is Send to a chat (`send-photo-to-chat.tsx`). The hand-over Show stays on
 *     the Show button.
 * 🔒 collections/the-portfolio-is-collections.test.ts · _components/the-body-panel-keeps-the-navs.test.ts
 */
export type OpenedPhotos = {
  title: string;
  /** "48 photos" · "Sun 8 Nov · 180 photos". */
  sub: string;
  /** A second quiet line — an event's service cards booked at it ("Full styling · Lights & sound"). */
  note?: string | null;
  urls: string[];
  /** How many the collection holds. */
  total: number;
  /** Where the whole collection lives, when it has its own screen. */
  href: string | null;
  /** 💸 Greyed while its event's booking-fee top-up is overdue — where to settle it (`PortfolioAlbum.unlisted`). */
  unlisted?: { href: string } | null;
  /**
   * ✋ The group these photos are drawn from, for long-press select (`lib/portfolio-select.ts`): 'page' · `card:<id>` ·
   * 'events' · 'inspiration' · 'instagram'. Only the page's and the cards' photos can be moved or deleted.
   */
  group?: string | null;
};

export function OpenedCollection({
  origin,
  frame,
  data,
  onClose,
  photos = null,
  children = null,
}: {
  origin: HTMLElement | null;
  frame: HTMLElement | null;
  data: string;
  onClose: () => void;
  /** A photo collection — the full-bleed grid. */
  photos?: OpenedPhotos | null;
  /** Anything else the collection IS (Video links: the shipped editor), drawn on the gutter. */
  children?: React.ReactNode;
}) {
  const title = photos?.title ?? (data === 'video' ? 'Video links' : 'Collection');
  return (
    <BodyPanel origin={origin} frame={frame} title={title} sub={photos?.sub} onClose={onClose} data={`collection-${data}`} titleLines={2} bleed>
      {photos ? <PhotoGrid photos={photos} data={data} /> : <div className="px-4 pt-3">{children}</div>}
    </BodyPanel>
  );
}

/**
 * 🖼 A COLLECTION'S PHOTOS ON THE MEMORIES GRID — the album's own screen as one row under it; one tap on a photo opens
 * the viewer on it. Drawn by an opened collection (above) and by a group risen full screen from its head
 * (`portfolio-sections.tsx`, `GroupRise`) — one grid, never a second copy.
 */
export function PhotoGrid({ photos, data }: { photos: OpenedPhotos; data: string }) {
  const zoom = useGridZoom();
  const g = usePortfolioGridSelect([photos]);
  return (
    <>
      <ZoomRow zoom={zoom} g={g} />
      <MemoriesGridFrame zoom={zoom} bleed data-portfolio-grid={data}>
        <AlbumPhotos photos={photos} data={data} zoom={zoom} g={g} ids={g.ids[0] ?? []} />
      </MemoriesGridFrame>
      <PortfolioSelectLayer g={g} />
    </>
  );
}

/**
 * The grid's top row: − / + and Select on a desktop (the phone pinches and holds), swapped in place for
 * "N selected · Cancel" while select mode is on — the Memories top row's own swap (`SelectRow`).
 */
function ZoomRow({ zoom, g }: { zoom: GridZoom; g: PortfolioGridSelect }) {
  if (g.select.on)
    return (
      <div className="px-4" data-portfolio-select-row="">
        <SelectRow count={g.select.picked.length} onCancel={g.select.cancel} data="portfolio" />
      </div>
    );
  if (zoom.scale === 'phone') return null;
  return (
    <div className="flex justify-end px-4 pb-2">
      <GridZoomButtons zoom={zoom} onSelect={g.facts ? g.select.start : null} />
    </div>
  );
}

/** One album's tiles on the shared grid, and its viewer. */
function AlbumPhotos({ photos, data, zoom, g, ids }: { photos: OpenedPhotos; data: string; zoom: GridZoom; g: PortfolioGridSelect; ids: string[] }) {
  const [showAt, setShowAt] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  // 💬 The Portfolio page hands its client chats down; anywhere else there is no Send to a chat button.
  const chats = useContext(PhotoChatContext);
  const at = showAt === null ? null : Math.min(showAt, photos.urls.length - 1);
  const close = () => {
    setSending(false);
    setShowAt(null);
  };
  // The neighbours are fetched while this one is looked at, so the slide never brings in a blank frame.
  useEffect(() => {
    if (at === null) return;
    for (const j of [at - 1, at + 1]) {
      const u = photos.urls[j];
      if (u) new Image().src = u;
    }
  }, [at, photos.urls]);
  return (
    <div data-collection-open={data} {...(photos.unlisted ? { 'data-top-up-unlisted': '' } : {})}>
      {photos.unlisted ? (
        // 💸 The prototype's line (owner 2026-11-12): the album stays the supplier's, greyed, with the one door.
        <p className="flex min-h-11 items-center justify-between gap-3 px-4 pb-1 text-[13px] font-medium" style={{ color: 'rgb(var(--color-warn))' }}>
          <span className="min-w-0">{TOP_UP_WORDS.unlisted}</span>
          <Link href={photos.unlisted.href} className="inline-flex min-h-11 shrink-0 items-center font-semibold text-sn-accent">
            Settle ›
          </Link>
        </p>
      ) : null}
      {photos.urls.length === 0 ? (
        <p className="px-4 py-4 text-[13.5px] text-ink/65">These photos couldn&rsquo;t be shown just now.</p>
      ) : (
        // 💸 Greyed while its top-up is overdue — the grid itself is the shared one, unchanged.
        <div className={photos.unlisted ? 'opacity-[.45] grayscale' : undefined}>
          <div className={MEMORIES_GRID_CLASS} data-collection-grid="" data-bleed="">
            {photos.urls.map((u, i) => {
              const id = ids[i];
              // A photo a finished Delete took leaves the grid at once (the page's refresh redraws it without it).
              if (id && g.gone.has(id)) return null;
              return (
                <GridTile
                  key={`${i}-${u}`}
                  src={u}
                  label={`Photo ${formatCount(i + 1)} of ${formatCount(photos.total)}`}
                  onOpen={() => setShowAt(i)}
                  sel={id && g.facts ? g.select.tile(id, () => setShowAt(i)) : undefined}
                  picked={Boolean(id && g.select.on && g.select.has(id))}
                  holding={Boolean(id && g.select.holding === id)}
                  dense={zoom.dense}
                />
              );
            })}
          </div>
        </div>
      )}
      {photos.href ? (
        <div className="px-4 pt-3">
          <DatesRow data="album-page" title="The whole album" line="Every photo · put one on your page" href={photos.href} />
        </div>
      ) : null}
      {at !== null && at >= 0 ? (
        <PhotoViewer
          photo={{ src: photos.urls[at]!, kind: 'photo' }}
          at={at}
          total={photos.urls.length}
          album={photos.title}
          onMove={(to) => {
            setSending(false);
            setShowAt(to);
          }}
          onClose={close}
          actions={chats ? [{ key: 'chat', label: PHOTO_CHAT_WORDS.title, icon: Send, onPress: () => setSending(true) }] : []}
          panel={chats && sending ? <SendPhotoToChat key={at} url={photos.urls[at]!} share={chats} onDone={() => setSending(false)} /> : undefined}
          onPanelClose={() => setSending(false)}
        />
      ) : null}
    </div>
  );
}

/**
 * 📚 A GROUP OF ALBUMS, RISEN — ONE Memories grid with a sticky head per album ("name · count", like a Memories
 * moment), each album its own run of tiles. One level: the albums open IN PLACE on the risen screen, never a second
 * screen on top. The risen panel scrolls inside itself, so the heads stick at its top.
 */
export function AlbumGrids({ albums, data }: { albums: (OpenedPhotos & { key: string })[]; data: string }) {
  const zoom = useGridZoom();
  // ✋ ONE select over every album here — a run can cross from one album into the next, like Memories' moments.
  const g = usePortfolioGridSelect(albums);
  return (
    <div data-portfolio-albums-risen={data}>
      <ZoomRow zoom={zoom} g={g} />
      <MemoriesGridFrame zoom={zoom} bleed data-portfolio-grid={data}>
        {albums.map((a, ai) => (
          <section key={a.key} aria-label={a.title} data-portfolio-risen-album={a.key}>
            <MomentHead label={`${a.title} · ${formatCount(a.total)}`} top="top-0" />
            {a.sub.replace(/\s*·?\s*[\d,]+ photos?$/, '') ? (
              <small className="block break-words px-4 text-sn-sm text-ink/60 sm:px-6 lg:px-8">{a.sub.replace(/\s*·?\s*[\d,]+ photos?$/, '')}</small>
            ) : null}
            {a.note ? (
              <small className="block truncate px-4 text-sn-sm text-ink/60 sm:px-6 lg:px-8" data-album-services="">
                {a.note}
              </small>
            ) : null}
            <div className="h-1.5" aria-hidden />
            <AlbumPhotos photos={a} data={data} zoom={zoom} g={g} ids={g.ids[ai] ?? []} />
          </section>
        ))}
      </MemoriesGridFrame>
      <PortfolioSelectLayer g={g} />
    </div>
  );
}

/** 🎵 The song bank's main page (the shipped repertoire screen). */
export const SONG_BANK_HREF = '/vendor-dashboard/repertoire';

/** "youtube.com/watch?v=sde-rs" — the link without its scheme, for the row's second line. */
function shortLink(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

const MAX_LINKS = 10;

/**
 * 🎬 VIDEO LINKS (§10 #35) — the shipped column, edited row by row. Tap a row → it opens in place: its Link on the house
 * field (`TypedRow` — keeping the words, Enter or tap out, saves them) and Remove. ▶ plays an embeddable link in a pop-up
 * player (YouTube, Vimeo) and opens the others where they live (Facebook, Instagram, TikTok). "Add another link" opens a
 * new row with its field ready to paste. Every keep writes the WHOLE list, the way the shipped editor always has
 * (`gallery_video_links`, ≤ 10, re-validated on the server).
 * 🏷 TITLE (v118): the open row's second field. The row reads the title, else the link's host. A title rides the SAME
 * write as its link (one map keyed by the link), so changing a link carries its title and removing one drops it. While
 * the titles are unread (`initialTitles` null) the field is not drawn and the write sends no titles at all.
 */
export function VideoLinks({ vendorId, initial, initialTitles }: { vendorId: string; initial: string[]; initialTitles: Record<string, string> | null }) {
  const toast = useToast();
  const [links, setLinks] = useState<string[]>(initial);
  const [titles, setTitles] = useState<Record<string, string> | null>(initialTitles);
  const [editing, setEditing] = useState<number | null>(null);
  // A link opens its editor IN PLACE — the app-wide reveal-on-open rule: its head glides to the pin line if it runs low.
  const editHead = useRef<HTMLLIElement | null>(null);
  const intendEdit = useRevealOnOpen(editing !== null, () => ({ head: editHead.current }));
  const [playing, setPlaying] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const playerTitle = useId();

  const write = async (next: string[], nextTitles: Record<string, string> | null = titles): Promise<{ ok: true } | { ok: false; error: string }> => {
    const fd = new FormData();
    fd.set('field', 'gallery_videos');
    fd.set(DRAWN_FOR_SHOP, vendorId);
    for (const l of next) fd.append('gallery_video_links', l);
    // Titles go PAIRED with their links (same order), and only when they were read — absent, the server leaves them be.
    if (nextTitles) {
      fd.set('gallery_video_titles_sent', '1');
      for (const l of next) fd.append('gallery_video_title', nextTitles[l] ?? '');
    }
    const r = await updateVendorProfileField(null, fd).catch(notThrough);
    if (!r.ok) return { ok: false, error: r.error };
    setLinks(next);
    if (nextTitles) setTitles(videoTitlesFor(next, next.map((l) => [l, nextTitles[l] ?? ''] as const)));
    return { ok: true };
  };
  const keep = async (i: number, text: string): Promise<KeepAnswer> => {
    const p = parseVideoLink(text.trim());
    if (!p) return { ok: false, error: 'That doesn’t look like a video link.' };
    const isNew = i >= links.length;
    // The server keeps one of each, so a second copy would be on screen only until the next visit.
    if (links.some((x, j) => j !== i && x === p.originalUrl)) return { ok: false, error: 'That link is already here.' };
    const next = isNew ? [...links, p.originalUrl] : links.map((x, j) => (j === i ? p.originalUrl : x));
    // A changed link keeps its title: the title moves to the new key.
    const old = isNew ? null : links[i]!;
    const nextTitles = titles && old && old !== p.originalUrl && titles[old] ? { ...titles, [p.originalUrl]: titles[old]! } : titles;
    const r = await write(next, nextTitles);
    // A NEW link stays open so its Title can be added right there; an edited one closes.
    if (r.ok && (!isNew || !titles)) setEditing(null);
    return r;
  };
  const keepTitle = async (i: number, text: string): Promise<KeepAnswer> => {
    if (!titles || i >= links.length) return { ok: false, error: 'Add the link first.' };
    const link = links[i]!;
    const r = await write(links, { ...titles, [link]: text.trim().slice(0, VIDEO_TITLE_MAX) });
    if (r.ok) setEditing(null);
    return r;
  };
  const remove = (i: number) =>
    start(async () => {
      if (i >= links.length) return setEditing(null);
      const r = await write(links.filter((_, j) => j !== i)).catch(notThrough);
      if (r.ok) {
        setEditing(null);
        toast.success('Link removed');
      } else toast.error(r.error);
    });

  const rows = editing !== null && editing >= links.length ? [...links, ''] : links;
  const play = playing ? parseVideoLink(playing) : null;
  const playName = (playing && titles?.[playing]) || (play ? `${play.label} video` : 'Video');

  return (
    <section
      aria-labelledby="pf-video-h"
      className="rounded-2xl px-4 pb-3 pt-3"
      style={{ background: 'var(--m-paper)', boxShadow: '0 1px 2px color-mix(in srgb, var(--m-ink) 6%, transparent)' }}
      data-portfolio-group="video"
      data-portfolio-card=""
    >
      <div className="flex items-start justify-between gap-3 pb-1.5">
        <h2 id="pf-video-h" className="sn-eye pt-0.5">
          Video links{links.length > 0 ? ` · ${formatCount(links.length)}` : ''}
        </h2>
        <p className="max-w-[55%] text-right text-[12px] leading-snug text-ink/55">{links.length > 0 ? 'tap one to edit · ▶ plays it' : 'YouTube · Vimeo · Facebook'}</p>
      </div>
      {rows.length === 0 ? <p className="pb-1 text-[14px] text-ink/75" data-portfolio-empty="video-editor">No links yet</p> : null}
      <ul className="divide-y divide-ink/10" data-video-links="">
        {rows.map((l, i) => {
          const p = l ? parseVideoLink(l) : null;
          const isOpen = editing === i;
          return (
            <li key={`${i}-${l}`} ref={isOpen ? editHead : undefined} data-video-link={i}>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { intendEdit(); setEditing((cur) => (cur === i ? null : i)); }} aria-expanded={isOpen} className="sn-press flex min-h-[60px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
                  <Link2 aria-hidden className="h-4 w-4 shrink-0 text-ink/55" strokeWidth={2} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium text-ink" data-video-title="">{l ? videoRowName(l, titles) : 'New video link'}</span>
                    <span className="block truncate text-[13px] text-ink/60">{l ? shortLink(l) : 'Paste the link'}</span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!p}
                  onClick={() => (p?.kind === 'iframe' ? setPlaying(l) : p ? window.open(p.originalUrl, '_blank', 'noopener,noreferrer') : null)}
                  aria-label={p ? `Play ${p.label} video` : 'Play — paste a link first'}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-[color:var(--m-paper)] disabled:opacity-30"
                  data-video-play=""
                >
                  <Play aria-hidden className="h-4 w-4 fill-current" strokeWidth={0} />
                </button>
              </div>
              {/* Opens IN PLACE with the house rise (`.sn-rise`; the global reduced-motion rule stills it). Drawn only while open. */}
              {isOpen ? (
                <div className="sn-rise space-y-2 pb-3" data-video-edit="">
                  <FormRows data="video-link">
                    <TypedRow
                      name="Link"
                      value={l}
                      empty="Paste the link"
                      placeholder="youtube.com/… or vimeo.com/…"
                      inputMode="url"
                      autoCapitalize="off"
                      maxLength={500}
                      openNow={!l}
                      check={(t) => (t.trim() && !parseVideoLink(t.trim()) ? 'That doesn’t look like a video link.' : null)}
                      onKeep={(t) => keep(i, t)}
                      data="video-link-url"
                    />
                    {titles && i < links.length ? (
                      <TypedRow
                        name="Title"
                        value={titles[l] ?? ''}
                        empty="Add a title"
                        placeholder="Ana & Ben · same-day edit"
                        maxLength={VIDEO_TITLE_MAX}
                        onKeep={(t) => keepTitle(i, t)}
                        data="video-link-title"
                      />
                    ) : null}
                  </FormRows>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => remove(i)}
                    className="min-h-11 w-full rounded-full text-[14px] font-medium text-[color:rgb(var(--color-danger))]"
                    data-video-remove=""
                  >
                    {i < links.length ? 'Remove this link' : 'Cancel'}
                  </button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {links.length < MAX_LINKS ? (
        <button
          type="button"
          onClick={() => { intendEdit(); setEditing(links.length); }}
          className="mt-3 flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-ink/20 px-3 py-3.5 text-left"
          data-video-add=""
        >
          <span aria-hidden className="grid h-10 w-10 flex-none place-items-center rounded-full border-[1.5px] border-[color:var(--m-orange-2)] text-[color:var(--m-orange-2)]">
            <Plus className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block text-[16px] font-semibold text-ink">{links.length === 0 ? 'Add a link' : 'Add another link'}</b>
            <small className="block text-[12.5px] text-ink/60">YouTube, Vimeo, Facebook, Instagram or TikTok video</small>
          </span>
          <ChevronRight aria-hidden className="h-4 w-4 text-ink/40" strokeWidth={2} />
        </button>
      ) : (
        <p className="pt-3 text-[12.5px] text-ink/60">Up to {formatCount(MAX_LINKS)} video links.</p>
      )}

      <Sheet open={playing !== null} onClose={() => setPlaying(null)} labelledById={playerTitle} rise>
        <div className="space-y-3 px-4 pb-6 pt-2" data-video-player="">
          <h2 id={playerTitle} className="text-[15px] font-semibold text-ink">
            {playName}
          </h2>
          {play?.embedUrl ? (
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              <iframe src={play.embedUrl} title={playName} className="h-full w-full" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            </div>
          ) : null}
          <p className="text-center text-[12.5px] text-ink/60">{playing ? shortLink(playing) : ''} · plays here, in place</p>
        </div>
      </Sheet>
    </section>
  );
}
