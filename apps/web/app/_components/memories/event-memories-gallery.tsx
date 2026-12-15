'use client';

/**
 * event-memories-gallery.tsx — THIS EVENT'S MEMORIES: the event bar's fifth tab (owner 2026-10-23, "Yes", on
 * `prototypes/event_bar_memories_tab_2026-10-23.html` frames 3–4, which copy the gallery of
 * `prototypes/papic_controller_one_page_2026-10-23.html` — "Gallery, revised").
 *
 *   · NO FRAME, EDGE TO EDGE (owner: *"gallery shouldn't be inside a frame. maximize width"*): square tiles with
 *     1.5 px gaps; the house gutter only where words sit.
 *   · THE COLUMNS FOLLOW THE ZOOM, LIKE APPLE PHOTOS: phone 3 ↔ 5 ↔ 7 ↔ 1 by pinch, desktop 6 · 9 · 12 · 16 with
 *     − / + (and a trackpad pinch) — ONE step per gesture (`use-grid-pinch.ts`), remembered on this device.
 *   · TOP ROW: Albums ▾ (All · Papic · Challenges · Event Hub · Suppliers · Your uploads — `lib/event-memories.ts`)
 *     · Chapter ▾ (Memories by chapter, owner 2026-11-01: "All chapters", ONLY the chapters this viewer may see — the
 *     server's list — and Unsorted; `lib/memories-chapters.ts`) · the album's count · "Needs a look N" (the filter, lit
 *     when on) · ⚙ Gallery settings (a sheet).
 *   · CHALLENGES: grouped by challenge in the board's order, each headed "title · count"; a supplier's challenge
 *     names its supplier in the ⓘ. In All, a challenge frame wears a small tag.
 *   · A TAP opens the photo itself in the shared viewer template (`MemoriesPhotoViewer` → `PhotoViewer`, owner
 *     2026-10-30: "like how we open inspiration photos but with the buttons for memories") — Share · Tag · Add to
 *     Chapter · Hide · Delete, each only for whom it was already theirs; Report and Stop this guest shooting in its ⋯;
 *     ‹ › and a swipe walk the photos in the order the grid draws them. An Event Hub file is shown and shared, never
 *     managed here ("Used on your Event Hub").
 *   · THE TOP OF THE PAGE (owner 2026-11-20, "memories approved" — `prototypes/memories_redesign_2026-11-20/`; hosts
 *     only): PAPIC FIRST (`papic`, the one card), then THE KEEPSAKE ROW (Magazine · Recap · Flash · Thank You —
 *     `keepsakes`, `memories-keepsake-row.tsx`), then the top row above the photos it filters, then the grid. Until
 *     20 Nov the top row led and Papic sat under the keepsakes. 🔒 `memories-papic-is-on-top.test.ts`.
 *   · ＋ THE PAPIC BLOCK'S "Add photos" opens the phone's picker in the same tap (`memories-add-photos.tsx`): the files
 *     it picks are handed to the ONE uploader in the ONE Add photos sheet — never a second uploader.
 *   · THE THUMB ROW: the shared `ThumbRow` — "Search memories" (who took it, the challenge, the Hub's place). ONE WAY TO
 *     ADD (walkthrough 5 § 2c, owner 1 Dec 2026): the grid's Add cell is gone and the row's ＋ shows only where the page
 *     draws no Papic block (`rowAdds`); either press calls `openAdding` and opens the ONE Add photos sheet below.
 *   · ✋ LONG-PRESS SELECT (owner 3 Dec 2026, "Approve all" on `prototypes/long_press_select_2026-12-03/`): hold a photo
 *     about half a second, or press Select (desktop) / ⚙ Select photos, and the top row becomes "N selected · Cancel",
 *     the thumb row becomes the bar: Save · Tag · Chapter · Hide · Delete, each only for whom it is already theirs on
 *     one photo, each counting the photos it really changes. The grid is the ONE shared grid (`memories-grid.tsx`) and
 *     the machine the ONE hook (`use-photo-select.ts`) the Library wall and the supplier Portfolio use too.
 *
 * The page's own tokens throughout (light and the app's dark). A refused read says so, never an empty gallery.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterPageArrives } from '@/lib/page-arrival';
import { CheckSquare, EyeOff, FolderPlus, Play, Plus, Share, Tag, Trash2, type LucideIcon } from 'lucide-react';
import { ThumbRow } from '@/components/thumb-row';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { SwitchTrack } from '@/app/_components/switch-track';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { MemoriesPhotoViewer } from './memories-photo-viewer';
import { albumDays } from '@/lib/memories-days';
import { ALL_CHAPTERS, chapterFilterOptions, inChapterFilter, validFilter, type MemoriesChapter as ChapterOption } from '@/lib/memories-chapters';
import type { PhotoTagState } from '@/lib/memories-photo-tags';
import {
  MEMORIES_ALBUMS,
  albumCountWords,
  challengeGroups,
  inAlbum,
  isMemoriesAlbum,
  needsALook,
  type MemoriesAlbumKey,
  type MemoriesChallenge,
  type MemoriesItem,
} from '@/lib/event-memories';
import { formatCount } from '@/lib/format-number';
import { GridTile, GridZoomButtons, MEMORIES_GRID_CLASS, MemoriesGridFrame, MomentHead, readLocal, useGridZoom, writeLocal } from './memories-grid';
import { usePhotoSelect, type SelectTileProps } from './use-photo-select';
import { SelectBar, SelectRow, SelectToastHost, saveManyOriginals, saveManyWords, type BarAction, type SelectToast } from './photo-select-bar';
import { BulkChapterSheet, BulkDeleteSheet, BulkTagSheet } from './memories-select-sheets';
import { bulkSaveSource, memoriesBulkPlan, memoriesLeftLine, photoRefsOf, type BulkWho, type MemoriesBulkKey } from '@/lib/memories-select';
import { saveInPlace } from '@/app/_actions/save-in-place';
import type { StayResult } from '@/lib/save-in-place';
import { MemoriesAddPhotosContext, type MemoriesAddPhotos } from './memories-add-photos';

/** "Follow the moments in order" — a way of LOOKING, remembered on this device like the zoom (no shared state). */
const MOMENTS_KEY = 'sn-memories-moments';
const ALBUM_KEY = 'sn-memories-album';
/** The picked chapter — per event (a chapter id means nothing on another event), remembered on this device. */
const CHAPTER_KEY = 'sn-memories-chapter:';

export type MemoriesChapter = { key: string; label: string; time: string | null; photoIds: string[] };
export type MemoriesSupplier = { vendorProfileId: string; vendorRowId: string; name: string; hidden: boolean };

export function EventMemoriesGallery({
  eventId,
  items,
  host,
  challenges = [],
  chapters = null,
  programByDay = {},
  chapterList = [],
  totals,
  cappedLine,
  emptyLine,
  unreadable,
  refusedParts = [],
  timeZone,
  settings = null,
  addPhotos = null,
  addPicksAtOnce = false,
  rowAdds = false,
  keepsakes = null,
  papic = null,
  blockedGuests = [],
  suppliers = [],
  canTag = false,
  tagFixture = null,
}: {
  eventId: string;
  items: MemoriesItem[];
  /** The couple — the albums' moderation, ⚙ and + Add photos are theirs. */
  host: boolean;
  challenges?: MemoriesChallenge[];
  /** The day's moments, from the run of show — null when there is no schedule to follow. */
  chapters?: MemoriesChapter[] | null;
  /** 📅 The run of show's name for each day (`programDayLabels`) — the album's day sections say "13 Dec · Bridal shower". */
  programByDay?: Record<string, string>;
  /** 📸 The event's chapters as the SERVER answered for this viewer (`papic_memories_chapters`) — only what they may see
   *  is `listed`; the dropdown never offers anything else. */
  chapterList?: ChapterOption[];
  /** Measured counts beyond what the page holds (`All`, `Papic`) — null when not measured. */
  totals: { all: number | null; papic: number | null };
  cappedLine: string | null;
  emptyLine: string;
  /** The photo read was refused — say so, never "nothing yet". */
  unreadable: boolean;
  /** Albums whose own read was refused ('hub' · 'challenges') — said in that album, not as an empty one. */
  refusedParts?: MemoriesAlbumKey[];
  timeZone: string | null;
  /** ⚙ Gallery settings — the shipped controls, drawn by the server (Who sees what · Photo wall · Drive · Keep full-res);
   *  for the event's coordinator, Who sees what alone (owner 2026-10-30). Non-null opens the ⚙ even when `host` is false. */
  settings?: ReactNode;
  /** + Add photos — the shipped uploader (or its "Turn this on"), drawn by the server. Null = no door. */
  addPhotos?: ReactNode;
  /** ＋ The Papic block's "Add photos" opens the phone's picker in the same tap — true where `addPhotos` is the uploader
   *  (adding by hand is open); false where it is the turn-on choice, which the press then opens in the one sheet. */
  addPicksAtOnce?: boolean;
  /**
   * ＋ ONE WAY TO ADD (walkthrough 5 § 2c, owner 1 Dec 2026 "Build all"): the Papic block's "Add photos" is the page's
   * one add door — the grid's Add cell and the thumb row's floating ＋ are gone. The thumb row keeps its ＋ only where the
   * page draws NO Papic block (the store app without Apple's shop), so a host is never left with no way to add.
   */
  rowAdds?: boolean;
  /** The keepsake row (Magazine · Recap · Flash · Thank You), drawn by the server — the host's. */
  keepsakes?: ReactNode;
  /** 📷 The ONE Papic card (THE ONE BUILD, owner 8 Nov 2026: Papic moved into Memories), drawn by the server — the
   *  host's, FIRST on the page since 20 Nov (above the keepsakes and the top row). Null = not drawn for this viewer. */
  papic?: ReactNode;
  blockedGuests?: string[];
  suppliers?: MemoriesSupplier[];
  /** Tag in the viewer — the server's `memoriesManagerRole` answer (hosts + the coordinator); re-checked on every write. */
  canTag?: boolean;
  /** /dev lab only — the Tag list on fixture names. */
  tagFixture?: PhotoTagState | null;
}) {
  const zoom = useGridZoom();
  const { scale, cols, dense } = zoom;
  /** The open photo, by id — so a hide or a delete that lands while it is open keeps the viewer on its place. */
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [album, setAlbumState] = useState<MemoriesAlbumKey>('all');
  const [chapterPick, setChapterPickState] = useState<string>(ALL_CHAPTERS);
  const [needsLook, setNeedsLook] = useState(false);
  const [moments, setMomentsState] = useState(false);
  const [gearOpen, setGearOpen] = useState(false);
  /* ＋ THE ONE ADD-PHOTOS HANDLER — the Papic block's turn-on press and (with no Papic block) the thumb row's ＋ call it,
     and both open the one sheet (`the-keepsakes-are-a-row.test.ts`). */
  const [adding, setAdding] = useState(false);
  const openAdding = useCallback(() => setAdding(true), []);
  /* ＋ THE PAPIC BLOCK'S PRESS — the picker in the same tap; what it picks waits here for the one uploader to take. */
  const pickInput = useRef<HTMLInputElement>(null);
  const handedRef = useRef<File[] | null>(null);
  const [handedFiles, setHandedFiles] = useState<File[] | null>(null);
  const addBridge = useMemo<MemoriesAddPhotos>(
    () => ({
      pickNow: () => {
        if (addPicksAtOnce && pickInput.current) pickInput.current.click();
        else openAdding();
      },
      handed: {
        files: handedFiles,
        take: () => {
          const files = handedRef.current;
          handedRef.current = null;
          return files;
        },
      },
    }),
    [addPicksAtOnce, openAdding, handedFiles],
  );

  useEffect(() => {
    const a = readLocal(ALBUM_KEY);
    if (isMemoriesAlbum(a)) setAlbumState(a);
    setMomentsState(readLocal(MOMENTS_KEY) === '1');
    setChapterPickState(readLocal(CHAPTER_KEY + eventId) ?? ALL_CHAPTERS);
  }, [eventId]);
  const setChapterPick = (k: string) => {
    setChapterPickState(k);
    writeLocal(CHAPTER_KEY + eventId, k);
  };
  const setAlbum = (a: MemoriesAlbumKey) => {
    setAlbumState(a);
    writeLocal(ALBUM_KEY, a);
  };
  const setMoments = (on: boolean) => {
    setMomentsState(on);
    writeLocal(MOMENTS_KEY, on ? '1' : '0');
  };

  const challengeById = useMemo(() => new Map(challenges.map((c) => [c.id, c])), [challenges]);
  const challengeOf = (it: MemoriesItem) => (it.challengeId ? challengeById.get(it.challengeId) ?? null : null);

  // 🔽 CHAPTER ▾ — only the chapters the server listed for this viewer, plus Unsorted (`chapterFilterOptions`). A
  // remembered chapter that is no longer offered falls back to All chapters, never to an empty grid.
  const chapterOptions = useMemo(() => chapterFilterOptions(chapterList, items), [chapterList, items]);
  const chapter = validFilter(chapterPick, chapterOptions);
  const inThisAlbum = useMemo(
    () => items.filter((it) => inAlbum({ source: it.memSource, challengeId: it.challengeId }, album) && inChapterFilter(it, chapter)),
    [items, album, chapter],
  );
  const needsCount = host ? inThisAlbum.filter(needsALook).length : 0;
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase();
    return inThisAlbum.filter((it) => {
      if (needsLook && !needsALook(it)) return false;
      if (!words) return true;
      const hay = [it.capturedBy, it.hubUse, it.challengeId ? challengeById.get(it.challengeId)?.title : null]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(words);
    });
  }, [inThisAlbum, needsLook, q, challengeById]);

  // The count is the album's: measured where it can be (All · Papic), what the page holds otherwise.
  const albumRefused = refusedParts.includes(album);
  const countN =
    chapter !== ALL_CHAPTERS
      ? inThisAlbum.length
      : album === 'all' && totals.all !== null
        ? totals.all
        : album === 'papic' && totals.papic !== null
          ? totals.papic
          : inThisAlbum.length;
  const countLine = unreadable || albumRefused ? null : albumCountWords(countN, album, formatCount);

  // ── WHAT THE GRID DRAWS, in its order — worked out first, so the select machine runs over the same order ──────
  const refused = unreadable || albumRefused;
  const challengeList = !refused && shown.length > 0 && album === 'challenges' ? challengeGroups(shown, challenges) : null;
  const momentList = (() => {
    if (refused || shown.length === 0 || challengeList) return null;
    if (!(moments && chapters && chapters.length > 1 && !needsLook && (album === 'all' || album === 'papic'))) return null;
    const byId = new Map(shown.map((it) => [it.id, it]));
    const used = new Set<string>();
    const groups = chapters.flatMap((c) => {
      const list = c.photoIds.map((id) => byId.get(id)).filter((x): x is MemoriesItem => Boolean(x));
      list.forEach((x) => used.add(x.id));
      return list.length ? [{ c, list }] : [];
    });
    return { groups, rest: shown.filter((it) => !used.has(it.id)) };
  })();
  /* 📅 THE ONE ALBUM, BY DAY (owner 13 Dec 2026: *"Can we still detect the dates, so they are albumed together?"*). Every
     photo under the day it was TAKEN, earliest day first, so preparations and older photos come before the event day
     (`albumDays`, the one reader). An Event Hub file is not a photo of a day: it keeps its own section at the end. */
  const dayList = (() => {
    if (refused || shown.length === 0 || challengeList || momentList) return null;
    const hubFiles = shown.filter((it) => it.memSource === 'hub');
    const days = albumDays(
      shown.filter((it) => it.memSource !== 'hub'),
      (it) => it.takenAt ?? it.capturedAt,
      { programByDay, nowMs: Date.now(), tz: timeZone ?? undefined },
    );
    return { days, hubFiles };
  })();
  const viewOrder: MemoriesItem[] = challengeList
    ? challengeList.flatMap((g) => g.items)
    : momentList
      ? [...momentList.groups.flatMap((g) => g.list), ...momentList.rest]
      : dayList
        ? [...dayList.days.flatMap((d) => d.items), ...dayList.hubFiles]
        : refused
          ? []
          : shown;

  // ✋ SELECT — one machine over the order the grid draws; a photo still processing has nothing to pick.
  const pickable = viewOrder.filter((it) => Boolean(it.url ?? it.largeUrl));
  const orderKey = pickable.map((it) => it.id).join('|');
  const selectOrder = useMemo(() => (orderKey ? orderKey.split('|') : []), [orderKey]);
  const select = usePhotoSelect(selectOrder);
  const byIdAll = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);
  const pickedItems = select.picked.map((id) => byIdAll.get(id)).filter((x): x is MemoriesItem => Boolean(x));
  const supplierById = useMemo(() => new Map(suppliers.map((s) => [s.vendorProfileId, s.name])), [suppliers]);
  const who: BulkWho = { host, canTag, chapterList, supplierName: (id) => (id ? supplierById.get(id) ?? null : null) };
  const plan = select.on ? memoriesBulkPlan(pickedItems, who) : null;
  const [sheet, setSheet] = useState<MemoriesBulkKey | null>(null);
  const [busy, setBusy] = useState<MemoriesBulkKey | null>(null);
  /** 🔁 The delete in flight, read at the press itself: `busy` disables Continue only after the next render, so three
   *  quick taps sent three deletes (live, 2 Dec 2026: RAGE_TAP "Continue" on Memories, then `DB ZERO ROW · DELETE
   *  papic_photos` two seconds later). */
  const deleting = useRef(false);
  const [toast, setToast] = useState<SelectToast | null>(null);
  const say = (t: Omit<SelectToast, 'id'>) => setToast({ ...t, id: Date.now() });
  const canOf = (key: MemoriesBulkKey) => plan?.actions.find((a) => a.key === key)?.can ?? [];

  /** 💾 SAVE (answer 1): the ORIGINALS — one share sheet on a phone, one zip on a computer. */
  const saveFiles = async (had: File[] | null = null) => {
    const list = canOf('save');
    const sources = list.map((it) => bulkSaveSource(it, who)).filter((x): x is NonNullable<typeof x> => Boolean(x));
    setBusy('save');
    const r = await saveManyOriginals(sources, `setnayan-memories-${formatCount(sources.length)}.zip`, had);
    setBusy(null);
    const w = saveManyWords(r.result, r.files.length, r.missed);
    say({ ...w, ...(r.result === 'expired' ? { action: { label: 'Save', onPress: () => void saveFiles(r.files) } } : {}), ...(w.tone === 'bad' ? { retry: () => void saveFiles() } : {}) });
    if (r.result === 'shared' || r.result === 'zipped') select.done();
  };

  /** 🙈 HIDE (answer 4): at once, with Undo — each table's own action, every photo bound to THIS event on the server. */
  const hideMany = async (list: MemoriesItem[], hide: boolean): Promise<{ done: number; asked: number; error: string | null }> => {
    const seat = list.filter((it) => it.table === 'papic_photos').map((it) => it.id);
    const caps = list.filter((it) => it.table === 'papic_guest_captures').map((it) => it.id);
    // Through the ONE stay door (`saveInPlace`): the limited-helper gate, then the shipped action, its answer handed back.
    const run = (ids: string[], key: string, door: 'memories.setSeatPhotoHidden' | 'memories.setCaptureHidden'): Promise<StayResult> | null => {
      if (ids.length === 0) return null;
      const fd = new FormData();
      fd.set('event_id', eventId);
      fd.set('back', 'select');
      fd.set('hide', hide ? '1' : '0');
      ids.forEach((id) => fd.append(key, id));
      return saveInPlace(door, fd).catch(() => ({ ok: false as const, error: 'We couldn’t reach Setnayan — nothing changed.' }));
    };
    const answers = (await Promise.all([run(seat, 'photo_id', 'memories.setSeatPhotoHidden'), run(caps, 'capture_id', 'memories.setCaptureHidden')])).filter(
      (x): x is StayResult => x !== null,
    );
    const done = answers.reduce((n, a) => n + (a.ok ? (a.picked?.done.length ?? 0) : 0), 0);
    const error = answers.find((a): a is { ok: false; error: string } => !a.ok)?.error ?? null;
    return { done, asked: list.length, error };
  };
  const hidePicked = async () => {
    const list = canOf('hide');
    const left = pickedItems.length - list.length;
    setBusy('hide');
    const r = await hideMany(list, true);
    setBusy(null);
    if (r.done === 0) {
      say({ text: r.error ?? 'We couldn’t hide those photos — nothing changed.', tone: 'bad', retry: () => void hidePicked() });
      return;
    }
    select.done();
    const parts = [`${formatCount(r.done)} hidden`];
    if (left) parts.push(`${formatCount(left)} left alone`);
    if (r.done < r.asked) parts.push(`${formatCount(r.asked - r.done)} couldn’t be hidden`);
    say({
      text: parts.join(' · '),
      tone: r.done < r.asked ? 'note' : 'ok',
      action: {
        label: 'Undo',
        onPress: async () => {
          const u = await hideMany(list, false);
          say(u.done === u.asked ? { text: `${formatCount(u.done)} shown again`, tone: 'ok' } : { text: u.error ?? `${formatCount(u.asked - u.done)} couldn’t be shown again`, tone: 'bad' });
        },
      },
    });
  };

  /** 🗑 DELETE (answer 4): asked once, with the count; every copy goes, each photo checked against THIS event. */
  const deletePicked = async () => {
    if (deleting.current) return;
    deleting.current = true;
    const list = canOf('delete');
    const left = pickedItems.length - list.length;
    setBusy('delete');
    const fd = new FormData();
    fd.set('event_id', eventId);
    fd.set('back', 'select');
    list.forEach((it) => fd.append('pick', `${it.table}:${it.id}`));
    const r: StayResult = await saveInPlace('memories.deletePhotoForever', fd).catch(() => ({ ok: false as const, error: 'We couldn’t reach Setnayan — nothing was deleted.' }));
    deleting.current = false;
    setBusy(null);
    setSheet(null);
    const gone = r.ok ? r.picked?.done.length ?? 0 : 0;
    if (!r.ok || gone === 0) {
      say({ text: r.ok ? 'We couldn’t delete those photos — nothing was deleted.' : r.error, tone: 'bad', retry: () => setSheet('delete') });
      return;
    }
    select.done();
    const kept = left + (list.length - gone);
    const parts = [`${formatCount(gone)} deleted`];
    if (kept) parts.push(`${formatCount(kept)} kept`);
    say({ text: parts.join(' · '), tone: r.picked?.failed ? 'note' : 'ok' });
  };

  const BAR_ICON: Record<MemoriesBulkKey, LucideIcon> = { save: Share, tag: Tag, chapter: FolderPlus, hide: EyeOff, delete: Trash2 };
  const barActions: BarAction[] = (plan?.actions ?? []).map((a) => ({
    key: a.key,
    label: a.label,
    icon: BAR_ICON[a.key],
    can: a.can.length,
    total: a.total,
    busy: busy === a.key,
    onPress: () => {
      if (busy) return;
      if (a.key === 'save') void saveFiles();
      else if (a.key === 'hide') void hidePicked();
      else setSheet(a.key);
    },
  }));

  const tile = (it: MemoriesItem, tagged: boolean) => (
    <Tile
      key={it.id}
      item={it}
      dense={dense}
      large={cols === 1}
      roomy={cols <= 3}
      challengeTag={tagged && it.challengeId ? challengeOf(it)?.title ?? null : null}
      onOpen={() => setViewingId(it.id)}
      sel={select.tile(it.id, () => setViewingId(it.id))}
      picked={select.on && select.has(it.id)}
      holding={select.holding === it.id}
    />
  );
  const gridClass = MEMORIES_GRID_CLASS;

  let body: ReactNode;
  if (refused) {
    body = (
      <p role="status" className="px-4 py-10 text-center text-[14px] text-ink/65" data-memories-unreadable="">
        We couldn’t load your photos just now. Nothing has changed — refresh to see them.
      </p>
    );
  } else if (shown.length === 0) {
    body = (
      <>
        <p className="px-4 py-10 text-center text-[14px] text-ink/60" data-memories-empty="">
          {q.trim()
            ? `Nothing here matches “${q.trim()}”.`
            : needsLook
              ? 'Nothing needs a look.'
              : chapter !== ALL_CHAPTERS
                ? 'Nothing for you in this chapter yet.'
                : album === 'all'
                  ? emptyLine
                  : 'Nothing in this album yet.'}
        </p>
      </>
    );
  } else if (challengeList) {
    body = challengeList.map(({ challenge, items: list }) => (
      <section key={challenge.id} data-memories-challenge={challenge.id}>
        <MomentHead
          label={`${challenge.title} · ${formatCount(list.length)}`}
          tip={challenge.supplier ? `Added by ${challenge.supplier}, a supplier you booked.` : null}
        />
        <div className={gridClass}>{list.map((it) => tile(it, false))}</div>
      </section>
    ));
  } else if (momentList) {
    const { groups, rest } = momentList;
    body = (
      <>
        {groups.map(({ c, list }) => (
          <section key={c.key} data-memories-moment={c.key}>
            <MomentHead label={c.label} time={c.time} />
            <div className={gridClass}>
              {list.map((it) => tile(it, album === 'all'))}
            </div>
          </section>
        ))}
        {rest.length ? (
          <section data-memories-moment="rest">
            <MomentHead label="More" />
            <div className={gridClass}>{rest.map((it) => tile(it, album === 'all'))}</div>
          </section>
        ) : null}
      </>
    );
  } else if (dayList) {
    const { days, hubFiles } = dayList;
    body = (
      <>
        {days.map((d) => (
          <section key={d.dayKey || 'undated'} data-memories-day={d.dayKey || 'undated'}>
            <MomentHead label={d.label} />
            <div className={gridClass}>{d.items.map((it) => tile(it, album === 'all'))}</div>
          </section>
        ))}
        {hubFiles.length ? (
          <section data-memories-day="hub">
            <MomentHead label="Used on your Event Hub" />
            <div className={gridClass}>{hubFiles.map((it) => tile(it, album === 'all'))}</div>
          </section>
        ) : null}
      </>
    );
  } else {
    body = (
      <div className={gridClass}>
        {shown.map((it) => tile(it, album === 'all'))}
      </div>
    );
  }

  // ‹ › walk the photos in the order the grid DRAWS them (grouped by moment or challenge when it is) — openable ones only.
  const order = viewOrder.filter((it) => Boolean(it.viewUrl ?? it.largeUrl ?? it.url));
  const viewingAt = viewingId ? order.findIndex((it) => it.id === viewingId) : -1;
  const albumLabel = MEMORIES_ALBUMS.find((a) => a.key === album)?.label ?? null;

  const albumOptions = MEMORIES_ALBUMS.map((a) => ({ key: a.key, label: a.label }));

  return (
    <MemoriesAddPhotosContext.Provider value={addBridge}>
    <section data-event-memories="" data-memories-columns={cols} data-memories-album={album} className="pb-24">
      <h1 className="sr-only">Memories</h1>

      {/* 📷 PAPIC FIRST (owner 2026-11-20, "memories approved"): the one card, above the keepsakes and the top row. The
          Memories tour's Papic stop lights this slot (`customer_memories_v2` → `memories-papic`). */}
      {host && papic ? <div data-tour="memories-papic">{papic}</div> : null}
      {/* THE KEEPSAKE ROW — under Papic, above the top row (the host's; the server draws it inside its host branch too). */}
      {host ? keepsakes : null}
      {host && addPhotos && addPicksAtOnce ? (
        <input
          ref={pickInput}
          type="file"
          multiple
          accept="image/*,video/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-memories-pick-input=""
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            if (files.length === 0) return;
            handedRef.current = files;
            setHandedFiles(files);
            openAdding();
          }}
        />
      ) : null}

      {/* TOP ROW — Albums ▾ · the count · Needs a look · (Select · − / + on a desktop) · ⚙. In select mode it is
          swapped in place for "N selected · Cancel". */}
      {select.on ? (
        <SelectRow count={select.picked.length} onCancel={select.cancel} />
      ) : (
      <div className="flex min-h-[48px] items-center gap-2 pb-2.5" data-memories-top="" data-first-row="">
        <span data-memories-albums="" data-tour="memories-albums" className="shrink-0">
          <PickMenu label="Albums" value={album} options={albumOptions} onPick={(k) => isMemoriesAlbum(k) && setAlbum(k)} compact />
        </span>
        {chapterOptions.length > 1 ? (
          <span data-memories-chapters="" data-tour="memories-chapters" className="min-w-0 shrink">
            <PickMenu label="Chapter" value={chapter} options={chapterOptions} onPick={setChapterPick} compact dataAttr="data-memories-chapter-pick" />
          </span>
        ) : null}
        {/* 📏 THE FILTER NEVER FALLS OFF THE ROW (QA walk, 15 Dec 2026): the count and "Needs a look" were ONE truncated
            line, so on a phone a three-figure count ("404 photos · Needs a look 3" at 390 px) clipped the whole button into
            the "…" — the host's one door to the held-back photos, gone on the day the gallery fills. With the button drawn,
            the cell is a three-track grid: the count's track is `minmax(0,auto)` (it gives way, and truncates), the dot and
            the button keep their own width — so this cell's minimum IS the button, and the Chapter ▾ beside it (which
            truncates its own label) yields before the button does. Same words, same centred place when there is room.
            🔒 `the-needs-a-look-door-never-truncates.test.ts`. */}
        {(() => {
          const words = unreadable || albumRefused ? 'couldn’t load' : <span className="font-medium text-ink">{countLine}</span>;
          // One size for both shapes of the cell (written once: `lint:type-scale` counts hand-typed sizes).
          const size = 'text-[13px] text-ink/60';
          if (!(host && (needsCount > 0 || needsLook))) {
            return (
              <p className={`min-w-0 flex-1 truncate text-center ${size}`} data-memories-count="">
                {words}
              </p>
            );
          }
          return (
            <p
              className={`grid flex-1 grid-cols-[minmax(0,auto)_auto_auto] items-center justify-center gap-x-1 ${size}`}
              data-memories-count=""
            >
              <span className="truncate" data-memories-count-words="">
                {words}
              </span>
              <span aria-hidden>·</span>
              <button
                type="button"
                aria-pressed={needsLook}
                onClick={() => setNeedsLook((v) => !v)}
                data-memories-needs-look=""
                className={`whitespace-nowrap font-medium text-terracotta ${needsLook ? 'rounded-full bg-terracotta/10 px-2 py-0.5' : 'border-b border-dashed border-terracotta/60'}`}
              >
                Needs a look {formatCount(needsCount)}
              </button>
            </p>
          );
        })()}
        <GridZoomButtons zoom={zoom} onSelect={selectOrder.length ? select.start : null} />
        {host || settings ? (
          // ⚙ THE MENU'S SETTINGS — the shared door (`menu-settings-button.tsx`); Memories was its template. A host's
          // always; the event's coordinator's too when the server drew them the Memories rules (owner 2026-10-30).
          <MenuSettingsButton menu="memories" open={gearOpen} onOpenChange={setGearOpen} tour="memories-settings">
            <div className="divide-y divide-ink/10 px-4 pb-4" data-memories-settings="">
              {/* FOLLOW THE MOMENTS IN ORDER — the owner's word for the gallery grouped by the day's moments. */}
              <button
                type="button"
                role="switch"
                aria-checked={moments}
                onClick={() => setMoments(!moments)}
                disabled={!chapters || chapters.length < 2}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 py-2 text-left disabled:opacity-60"
                data-memories-moments=""
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-medium text-ink">Follow the moments in order</span>
                  <span className="block text-[12.5px] text-ink/60">
                    {!chapters || chapters.length < 2
                      ? 'Needs your schedule'
                      : moments
                        ? 'On · grouped by your schedule'
                        : 'Off · by the day each was taken'}
                  </span>
                </span>
                <SwitchTrack on={moments} />
              </button>
              {/* ✋ SELECT PHOTOS — the phone's other door into select mode (answer 5), besides the hold. */}
              {selectOrder.length ? (
                <button
                  type="button"
                  onClick={() => {
                    setGearOpen(false);
                    select.start();
                  }}
                  className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left"
                  data-memories-select-start=""
                >
                  <CheckSquare aria-hidden className="h-5 w-5 flex-none text-ink/60" strokeWidth={1.9} />
                  <span className="block text-sn-lg font-medium text-ink">Select photos</span>
                </button>
              ) : null}
              {settings}
            </div>
          </MenuSettingsButton>
        ) : null}
      </div>
      )}
      {needsLook ? (
        <p className="pb-1.5 text-[13px] text-ink/60">Only photos to review — screened or reported. Tap one to approve, hide, report or stop that guest shooting.</p>
      ) : null}

      {/* EDGE TO EDGE: the grid cancels the event layout's gutter (px-4 · sm:px-6 · lg:px-8). One wrapper carries the
          zoom (`--mem-cols`) so every group under it — moments, challenges — scales and snaps as one. */}
      {/* 📌 `data-search-results`: where a search's results draw (or "Nothing here matches") — pinned under the chrome
          (lib/search-pin.ts). */}
      <MemoriesGridFrame zoom={zoom} data-memories-grid="" data-search-results="" data-tour="memories-grid">
        {body}
      </MemoriesGridFrame>

      {/* 🧹 F-W2-34 (walk 14 Nov): no gesture manual and no "remembered on this device" under the grid — the
          pinch and the +/− just work. Only the line that says something about THESE photos stays.
          📷 N5 (walkthrough 29 Nov): and no camera line here — it was a second reader of the window ("cameras open
          now") under the Papic block's own gate line ("cameras open Sat 12 Dec"), and it sat under the search row.
          Where the cameras are is said ONCE, by the Papic block (`papicGuestCamerasLines`). */}
      {cappedLine ? (
        <p className="pt-1 text-[12px] text-ink/55" data-memories-capped="">
          {cappedLine}
        </p>
      ) : null}

      {/* The row steps aside while a sheet is up — the sheet owns the thumb zone then. */}
      <MemoriesThumbRow
        q={q}
        onSearch={setQ}
        addPhotos={host ? addPhotos : null}
        rowAdds={rowAdds}
        adding={adding}
        onAdd={openAdding}
        onAddClose={() => setAdding(false)}
        away={Boolean(viewingId || gearOpen || select.on)}
      />

      {/* ✋ THE BAR takes the thumb row's seat while select mode is on; a sheet it opens owns the thumb zone. */}
      {select.on && plan ? <SelectBar actions={barActions} why={plan.why} away={sheet !== null} /> : null}
      {select.on && sheet === 'tag' ? (
        <BulkTagSheet
          eventId={eventId}
          photos={photoRefsOf(canOf('tag'))}
          skipped={memoriesLeftLine(pickedItems, canOf('tag'), who, 'skipped')}
          onClose={() => setSheet(null)}
          onSaid={(text, bad) => say({ text, tone: bad ? 'bad' : 'ok' })}
          fixture={
            tagFixture
              ? {
                  photos: canOf('tag').length,
                  // /dev lab only: the fixture's people spread over the picked photos, so "on 1 of 2" can be seen.
                  people: tagFixture.tagged.map((p, i) => ({ ...p, on: i === 0 ? canOf('tag').length : 1 })),
                  guests: tagFixture.guests,
                  saidNotMe: Object.fromEntries(tagFixture.saidNotMe.map((id) => [id, 1])),
                  complete: tagFixture.complete,
                }
              : null
          }
        />
      ) : null}
      {select.on && sheet === 'chapter' ? (
        <BulkChapterSheet
          eventId={eventId}
          photos={photoRefsOf(canOf('chapter'))}
          chapters={chapterList}
          skipped={memoriesLeftLine(pickedItems, canOf('chapter'), who, 'skipped')}
          onClose={() => setSheet(null)}
          onSaid={(text, bad) => {
            say({ text, tone: bad ? 'bad' : 'ok' });
            if (!bad) select.done();
          }}
        />
      ) : null}
      {select.on && sheet === 'delete' ? (
        <BulkDeleteSheet
          count={canOf('delete').length}
          stays={memoriesLeftLine(pickedItems, canOf('delete'), who, 'stay')}
          pending={busy === 'delete'}
          onContinue={() => void deletePicked()}
          onKeep={() => setSheet(null)}
        />
      ) : null}
      <SelectToastHost toast={toast} onGone={() => setToast(null)} />

      {viewingAt >= 0 ? (
        <MemoriesPhotoViewer
          eventId={eventId}
          items={order}
          at={viewingAt}
          onMove={(to) => setViewingId(order[to]?.id ?? null)}
          onClose={() => setViewingId(null)}
          host={host}
          canTag={canTag}
          chapterList={chapterList}
          album={albumLabel}
          challengeOf={challengeOf}
          blockedGuests={blockedGuests}
          suppliers={suppliers}
          timeZone={timeZone}
          tagFixture={tagFixture}
        />
      ) : null}

    </section>
    </MemoriesAddPhotosContext.Provider>
  );
}

function Tile({
  item,
  dense,
  large,
  roomy,
  challengeTag,
  onOpen,
  sel,
  picked,
  holding,
}: {
  item: MemoriesItem;
  dense: boolean;
  large: boolean;
  roomy: boolean;
  challengeTag: string | null;
  onOpen: () => void;
  /** The select machine's props for this tile (`use-photo-select.ts`) — only a tile with a picture takes them. */
  sel: SelectTileProps;
  picked: boolean;
  holding: boolean;
}) {
  const who = item.memSource === 'hub' ? item.hubUse : item.capturedBy ?? null;
  const src = large ? (item.largeUrl ?? item.url) : item.url;
  const screened = item.look === 'screened';
  const mark =
    item.memSource === 'hub'
      ? { text: 'Event Hub', cls: 'bg-[rgba(184,150,62,0.92)] text-[#17160F]' }
      : screened
        ? { text: 'Screened', cls: 'bg-[rgba(229,121,78,0.9)] text-white' }
        : item.look === 'reported'
          ? { text: 'Reported', cls: 'bg-black/55 text-white' }
          : item.look === 'hidden'
            ? { text: 'Hidden', cls: 'bg-black/55 text-white' }
            : challengeTag
              ? { text: 'Challenge', cls: 'bg-black/55 text-white' }
              : null;
  const label =
    item.memSource === 'hub'
      ? `${item.hubUse ?? 'A file'} — used on your Event Hub`
      : `${item.kind === 'clip' ? 'Clip' : 'Photo'}${who ? ` from ${who}` : ''}${challengeTag ? ` — challenge: ${challengeTag}` : ''}`;
  return (
    <GridTile
      src={src}
      label={src ? label : `${label} · processing`}
      onOpen={src ? onOpen : null}
      sel={src ? sel : undefined}
      picked={picked}
      holding={holding}
      dense={dense}
      dim={item.look === 'hidden'}
      blur={screened}
      data={{ 'data-memories-tile': '', 'data-memories-look': item.look }}
    >
      {/* 🗜 The small copy — the tile copy only one-across, where 320 px falls apart. Never an original. */}
      {src ? null : (
        // No compressed copy yet — the original is never shown in its place, and a blank square reads as broken.
        <span
          data-tile-processing=""
          className={`absolute inset-0 flex items-center justify-center text-center text-ink/50 ${dense ? 'text-[0px]' : roomy ? 'text-[11px]' : 'text-[9.5px]'}`}
        >
          Processing
        </span>
      )}
      {mark ? (
        dense ? (
          <span aria-hidden className={`absolute left-[3px] top-[3px] h-2 w-2 rounded-full ${mark.cls}`} />
        ) : (
          <span
            aria-hidden
            data-memories-mark={mark.text}
            className={`absolute left-1 top-1 inline-flex h-4 max-w-[calc(100%-8px)] items-center overflow-hidden whitespace-nowrap rounded-full px-[5px] font-mono text-[8.5px] uppercase tracking-[0.08em] ${mark.cls}`}
          >
            {mark.text}
          </span>
        )
      ) : null}
      {item.kind === 'clip' ? (
        <span
          aria-hidden
          data-tile-clip=""
          className={`absolute inline-flex items-center justify-center rounded-full bg-black/55 text-white ${dense ? 'right-1 top-1 h-3.5 w-3.5' : 'right-1.5 top-1.5 h-[22px] w-[22px]'}`}
        >
          <Play className={dense ? 'h-2 w-2 fill-current' : 'h-3 w-3 fill-current'} strokeWidth={0} />
        </span>
      ) : null}
      {who && !dense ? (
        <span
          aria-hidden
          className={`absolute bottom-[3px] right-1 max-w-[calc(100%-8px)] truncate text-white/90 [text-shadow:0_1px_2px_rgba(0,0,0,0.6)] ${roomy ? 'text-[11px]' : 'text-[9.5px]'}`}
        >
          {who}
        </span>
      ) : null}
    </GridTile>
  );
}

/**
 * 🔼 DRAWN INTO <body> — every sheet this gallery opens (the photo's, ⚙ settings, + Add photos). The event layout's
 * `<main>` (`.sn-vt-page`) carries a `view-transition-name`, which makes it the containing block for `position: fixed`
 * and a stacking context: a Sheet left inside it is placed against the page (under the top bar, running a full screen
 * below that) and layered under the bar. At <body>, `fixed` is the screen and the Sheet's z-50 clears the bar's z-30 —
 * the same pattern as `PapicBuySheet` and the thumb row below. Mounted on the client only (no `document` on the server);
 * the Sheet inside renders on the pass that has its host, so its focus trap binds to a dialog that exists.
 */
function OnBody({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);
  return host ? createPortal(children, host) : null;
}

/**
 * The one thumb row, drawn into <body> (the dashboard's page wrapper captures `position: fixed`), above the dock —
 * the Find row's seat (`find-thumb-row.tsx`). "Search memories" narrows on the device; ＋ Add photos is the one
 * upload door (the shipped uploader, in a sheet).
 */
function MemoriesThumbRow({
  q,
  onSearch,
  addPhotos,
  rowAdds,
  adding,
  onAdd,
  onAddClose,
  away = false,
}: {
  q: string;
  onSearch: (v: string) => void;
  addPhotos: ReactNode;
  /** The row draws its ＋ only where the page has no Papic block (see the gallery's `rowAdds`). */
  rowAdds: boolean;
  /** The ONE Add photos sheet is open — the gallery's state, so the Papic block's press opens the same sheet. */
  adding: boolean;
  /** The ONE handler (`openAdding`) — the ＋ here (when drawn) and the Papic block's press both reach it. */
  onAdd: () => void;
  onAddClose: () => void;
  /** A sheet is up: slide out of the thumb zone. */
  away?: boolean;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [up, setUp] = useState(false);
  const heading = useId();
  useEffect(() => {
    setHost(document.body);
    // Up once the page has arrived (lib/page-arrival.ts), never over a page still entering.
    return afterPageArrives(() => setUp(true));
  }, []);
  if (!host) return null;
  return (
    <>
      {createPortal(
        <div
          data-memories-thumb=""
          data-on={up && !away && !adding ? 'true' : 'false'}
          inert={!up || away || adding}
          className={`pointer-events-none fixed inset-x-0 bottom-[var(--sn-ride-h,var(--sn-bottomdock-h,64px))] z-sn-thumb pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] py-2.5 transition-transform duration-300 ease-out motion-reduce:transition-none tab:bottom-7 tab:left-auto tab:right-[max(1.75rem,var(--sn-safe-r))] tab:w-[min(720px,calc(100vw-128px))] tab:px-0 ${
            up && !away && !adding ? 'translate-y-0' : 'translate-y-[calc(100%_+_32px)]'
          }`}
        >
          <ThumbRow
            name="memories-event"
            field={{
              placeholder: 'Search memories',
              label: 'Search memories — by who took them, a challenge, a place on your Event Hub',
              tour: 'memories-search',
              input: { value: q, onChange: (e) => onSearch(e.target.value), 'data-memories-search': '' },
            }}
            action={addPhotos && rowAdds ? { icon: Plus, label: 'Add photos', onClick: onAdd, testId: 'memories-add-photos', tour: 'memories-add' } : null}
          />
        </div>,
        host,
      )}
      {/* 🔼 INTO <body>, like the row above it (owner 2026-10-25, live: "adding photos on event memories is not fixed" —
          the sheet ran behind the event bar and off the screen). Inside the page, `.sn-vt-page` is the containing block
          for `fixed`, so the sheet started under the top bar, ran a full screen-height from there and sat at the page's
          z-level under the bar. `the-add-photos-sheet-clears-the-bar.test.ts`. */}
      {adding && addPhotos ? (
        <OnBody>
        <Sheet open onClose={onAddClose} labelledById={heading} title="Add photos" wide>
          <h2 id={heading} className="sr-only">
            Add photos
          </h2>
          <div className="px-4 pb-4 pt-3">{addPhotos}</div>
        </Sheet>
        </OnBody>
      ) : null}
    </>
  );
}
