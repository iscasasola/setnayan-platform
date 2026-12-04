/**
 * unihome.server.ts — the reads My Home's Yours list adds (simpler My Home, owner-approved 2 Dec 2026, DECISION_LOG
 * "MY HOME SIMPLER DRAWING APPROVED"). Every one of them is a reader the app ALREADY has:
 *
 *   · the shop row — the cards (`readHomeCardCounts`) and the account's unread shop notices (`readSheetUnreadUrls` →
 *     `splitSheetUnread`, the avatar sheet's own "• N new"). Q7: the cover, VERIFIED and the stat boxes left Home;
 *     they stay on the shop's own pages, so they are not read here.
 *   · "N asking you" — `waitingRequestCount`, only while People is open (`peopleConnectionsEnabled`).
 *   · Your photos — the albums (`getPhotosAlbums`, `cache()`d — the Memories page's own read), only for the empty list.
 *
 * The page STARTS every one of these before its first wait and awaits them in its one `Promise.all` (rule D16). Each
 * fails soft to `null` = "couldn't read" — never 0, never an empty list that reads as "you have none".
 */
import 'server-only';

import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { getPhotosAlbums } from '@/app/dashboard/(account)/library/_data/photos-albums';
import { readSheetUnreadUrls, splitSheetUnread } from '@/lib/avatar-sheet-counts';
import { readHomeCardCounts } from '@/lib/home-profile.server';
import { peopleConnectionsEnabled } from '@/lib/people-connections';
import { waitingRequestCount } from '@/lib/people-roster';
import { createClient } from '@/lib/supabase/server';
import { unihomeInitials, unihomeShopBeforeRead, type UnihomeMemories, type UnihomePeople, type UnihomeShop } from '@/lib/unihome';

/* ── The shop row ─────────────────────────────────────────────────────────────────────────────────────────────── */

export async function readUnihomeShop(switcher: SwitcherData | null, userId: string): Promise<UnihomeShop> {
  // Every answer that needs no read of its own (unread · helper · create · none) is the pure `unihomeShopBeforeRead`.
  const early = unihomeShopBeforeRead(switcher);
  if (early) return early;
  const shops = switcher?.context.shops ?? [];
  const owned = shops.find((s) => s.owned)!;
  const supabase = await createClient();
  const [cards, unreadUrls] = await Promise.all([
    readHomeCardCounts(owned.id),
    readSheetUnreadUrls(supabase, userId).catch(() => null),
  ]);
  return {
    kind: 'owner',
    id: owned.id,
    name: owned.name,
    initials: unihomeInitials(owned.name),
    logoUrl: owned.logoUrl,
    newCount: unreadUrls ? splitSheetUnread(unreadUrls, shops.length).shop : null,
    cards: cards ? { cards: cards.cards, online: cards.online } : null,
  };
}

/* ── "N asking you" ───────────────────────────────────────────────────────────────────────────────────────────── */

export async function readUnihomePeople(userId: string): Promise<UnihomePeople> {
  if (!peopleConnectionsEnabled()) return { asking: null };
  return { asking: await waitingRequestCount(userId).catch(() => null) };
}

/* ── Your photos (the empty list only) ────────────────────────────────────────────────────────────────────────── */

export async function readUnihomeMemories(userId: string): Promise<UnihomeMemories> {
  try {
    const { albums, albumsMeasured } = await getPhotosAlbums(userId);
    if (!albumsMeasured) return null;
    const newest = [...albums]
      .filter((a) => a.thumbs.some((t) => !t.isClip))
      .sort((a, b) => (b.event.event_date ?? '').localeCompare(a.event.event_date ?? ''))[0];
    const photo = newest?.thumbs.find((t) => !t.isClip);
    return photo ? { photoUrl: photo.url } : 'none';
  } catch {
    return null;
  }
}
