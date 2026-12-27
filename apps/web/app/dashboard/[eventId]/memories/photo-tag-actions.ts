'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { memoriesManagerRole } from '@/lib/memories-rules.server';
import { guestDisplayName } from '@/lib/guests';
import { readAllPages } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';
import { everyCopyIsNowStale } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { isTaggableTable } from '@/lib/memories-viewer';
import type { BulkTagState, PhotoTagInput, PhotoTagResult, PhotoTagState } from '@/lib/memories-photo-tags';
import { chapterRefusalWords } from '@/lib/memories-chapters';
import { readMemoriesChapters } from '@/lib/memories-chapters.server';
import { letInFirstRefusal, whoStillAsks } from '@/lib/let-in-first.server';
import { letInFirstWords, someoneStillAsks } from '@/lib/let-in-first';

/**
 * 🏷 WHO IS IN THIS PHOTO — the Memories viewer's Tag (owner 2026-10-30: "Share, Hide, Delete, Tag, Add to Chapter").
 *
 * ONE action, four ops (the server-action budget sits at its ceiling — `lint-server-action-budget.mjs`):
 *   read     the photo's live tags (with names) + the event's guests to add from
 *   remove   a wrong tag goes — a SOFT TOMBSTONE (`removed_at` · `removed_by = 'couple'`), the shipped "Not me"
 *            mechanism (migration 20270131081062): a deleted row would be re-added by the next face-match run, the
 *            tombstone is never re-tagged (`autoTagCapture` reads every row, live or not)
 *   chapter  Add to Chapter (2026-11-01) — hosts and a chapter's people; decided by the database (see the op below)
 *   add      the right person — a `manual_pick` tag; a tag the hosts removed earlier is revived in place (the UNIQUE
 *            pair is reused). 🔒 A tag the GUEST removed ("Not me", RA 10173 — their objection) is NOT re-added here:
 *            only they can take it back.
 *
 * 🔒 WHO: whoever manages the Memories rules — the hosts and the event's coordinator (`memoriesManagerRole`, the
 * 2026-10-30 ruling; a refused read refuses). Limited helpers are refused first, in their own words. Every write is
 * pinned to this event's photo and this event's guest — an id from another event matches nothing.
 *
 * Why it matters: under "Only tagged" (the default) a tag decides which guest sees the photo — a wrong face-match
 * tag shows one guest's photo to another.
 */
export async function memoriesPhotoTags(eventId: string, input: PhotoTagInput): Promise<PhotoTagResult> {
  const refusal = await limitedHelperRefusal(eventId, null);
  if (refusal) return { ok: false, error: refusal };
  const clean = typeof eventId === 'string' ? eventId.trim() : '';
  // ✋ Many photos (long-press select) — the list replaces `table` / `photoId`; see `manyPhotos` below.
  const many = Array.isArray(input?.photos);
  if (!clean || !input || (!many && (!isTaggableTable(input.table) || typeof input.photoId !== 'string' || !input.photoId))) {
    return { ok: false, error: 'Something was missing — close this and try again.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };

  if (many) return manyPhotos(supabase, clean, user.id, input);

  /* 📸 ADD TO CHAPTER (Memories by chapter, owner 2026-11-01: "We can add media files inside other chapters on memories
     directly"). Not the managers' alone — hosts AND a chapter's people — so it is asked BEFORE the manager check, and
     decided by the database on the caller's OWN session (`papic_memories_set_chapter` keys on auth.uid(): the target
     must be a chapter they are in, the photo one they see from a chapter they are in; a shot's own chapter never
     leaves). Nothing here trusts the browser's word for who they are. */
  if (input.op === 'chapter') {
    const blockId = typeof input.blockId === 'string' ? input.blockId : '';
    if (!blockId || typeof input.on !== 'boolean') return { ok: false, error: 'Pick a chapter first.' };
    const { data: refusalCode, error } = await supabase.rpc('papic_memories_set_chapter', {
      p_event_id: clean,
      p_block_id: blockId,
      p_guest_capture_id: input.table === 'papic_guest_captures' ? input.photoId : null,
      p_seat_photo_id: input.table === 'papic_photos' ? input.photoId : null,
      p_in: input.on,
    });
    if (error) {
      logQueryError('memoriesPhotoTags.chapter', error, { event_id: clean });
      return { ok: false, error: chapterRefusalWords(null) };
    }
    if (refusalCode) return { ok: false, error: chapterRefusalWords(refusalCode as string) };
    // A chapter decides who sees the photo — every cached copy is stale.
    await everyCopyIsNowStale(clean);
    revalidatePath(`/dashboard/${clean}/memories`);
    const after = await readMemoriesChapters(supabase, clean);
    const mine = after.ofPhoto.get(input.photoId) ?? { in: [], shotIn: [] };
    return { ok: true, state: null, chapters: mine };
  }

  const role = await memoriesManagerRole(supabase, clean, user.id);
  if (!role) return { ok: false, error: 'Only the hosts and the coordinator can tag photos.' };

  const admin = createAdminClient();
  const idCol = input.table === 'papic_photos' ? 'photo_id' : 'capture_id';
  // The photo belongs to THIS event — the tenancy binding for every write below.
  const { data: photo, error: photoErr } = await admin.from(input.table).select(idCol).eq(idCol, input.photoId).eq('event_id', clean).maybeSingle();
  if (photoErr) {
    logQueryError('memoriesPhotoTags.photo', photoErr, { event_id: clean });
    return { ok: false, error: 'We couldn’t check this photo just now — nothing changed.' };
  }
  if (!photo) return { ok: false, error: 'This photo is no longer here.' };

  if (input.op === 'remove' || input.op === 'add') {
    const guestId = typeof input.guestId === 'string' ? input.guestId : '';
    if (!guestId) return { ok: false, error: 'Pick a person first.' };
    const { data: guest, error: guestErr } = await admin.from('guests').select('guest_id').eq('guest_id', guestId).eq('event_id', clean).maybeSingle();
    if (guestErr || !guest) return { ok: false, error: 'That guest isn’t on this event’s list.' };
    const asking = input.op === 'add' ? await letInFirstRefusal(admin, clean, [guestId], 'tag them') : null;
    if (asking) return { ok: false, error: asking };
    const [done] = await writeTags(admin, clean, [{ table: input.table, photoId: input.photoId, guestId }], input.op);
    if (done === 'read_failed') return { ok: false, error: 'We couldn’t read this photo’s tags — nothing changed.' };
    if (done === 'not_me') return { ok: false, error: 'They said this photo isn’t them — only they can add it back.' };
    if (done !== 'done') return { ok: false, error: input.op === 'remove' ? 'We couldn’t remove that tag — nothing changed.' : 'We couldn’t add that tag — nothing changed.' };
  }

  const state = await readTagState(admin, clean, input.table, input.photoId);
  return state ? { ok: true, state } : { ok: false, error: 'We couldn’t load who is tagged just now.' };
}

type Admin = ReturnType<typeof createAdminClient>;

type TagWrite = 'done' | 'not_me' | 'read_failed' | 'failed';

/**
 * THE TAG WRITES — the single photo's Add / Remove and every pair of a many-photo op go through here, so the rules stay
 * one: a remove is a SOFT TOMBSTONE (`removed_by = 'couple'`, never re-tagged by the face match); an add revives a
 * tombstone in place or inserts a `manual_pick`; a guest's own "Not me" is never overridden. Pinned to this event.
 * And the consent rule stays beside the write: once anything was written, every cached copy is told it is stale (a tag
 * decides who sees the photo — Only tagged — and what a guest's story may show). One answer per pair, in order.
 */
async function writeTags(
  admin: Admin,
  eventId: string,
  pairs: readonly { table: string; photoId: string; guestId: string }[],
  op: 'add' | 'remove',
): Promise<TagWrite[]> {
  const out: TagWrite[] = [];
  for (const { table, photoId, guestId } of pairs) {
    const { data: row, error: rowErr } = await admin
      .from('photo_tags')
      .select('tag_id, removed_at, removed_by')
      .eq('source_table', table)
      .eq('source_id', photoId)
      .eq('guest_id', guestId)
      .maybeSingle();
    if (rowErr) {
      logQueryError('memoriesPhotoTags.row', rowErr, { event_id: eventId });
      out.push('read_failed');
      continue;
    }
    if (op === 'remove') {
      if (row && !row.removed_at) {
        const { data: done, error } = await admin
          .from('photo_tags')
          .update({ removed_at: new Date().toISOString(), removed_by: 'couple' })
          .eq('tag_id', row.tag_id as string)
          .eq('event_id', eventId)
          .select('tag_id');
        // A zero-row update is not a removal.
        if (error || !done || done.length === 0) {
          out.push('failed');
          continue;
        }
      }
      out.push('done');
      continue;
    }
    if (row && row.removed_at && row.removed_by === 'guest') {
      out.push('not_me');
      continue;
    }
    if (row && row.removed_at) {
      const { data: done, error } = await admin
        .from('photo_tags')
        .update({ removed_at: null, removed_by: null, source: 'manual_pick', confidence: null })
        .eq('tag_id', row.tag_id as string)
        .eq('event_id', eventId)
        .select('tag_id');
      if (error || !done || done.length === 0) {
        out.push('failed');
        continue;
      }
    } else if (!row) {
      const { error } = await admin.from('photo_tags').insert({ event_id: eventId, source_table: table, source_id: photoId, guest_id: guestId, source: 'manual_pick' });
      if (error) {
        out.push('failed');
        continue;
      }
    }
    out.push('done');
  }
  if (out.includes('done')) {
    await everyCopyIsNowStale(eventId);
    revalidatePath(`/dashboard/${eventId}/memories`);
  }
  return out;
}

/**
 * ✋ MANY PHOTOS AT ONCE — long-press select's Tag and Chapter (owner 3 Dec 2026, answer 7: "tick several guests, one Add
 * button; 'on 3 of 6' rows with Remove and Add to all"). The SAME checks as one photo, run for EACH photo:
 *   chapter   the database decides every photo on the caller's own session (`papic_memories_set_chapter`).
 *   read · add · remove   the managers only (`memoriesManagerRole`); each photo is bound to THIS event (one read per
 *            table, `event_id`-pinned — an id from another event matches nothing and is counted as skipped); each guest
 *            is bound to this event's list; every pair goes through `writeTags`.
 * The answer counts what was really done, what was skipped, and the "Not me"s left alone — never a blanket success.
 */
async function manyPhotos(
  supabase: Awaited<ReturnType<typeof createClient>>,
  eventId: string,
  userId: string,
  input: PhotoTagInput,
): Promise<PhotoTagResult> {
  const seen = new Set<string>();
  const refs = (input.photos ?? []).filter((p) => {
    if (!p || !isTaggableTable(p.table) || typeof p.photoId !== 'string' || !p.photoId) return false;
    const k = `${p.table}:${p.photoId}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (refs.length === 0) return { ok: false, error: 'Pick a photo first.' };

  if (input.op === 'chapter') {
    const blockId = typeof input.blockId === 'string' ? input.blockId : '';
    if (!blockId || typeof input.on !== 'boolean') return { ok: false, error: 'Pick a chapter first.' };
    let done = 0;
    let skipped = 0;
    let failed = 0;
    for (const r of refs) {
      const { data: refusalCode, error } = await supabase.rpc('papic_memories_set_chapter', {
        p_event_id: eventId,
        p_block_id: blockId,
        p_guest_capture_id: r.table === 'papic_guest_captures' ? r.photoId : null,
        p_seat_photo_id: r.table === 'papic_photos' ? r.photoId : null,
        p_in: input.on,
      });
      if (error) {
        logQueryError('memoriesPhotoTags.manyChapter', error, { event_id: eventId });
        failed += 1;
      } else if (refusalCode) skipped += 1;
      else done += 1;
    }
    if (done > 0) {
      await everyCopyIsNowStale(eventId);
      revalidatePath(`/dashboard/${eventId}/memories`);
    }
    return { ok: true, state: null, bulk: { state: null, done, skipped, notMe: 0, failed } };
  }

  const role = await memoriesManagerRole(supabase, eventId, userId);
  if (!role) return { ok: false, error: 'Only the hosts and the coordinator can tag photos.' };
  const admin = createAdminClient();

  // Each photo belongs to THIS event — the tenancy binding for every write below.
  const found: { table: 'papic_photos' | 'papic_guest_captures'; photoId: string }[] = [];
  for (const table of ['papic_photos', 'papic_guest_captures'] as const) {
    const ids = refs.filter((r) => r.table === table).map((r) => r.photoId);
    if (ids.length === 0) continue;
    const idCol = table === 'papic_photos' ? 'photo_id' : 'capture_id';
    const { data, error } = await admin.from(table).select(idCol).in(idCol, ids).eq('event_id', eventId);
    if (error) {
      logQueryError('memoriesPhotoTags.manyPhotos', error, { event_id: eventId });
      return { ok: false, error: 'We couldn’t check these photos just now — nothing changed.' };
    }
    for (const row of (data ?? []) as Record<string, string>[]) found.push({ table, photoId: row[idCol]! });
  }
  const skipped = refs.length - found.length;

  let done = 0;
  let notMe = 0;
  let failed = 0;
  let leftOut: string[] = [];
  if (input.op === 'add' || input.op === 'remove') {
    const wanted = input.op === 'add' ? [...new Set((input.guestIds ?? []).filter((g) => typeof g === 'string' && g))] : typeof input.guestId === 'string' && input.guestId ? [input.guestId] : [];
    if (wanted.length === 0) return { ok: false, error: 'Pick a person first.' };
    const { data: guests, error: guestErr } = await admin.from('guests').select('guest_id').in('guest_id', wanted).eq('event_id', eventId);
    if (guestErr) return { ok: false, error: 'We couldn’t check your guest list just now — nothing changed.' };
    const onList = ((guests ?? []) as { guest_id: string }[]).map((g) => g.guest_id);
    if (onList.length === 0) return { ok: false, error: 'That guest isn’t on this event’s list.' };
    // One who still asks to join never stops the others.
    const picked = input.op === 'add' ? await whoStillAsks(admin, eventId, onList) : { ok: true as const, may: onList, asking: [] };
    if (!picked.ok) return picked;
    if (picked.may.length === 0) return { ok: false, error: letInFirstWords(onList.length, 'tag them') };
    leftOut = picked.asking.map((a) => a.name);
    const pairs = found.flatMap((photo) => picked.may.map((guestId) => ({ table: photo.table, photoId: photo.photoId, guestId })));
    for (const r of await writeTags(admin, eventId, pairs, input.op)) {
      if (r === 'done') done += 1;
      else if (r === 'not_me') notMe += 1;
      else failed += 1;
    }
  }

  const state = await readBulkTagState(admin, eventId, found);
  if (!state && input.op === 'read') return { ok: false, error: 'We couldn’t load who is tagged just now.' };
  return { ok: true, state: null, bulk: { state, done, skipped, notMe, failed, ...(leftOut.length > 0 ? { leftOut } : {}) } };
}

/** The event's guests by name — one paged read, said as a refusal when refused. */
async function readGuestNames(admin: Admin, eventId: string): Promise<{ names: Map<string, string>; complete: boolean } | null> {
  const guestsRes = await readAllPages(async (from, to) => {
    const r = await admin
      .from('guests')
      .select('guest_id, display_name, first_name, last_name, entry_source', { count: 'exact' })
      .eq('event_id', eventId)
      .is('deleted_at', null)
      .order('first_name', { ascending: true })
      .range(from, to);
    return { rows: r.data, error: r.error?.message ?? null, total: r.count };
  });
  if (guestsRes.error) {
    logQueryError('memoriesPhotoTags.guests', { message: guestsRes.error }, { event_id: eventId });
    return null;
  }
  const names = new Map(
    // Whoever still asks to join is not on the list to be tagged.
    (guestsRes.rows as { guest_id: string; display_name: string | null; first_name: string | null; last_name: string | null; entry_source: string | null }[]).filter((g) => !someoneStillAsks([g])).map((g) => [
      g.guest_id,
      guestDisplayName({ display_name: g.display_name, first_name: g.first_name ?? '', last_name: g.last_name ?? '' }) || 'A guest',
    ]),
  );
  return { names, complete: guestsRes.complete };
}

/** The picked photos' tags, person by person ("on 3 of 6"), and the guests to add from. */
async function readBulkTagState(
  admin: Admin,
  eventId: string,
  photos: readonly { table: string; photoId: string }[],
): Promise<BulkTagState | null> {
  const keys = new Set(photos.map((p) => `${p.table}:${p.photoId}`));
  const [tagsRes, guests] = await Promise.all([
    photos.length
      ? admin
          .from('photo_tags')
          .select('source_table, source_id, guest_id, source, removed_at, removed_by')
          .eq('event_id', eventId)
          .in('source_id', [...new Set(photos.map((p) => p.photoId))])
      : Promise.resolve({ data: [], error: null }),
    readGuestNames(admin, eventId),
  ]);
  if (tagsRes.error || !guests) {
    if (tagsRes.error) logQueryError('memoriesPhotoTags.manyState', tagsRes.error, { event_id: eventId });
    return null;
  }
  const rows = ((tagsRes.data ?? []) as { source_table: string; source_id: string; guest_id: string; source: string; removed_at: string | null; removed_by: string | null }[]).filter(
    (r) => keys.has(`${r.source_table}:${r.source_id}`),
  );
  const people = new Map<string, { on: number; auto: boolean }>();
  const saidNotMe: Record<string, number> = {};
  for (const r of rows) {
    if (!r.removed_at) {
      const p = people.get(r.guest_id) ?? { on: 0, auto: false };
      people.set(r.guest_id, { on: p.on + 1, auto: p.auto || r.source === 'auto_face' });
    } else if (r.removed_by === 'guest') saidNotMe[r.guest_id] = (saidNotMe[r.guest_id] ?? 0) + 1;
  }
  return {
    photos: photos.length,
    people: [...people]
      .map(([guestId, p]) => ({ guestId, name: guests.names.get(guestId) ?? 'A guest no longer on your list', on: p.on, auto: p.auto }))
      .sort((a, b) => b.on - a.on || a.name.localeCompare(b.name)),
    guests: [...guests.names].map(([guestId, name]) => ({ guestId, name })),
    saidNotMe,
    complete: guests.complete,
  };
}

/** The photo's tags (live and guest-removed) and the event's guests — one read each, said as a refusal when refused. */
async function readTagState(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  table: string,
  photoId: string,
): Promise<PhotoTagState | null> {
  const [tagsRes, guestsRes] = await Promise.all([
    admin.from('photo_tags').select('guest_id, source, removed_at, removed_by').eq('event_id', eventId).eq('source_table', table).eq('source_id', photoId),
    readAllPages(async (from, to) => {
      const r = await admin
        .from('guests')
        .select('guest_id, display_name, first_name, last_name, entry_source', { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .order('first_name', { ascending: true })
        .range(from, to);
      return { rows: r.data, error: r.error?.message ?? null, total: r.count };
    }),
  ]);
  if (tagsRes.error || guestsRes.error) {
    logQueryError('memoriesPhotoTags.state', tagsRes.error ?? { message: guestsRes.error ?? 'guests' }, { event_id: eventId });
    return null;
  }
  const names = new Map(
    // Whoever still asks to join is not on the list to be tagged.
    (guestsRes.rows as { guest_id: string; display_name: string | null; first_name: string | null; last_name: string | null; entry_source: string | null }[]).filter((g) => !someoneStillAsks([g])).map((g) => [
      g.guest_id,
      guestDisplayName({ display_name: g.display_name, first_name: g.first_name ?? '', last_name: g.last_name ?? '' }) || 'A guest',
    ]),
  );
  const rows = (tagsRes.data ?? []) as { guest_id: string; source: string; removed_at: string | null; removed_by: string | null }[];
  return {
    tagged: rows
      .filter((r) => !r.removed_at)
      .map((r) => ({ guestId: r.guest_id, name: names.get(r.guest_id) ?? 'A guest no longer on your list', auto: r.source === 'auto_face' })),
    guests: [...names].map(([guestId, name]) => ({ guestId, name })),
    saidNotMe: rows.filter((r) => r.removed_at && r.removed_by === 'guest').map((r) => r.guest_id),
    complete: guestsRes.complete,
  };
}
