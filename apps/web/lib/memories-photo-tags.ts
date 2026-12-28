/**
 * apps/web/lib/memories-photo-tags.ts — the shapes the Memories viewer's Tag sheet and its one action
 * (`app/dashboard/[eventId]/memories/photo-tag-actions.ts`) pass each other, plus the sheet's pure list logic.
 * Types only and pure functions — imported by the client sheet and the server action alike.
 */
import type { TaggableTable } from '@/lib/memories-viewer';

export type PhotoTagInput = {
  /** 'chapter' = Add to Chapter (Memories by chapter, 2026-11-01) — the same action, so the server-action budget holds. */
  op: 'read' | 'add' | 'remove' | 'chapter';
  table: TaggableTable;
  photoId: string;
  guestId?: string;
  /** op 'chapter': the chapter, and whether the photo goes in (true) or an added link comes out (false). */
  blockId?: string;
  on?: boolean;
  /**
   * ✋ LONG-PRESS SELECT (owner 3 Dec 2026, answer 7): MANY photos at once — this list replaces `table` / `photoId`
   * (read · add · remove · chapter), and for 'add' MANY guests (`guestIds`, one Add button). The same ONE action, so the
   * server-action budget holds; the server re-checks every photo and every guest against the event.
   */
  photos?: { table: TaggableTable; photoId: string }[];
  guestIds?: string[];
};

export type PhotoTagPerson = {
  guestId: string;
  name: string;
  /** Tagged by the face match (a guess the hosts can correct), not by a QR, a pick or the guest. */
  auto: boolean;
};

export type PhotoTagState = {
  /** Who this photo is tagged with now (live tags only). */
  tagged: PhotoTagPerson[];
  /** The event's guests, to add from. */
  guests: { guestId: string; name: string }[];
  /** Guests who said "Not me" on this photo — their objection stands; they are not offered here. */
  saidNotMe: string[];
  /** False when the guest list could not be read to its end — the sheet says so rather than looking complete. */
  complete: boolean;
};

/** One person across the picked photos — "on 3 of 6". */
export type BulkTagPerson = { guestId: string; name: string; on: number; auto: boolean };

export type BulkTagState = {
  /** How many of the picked photos are this event's and could be read. */
  photos: number;
  /** Everyone tagged on at least one picked photo, most photos first. */
  people: BulkTagPerson[];
  guests: { guestId: string; name: string }[];
  /** Guest → on how many picked photos they said "Not me" (never re-added there). */
  saidNotMe: Record<string, number>;
  complete: boolean;
};

/** What a many-photo op did: counted, never pretended. `state` = the tags as they now stand (null for chapter). */
export type BulkTagAnswer = { state: BulkTagState | null; done: number; skipped: number; notMe: number; failed: number; /** Whoever still asks to join, by name: not tagged. */ leftOut?: string[] };

export type PhotoTagResult =
  | { ok: true; state: PhotoTagState }
  | { ok: true; state: null; bulk: BulkTagAnswer }
  /** op 'chapter': the chapters this viewer now sees the photo in (and the ones it was shot in). */
  | { ok: true; state: null; chapters: { in: string[]; shotIn: string[] } }
  | { ok: false; error: string };

/** The people the Add list offers for a search: not already tagged, not a "Not me", matching the words. Capped. */
export function addCandidates(state: PhotoTagState, query: string, cap = 30): { guestId: string; name: string }[] {
  const tagged = new Set(state.tagged.map((t) => t.guestId));
  const refused = new Set(state.saidNotMe);
  const q = query.trim().toLowerCase();
  return state.guests.filter((g) => !tagged.has(g.guestId) && !refused.has(g.guestId) && (!q || g.name.toLowerCase().includes(q))).slice(0, cap);
}

/**
 * The Add list for many photos: guests on none of the picked photos yet (someone on some has "Add to all" in the list
 * above), never one who said "Not me" on every one of them, matching the words. Capped like the single list.
 */
export function bulkAddCandidates(state: BulkTagState, query: string, cap = 30): { guestId: string; name: string; notMe: number }[] {
  const on = new Set(state.people.map((p) => p.guestId));
  const q = query.trim().toLowerCase();
  return state.guests
    .filter((g) => !on.has(g.guestId) && (state.saidNotMe[g.guestId] ?? 0) < state.photos && (!q || g.name.toLowerCase().includes(q)))
    .slice(0, cap)
    .map((g) => ({ ...g, notMe: state.saidNotMe[g.guestId] ?? 0 }));
}
