/**
 * lib/memories-select.ts — 📸 WHAT THE SELECT BAR OFFERS, AND HOW MANY EACH BUTTON TAKES (owner 3 Dec 2026, "Approve
 * all" on `prototypes/long_press_select_2026-12-03/` — the Notes tab's "Who gets which button" table). Pure, so
 * `memories-select.test.ts` executes every row.
 *
 * 🔑 THE BAR DRAWS A BUTTON ONLY FOR A PERSON WHO ALREADY HAS IT ON A SINGLE PHOTO — the rules the viewer runs today
 * (`viewerButtons` and `shareSourceOf` in `lib/memories-viewer.ts`, the chapter rules in `lib/memories-chapters.ts`),
 * read here, never re-decided. The server checks every photo again (`photo-tag-actions.ts`, the moderation actions).
 *
 *   EVENT MEMORIES   Save · Tag · Chapter · Hide · Delete
 *                      the couple and co-hosts: all five · the coordinator: Save · Tag · Chapter · a chapter's person:
 *                      Save · Chapter · anyone else: Save
 *   LIBRARY WALL     Save only (owner answer 3)
 *
 * Under each button is how many of the picked photos it will really change ("6 of 8"); ONE line above says why the
 * rest are left alone (`whyLine`).
 */
import { formatCount } from './format-number';
import { canModerate, type MemoriesItem } from './event-memories';
import { canAddFrom, chapterTargets, type MemoriesChapter } from './memories-chapters';
import { isTaggableTable, shareSourceOf, viewerButtons, wallShareSourceOf, type ShareSource } from './memories-viewer';
import { reasonList, tallyReasons, whyLine, type BulkAction, type SkipReason } from './photo-select';
import type { WallItem } from './alaala-wall';

export const MEMORIES_BULK_ORDER = ['save', 'tag', 'chapter', 'hide', 'delete'] as const;
export type MemoriesBulkKey = (typeof MEMORIES_BULK_ORDER)[number];
const LABEL: Record<MemoriesBulkKey, string> = { save: 'Save', tag: 'Tag', chapter: 'Chapter', hide: 'Hide', delete: 'Delete' };

export type BulkWho = {
  /** A host of the event (the couple + every co-host). */
  host: boolean;
  /** Manages the Memories rules (hosts + the coordinator) — the server's `memoriesManagerRole` answer. */
  canTag: boolean;
  /** The chapters as the server answered for this viewer. */
  chapterList: readonly MemoriesChapter[];
  /** A supplier's name for the "from Lumière Studio" reason, by its vendor profile; null = not known. */
  supplierName: (vendorProfileId: string | null) => string | null;
};

/** The file a Save hands over for this photo — the ORIGINAL (`shareSourceOf`), never a screen copy — or null. */
export function bulkSaveSource(item: MemoriesItem, who: Pick<BulkWho, 'host'>): ShareSource | null {
  const held = item.look === 'hidden' || item.look === 'screened';
  // The save route serves a shown, clean photo only (`viewerButtons`' Share rule) — a held one is not saved.
  if (item.kind === 'photo' && item.memSource !== 'hub' && held) return null;
  return shareSourceOf(item, who);
}

/** May this viewer add this photo to a chapter — the viewer's own test (`memories-photo-viewer.tsx`, `chapterWho`). */
function chapterAddable(item: MemoriesItem, who: BulkWho): boolean {
  if (!isTaggableTable(item.table) || item.memSource === 'hub') return false;
  const chapterItem = { table: item.table, chapters: item.chapters ?? null };
  if (!canAddFrom(chapterItem, who.chapterList, who.host)) return false;
  return chapterTargets(chapterItem, who.chapterList).options.some((o) => !o.disabledNote);
}

/** Which bar buttons this person gets at all — the role, before any photo is counted. */
export function memoriesBarKeys(who: Pick<BulkWho, 'host' | 'canTag' | 'chapterList'>): MemoriesBulkKey[] {
  // Chapter only where there is a chapter this person may add to — never a button that can take nothing.
  const chapter = who.chapterList.some((c) => c.mayAdd);
  return MEMORIES_BULK_ORDER.filter((k) =>
    k === 'save' ? true : k === 'tag' ? who.canTag : k === 'chapter' ? chapter : who.host,
  );
}

/** Does this one button act on this one photo? Each answer is the single-photo rule, unchanged. */
export function memoriesBulkTakes(key: MemoriesBulkKey, item: MemoriesItem, who: BulkWho): boolean {
  if (key === 'save') return bulkSaveSource(item, who) !== null;
  if (key === 'chapter') return chapterAddable(item, who);
  if (key === 'hide') {
    // Hide hides a shown Papic file. A screened one's slot is Approve and a hidden one's is Show — one photo at a
    // time, in the viewer; a supplier's Hide is their whole delivery (the shipped switch), never one photo.
    return who.host && canModerate({ source: item.memSource }) && isTaggableTable(item.table) && (item.look === 'ok' || item.look === 'reported');
  }
  const buttons = viewerButtons(item, { host: who.host, canTag: who.canTag });
  return buttons.some((b) => b.key === key && b.enabled);
}

/** Why a picked photo is left alone, in the drawing's words ("1 Event Hub file", "1 from Lumière Studio"). */
export function memoriesSkipReason(item: MemoriesItem, who: BulkWho): SkipReason {
  if (item.memSource === 'hub') return { key: 'hub', words: (n) => `${formatCount(n)} Event Hub ${n === 1 ? 'file' : 'files'}` };
  if (item.memSource === 'suppliers') {
    const name = who.supplierName(item.vendorProfileId ?? null);
    return name
      ? { key: `supplier:${item.vendorProfileId}`, words: (n) => `${formatCount(n)} from ${name}` }
      : { key: 'supplier', words: (n) => `${formatCount(n)} from a supplier` };
  }
  if (item.look === 'hidden') return { key: 'hidden', words: (n) => `${formatCount(n)} hidden` };
  if (item.look === 'screened') return { key: 'screened', words: (n) => `${formatCount(n)} held by the content screen` };
  if (!who.host && item.kind === 'photo') return { key: 'hosts', words: (n) => `${formatCount(n)} only the hosts can save` };
  return { key: 'chapter', words: (n) => `${formatCount(n)} outside your chapters` };
}

export type MemoriesBulkPlan = { actions: BulkAction<MemoriesBulkKey, MemoriesItem>[]; why: string | null };

/** The bar for these picked photos: each drawn button with the photos it takes, and the one line. */
export function memoriesBulkPlan(picked: readonly MemoriesItem[], who: BulkWho): MemoriesBulkPlan {
  const actions = memoriesBarKeys(who).map((key) => ({
    key,
    label: LABEL[key],
    can: picked.filter((it) => memoriesBulkTakes(key, it, who)),
    total: picked.length,
  }));
  return { actions, why: whyLine(picked, actions, (it) => it.id, (it) => memoriesSkipReason(it, who)) };
}

/**
 * The line a sheet opens with for the picked photos ONE action leaves alone — "2 skipped: 1 Event Hub file, 1 from
 * Lumière Studio." (`head` = "skipped" · "stay"). Null when the action takes every one.
 */
export function memoriesLeftLine(picked: readonly MemoriesItem[], can: readonly MemoriesItem[], who: BulkWho, head: string): string | null {
  const taken = new Set(can.map((it) => it.id));
  const left = picked.filter((it) => !taken.has(it.id));
  if (left.length === 0) return null;
  return `${formatCount(left.length)} ${head}: ${reasonList(tallyReasons(left, (it) => memoriesSkipReason(it, who)))}.`;
}

/** A tag or a chapter link names a photo by its table and id. */
export type PhotoRef = { table: 'papic_photos' | 'papic_guest_captures'; photoId: string };
export function photoRefsOf(items: readonly MemoriesItem[]): PhotoRef[] {
  return items.flatMap((it) => (isTaggableTable(it.table) ? [{ table: it.table, photoId: it.id }] : []));
}

// ── THE LIBRARY WALL (owner answer 3: Save only) ────────────────────────────────────────────────────────────────────

export type WallBulkPlan = { actions: BulkAction<'save', WallItem>[]; why: string | null };

/** The account wall's bar: Save, through the wall's own rule (`wallShareSourceOf`), and nothing else. */
export function wallBulkPlan(picked: readonly WallItem[]): WallBulkPlan {
  const actions = [{ key: 'save' as const, label: 'Save', can: picked.filter((it) => wallShareSourceOf(it) !== null), total: picked.length }];
  return {
    actions,
    why: whyLine(picked, actions, (it) => it.key, (it) =>
      it.isClip
        ? { key: 'clip', words: (n) => `${formatCount(n)} ${n === 1 ? 'clip is' : 'clips are'} saved from ${n === 1 ? 'its' : 'their'} event’s Memories` }
        : { key: 'other', words: (n) => `${formatCount(n)} can’t be saved from here` },
    ),
  };
}
