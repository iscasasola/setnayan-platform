'use client';

// 📶 The supplier dashboard's side of the offline queue (owner 2026-11-24, DECISION_LOG "The supplier dashboard works
// offline and catches up when back online"). A thin layer over the SHIPPED offline daemon (`lib/offline/db.ts` +
// `lib/offline/sync-daemon.ts`), exactly as the check-in desk's `checkin-queue.ts` is: the supplier side has no queue of
// its own — an action made with no signal is an `OfflineItem` in the daemon's `supplier` store, and it is sent by the
// daemon's `triggerSyncNow()` — or, with the app closed, by the service worker itself (`public/sw.js`, the Background
// Sync pass each keep arms). Everything that talks to the server goes through the ONE stable route
// (`/api/offline/supplier-sync`, `supplier-wire.ts`). Lazy-load it (`import()`), like the desk does, so none of this is in
// a first load.
//
// What the screens (the approved drawing) will call:
//   queueSupplierAction · queueBookingIfFree — keep one action; it shows "Not confirmed yet" until the server accepts it
//   queuedSupplierActions      — what is still waiting ("3 changes waiting to send" — on THIS phone only, R5)
//   localSlotNow               — R14: the saved copy PLUS this phone's queue (the time picker, the QR's free-time check)
//   sendQueuedSupplierActions  — send now (the daemon's own pass); then "last seen" for the team, and the member's expo
//                                holds end once nothing is left
//   readSupplierOutcomes …     — the answers that need a person ("Couldn't save: <why>", the money re-confirm, …)
//   reconfirmMoney / requeueWith — the one-tap fixes
//   ensurePhoneKey · makeOfflineQr · stopPhone — the offline client QR (no stock: the phone signs its own)
//   claimDates · releaseHold · readTeamOffline — expo mode and Settings › Offline
//   wipeSupplierOfflineOnThisPhone — sign-out

import { dequeueOfflineItem, enqueueOfflineItem, listOfflineItems } from './db';
import { phoneDeviceIds, phoneKeyId, readPhoneKey, wipeSupplierOffline, writePhoneKey } from './supplier-keys';
import { registerSyncDaemon, triggerSyncNow } from './sync-daemon';
import { supplierWire } from './supplier-wire';
import { offlineHere } from './supplier-here';
import { keepBytes } from './stored-bytes';
import { CHAT_ATTACHMENT_MIME, chatAttachmentLimit } from '@/lib/chat-attachment-limits';
import { CHAT_FILE_TYPE_REFUSAL } from '@/lib/chat-file-rules';
import {
  dismissSupplierOutcome,
  readSupplierOutcomes,
  setSupplierMember,
  type SupplierOutcomeNote,
} from './service-handlers/supplier-handler';
import {
  KIND_SCHEMA,
  NOT_CONFIRMED_YET,
  isSupplierOfflineKind,
  localSlot,
  type LocalDayCopy,
  type LocalSlot,
  type MoneySeen,
  type RowVersion,
  type SupplierOfflineKind,
  type SupplierQueuedItem,
} from '@/lib/supplier-offline/kinds';
import type { SupplierOfflineOp, SupplierOfflineReply } from '@/lib/supplier-offline/replies';
import { memberTagOf, newOfflineCodeId, newPhoneKey, offlineQrUrl, signOfflineQr } from '@/lib/supplier-offline/qr';
import {
  OFFLINE_ONLY_IN_ITS_PLACES,
  manilaToday,
  supplierOfflinePlace,
  supplierOfflineSwitchOn,
  type OfflinePlaceCopy,
} from '@/lib/supplier-offline/places';

export { readSupplierOutcomes, dismissSupplierOutcome, type SupplierOutcomeNote };

/** The cookie the sign-out route reads to stop this phone's QR keys (`app/auth/sign-out/route.ts` · held equal to
 *  `lib/supplier-offline/sign-out.server.ts` by the guard). */
export const OFFLINE_DEVICES_COOKIE = 'sn_offline_devices';

/** ONE call to the door, over the stable route (`supplier-wire.ts`). Null = no answer, an older payload or busy. */
async function door(op: SupplierOfflineOp, fields: Record<string, string>): Promise<SupplierOfflineReply | null> {
  const answer = await supplierWire(op, fields);
  return answer && 'reply' in answer ? answer.reply : null;
}

/* ── the queue ─────────────────────────────────────────────────────────────────────────────────────────────────── */

export type QueueInput = {
  shop: string;
  member: string;
  kind: SupplierOfflineKind;
  fields: Record<string, string | string[]>;
  baseVersion?: number | null;
  rowVersion?: RowVersion | null;
  seen?: MoneySeen | null;
  giftsAsOf?: string | null;
  /** 📶 The phone's saved copy of where this member is today (`lib/supplier-offline/places.ts`): offline is kept only
   *  at an expo or on an event day (owner 24 Nov, the 5 places). */
  where: OfflinePlaceCopy | null;
  /**
   * 📎 A file written offline (a `message.send` only). Kept on this phone as it is — wiped with the rest at sign-out —
   * and judged now by type and size; when the signal is back it goes the shipped chat way: prepared (compressed) by
   * `prepareChatFile`, PUT to R2 by `uploadPreparedChatFile`, then the message is sent with its ref (`supplier-handler`).
   */
  file?: File | null;
};

/** A file the shipped chat would refuse whatever happens — said now, on this phone, not after the signal is back. */
function fileRefusalNow(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  if (!(CHAT_ATTACHMENT_MIME as readonly string[]).includes(mime)) return CHAT_FILE_TYPE_REFUSAL;
  const limit = chatAttachmentLimit(mime);
  return file.size > limit.maxBytes ? limit.tooLargeMessage : null;
}

/** `warning`: kept, but say it (iPhone Safari outside Home Screen mode erases a site's data after ~7 days unused). */
export type Queued = { itemId: string; phoneTime: string; line: string; warning?: string | null };

/** Keep one action on this phone. Only a listed kind — nothing that buys or pays is one (R15, "Needs internet"). */
export async function queueSupplierAction(input: QueueInput): Promise<Queued> {
  if (!isSupplierOfflineKind(input.kind)) throw new Error('This needs internet.');
  // 📶 Behind its switch, and only in the supplier's places: at an expo or on an event day (owner 24 Nov).
  if (!supplierOfflineSwitchOn() || !supplierOfflinePlace(input.member, manilaToday(), input.where)) {
    throw new Error(OFFLINE_ONLY_IN_ITS_PLACES);
  }
  // A change this browser would lose is never accepted (the App Store app, a private window — review #2 items 6, 22).
  const here = await offlineHere();
  if (!here.ok) throw new Error(here.why);
  const file = input.file ?? null;
  if (file) {
    if (input.kind !== 'message.send') throw new Error('Only a message can carry a file offline.');
    const refusal = fileRefusalNow(file);
    if (refusal) throw new Error(refusal);
  }
  const phoneTime = new Date().toISOString();
  const item: SupplierQueuedItem = {
    v: 1,
    itemId: crypto.randomUUID(),
    shop: input.shop,
    member: input.member,
    phoneTime,
    madeOffline: true,
    kind: input.kind,
    baseVersion: input.baseVersion ?? null,
    rowVersion: input.rowVersion ?? null,
    seen: input.seen ?? null,
    giftsAsOf: input.giftsAsOf ?? null,
    schema: KIND_SCHEMA[input.kind],
    fields: input.fields,
  };
  // The shop rides in `event_id`, the daemon's scoping key (its index lists one shop's items without reading all).
  // `ageByTriesOnly`: never dropped by the phone's clock, only after real tries (review #2 item 3).
  const keep = (extra: Record<string, unknown>) =>
    enqueueOfflineItem('supplier', { item_id: item.itemId, event_id: input.shop, payload: { ...item, ageByTriesOnly: true, ...extra }, queued_at: phoneTime });
  if (file) await keepBytes(file, (bytes) => keep({ file: { name: file.name, ...bytes } }));
  else await keep({});
  // R16: the browser wakes the worker when the signal is back, even with the app closed (Android; review #2 item 5). Not
  // left to the daemon's own mount, which is switched off in production (measured 25 Nov: absent from the live bundle).
  void registerSyncDaemon();
  return { itemId: item.itemId, phoneTime, line: NOT_CONFIRMED_YET, warning: here.warning };
}

/** This account's actions still waiting in this shop, oldest first — each drawn "Not confirmed yet". */
export async function queuedSupplierActions(member: string, shop: string): Promise<SupplierQueuedItem[]> {
  const items = await listOfflineItems('supplier', shop);
  return items
    .map((i) => i.payload as Partial<SupplierQueuedItem>)
    .filter((p): p is SupplierQueuedItem => p.v === 1 && p.member === member && p.shop === shop)
    .sort((a, b) => (a.phoneTime < b.phoneTime ? -1 : 1));
}

/** R14 — THE local availability read: the saved copy of that day PLUS this phone's queue (`localSlot`). */
export async function localSlotNow(member: string, shop: string, copy: LocalDayCopy, time: string | null): Promise<LocalSlot> {
  return localSlot(copy, await queuedSupplierActions(member, shop), time);
}

/**
 * R14 — book a client offline only into a time this phone still sees free: the copy plus everything this phone already
 * queued. A time it already booked reads "Booked · not confirmed yet" and is not taken twice.
 */
export async function queueBookingIfFree(
  input: Omit<QueueInput, 'kind'>,
  copy: LocalDayCopy,
): Promise<{ queued: Queued } | { refused: Exclude<LocalSlot, 'free'> }> {
  const time = typeof input.fields.client_time === 'string' && input.fields.client_time ? input.fields.client_time : null;
  const slot = await localSlotNow(input.member, input.shop, copy, time);
  if (slot !== 'free') return { refused: slot };
  return { queued: await queueSupplierAction({ ...input, kind: 'schedule.client' }) };
}

/** An action taken back before it was ever sent. */
export async function unqueueSupplierAction(itemId: string): Promise<void> {
  await dequeueOfflineItem('supplier', itemId);
}

/**
 * Send what this account has waiting (the daemon's own pass over every queue). Then tell the team this phone was seen
 * (R5: "last seen", never a count). A reconnect does NOT end an expo hold (review #2 item 14): a hold ends at its end
 * date, or when someone lets it go. `stopped` = this phone's QR key was stopped (a lost phone): the screens sign out.
 */
export async function sendQueuedSupplierActions(member: string, shop: string): Promise<{ sent: number; left: number; stopped: boolean; lost: number }> {
  setSupplierMember(member);
  const summary = await triggerSyncNow();
  const left = (await queuedSupplierActions(member, shop)).length;
  const key = await readPhoneKey(shop, member).catch(() => null);
  const seen = key?.registered ? await door('device.seen', { shop, device_id: key.deviceId, queued: String(left) }) : null;
  const stopped = seen?.op === 'device.seen' && !seen.ok && seen.why === 'stopped';
  // A queue the browser erased (iPhone's 7-day wipe — review #2 item 19): last time this phone said it held N changes;
  // now it holds none and sent none. Said to THIS phone only, never to the team.
  const lastQueued = seen?.op === 'device.seen' && seen.ok ? seen.lastQueued : 0;
  const sent = summary.find((s) => s.service === 'supplier')?.synced ?? 0;
  const lost = left === 0 && sent === 0 && lastQueued > 0 ? lastQueued : 0;
  return { sent, left, stopped, lost };
}

/** The money re-confirm's one tap: the same action again, now with the LIVE amounts as what was shown. */
export async function reconfirmMoney(note: SupplierOutcomeNote, where: OfflinePlaceCopy | null): Promise<Queued | null> {
  if (note.reply.status !== 'needs_reconfirm') return null;
  await dismissSupplierOutcome(note.member, note.item.itemId);
  return queueSupplierAction({ ...note.item, seen: note.reply.live, where });
}

/** A clash's one-tap fix ("pick another time"): the same action with the fields the person changed. */
export async function requeueWith(
  note: SupplierOutcomeNote,
  fields: Record<string, string | string[]>,
  where: OfflinePlaceCopy | null,
  baseVersion?: number | null,
): Promise<Queued> {
  await dismissSupplierOutcome(note.member, note.item.itemId);
  return queueSupplierAction({ ...note.item, fields: { ...note.item.fields, ...fields }, baseVersion: baseVersion ?? note.item.baseVersion ?? null, where });
}

/* ── the offline client QR: the phone signs its own (no stock) ─────────────────────────────────────────────────── */

function rememberDevices(ids: readonly string[]): void {
  try {
    document.cookie = `${OFFLINE_DEVICES_COOKIE}=${encodeURIComponent(ids.join(','))}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
  } catch {
    // No cookie: the sign-out still wipes the phone; the key's row can be stopped from Settings › Offline.
  }
}

/**
 * While online (the dashboard opened with signal): make this phone's key once and register its PUBLIC half. A key the
 * server refuses for good (stopped) is replaced by a new one, registered the next time. Null = not ready yet.
 */
export async function ensurePhoneKey(shop: string, member: string): Promise<{ deviceId: string } | null> {
  if (!supplierOfflineSwitchOn()) return null;
  let key = await readPhoneKey(shop, member);
  if (!key) {
    const made = await newPhoneKey();
    key = { id: phoneKeyId(shop, member), shop, member, deviceId: made.deviceId, privateKey: made.privateKey, publicJwk: made.publicJwk, createdAt: new Date().toISOString(), registered: false };
    await writePhoneKey(key);
  }
  if (!key.registered) {
    const r = await door('device.register', { shop, device_id: key.deviceId, public_key: JSON.stringify(key.publicJwk) });
    if (!r || r.op !== 'device.register') return null;
    if (!r.ok) {
      if (!r.retry) {
        const fresh = await newPhoneKey();
        await writePhoneKey({ ...key, deviceId: fresh.deviceId, privateKey: fresh.privateKey, publicJwk: fresh.publicJwk, createdAt: new Date().toISOString(), registered: false });
      }
      return null;
    }
    key = { ...key, registered: true };
    await writePhoneKey(key);
  }
  const deviceId = key.deviceId;
  rememberDevices(await phoneDeviceIds().catch(() => [deviceId]));
  return { deviceId };
}

export type OfflineQrInput = {
  shop: string;
  /** the shop's public address (`business_slug`) — the QR opens its invite door */
  slug: string;
  member: string;
  origin: string;
  date: string;
  time: string | null;
  poolId: string | null;
  /** the deal the QR shows, from the phone's copy (up to 3 service ids; whole ₱), never typed */
  services?: string[];
  totalPhp?: number | null;
  firstPhp?: number | null;
  /** R14: the phone's copy of that day — the QR is only made into a time this phone still sees free */
  copy: LocalDayCopy;
  /** 📶 where this member is today — an offline QR is made only at an expo or on an event day */
  where: OfflinePlaceCopy | null;
  /** the client's details stay HERE, in the queued copy — never in the QR */
  clientName: string;
  clientContact?: string;
  clientNote?: string;
  /** gift codes picked from the last known balance (Add a client's gift) */
  gifts?: string[];
  giftsAsOf?: string | null;
};

/**
 * Make an offline client QR: a new random code id, signed by this phone's key, carrying the made-offline mark and no
 * personal data — and this phone's own copy queued (the date, and — with gifts — the client), so it counts here at once
 * (R14). Refused when the time is not free on this phone, or when the phone has no registered key yet (open the
 * dashboard online once).
 */
export async function makeOfflineQr(input: OfflineQrInput): Promise<{ url: string; codeId: string } | { refused: Exclude<LocalSlot, 'free'> | 'no_key' }> {
  if (!supplierOfflineSwitchOn() || !supplierOfflinePlace(input.member, manilaToday(), input.where)) throw new Error(OFFLINE_ONLY_IN_ITS_PLACES);
  const slot = await localSlotNow(input.member, input.shop, input.copy, input.time);
  if (slot !== 'free') return { refused: slot };
  const key = await readPhoneKey(input.shop, input.member);
  if (!key?.registered) return { refused: 'no_key' };
  const codeId = newOfflineCodeId();
  const token = await signOfflineQr(
    {
      codeId,
      deviceId: key.deviceId,
      shop: input.shop,
      member: await memberTagOf(input.member),
      date: input.date,
      time: input.time,
      poolId: input.poolId,
      services: input.services ?? [],
      totalPhp: input.totalPhp ?? null,
      firstPhp: input.firstPhp ?? null,
      madeOffline: true,
      phoneTime: new Date().toISOString(),
    },
    key.privateKey,
  );
  if (!token) return { refused: 'no_key' };
  const client = { client_name: input.clientName, client_contact: input.clientContact ?? '', client_note: input.clientNote ?? '' };
  await queueSupplierAction({
    shop: input.shop,
    member: input.member,
    kind: 'qr.booking',
    fields: { token, code_id: codeId, start_date: input.date, client_time: input.time ?? '', pool_id: input.poolId ?? '', ...client },
    where: input.where,
  });
  if (input.gifts && input.gifts.length > 0) {
    await queueSupplierAction({
      shop: input.shop,
      member: input.member,
      kind: 'client.add',
      fields: { ...client, gift: input.gifts, code_id: codeId },
      giftsAsOf: input.giftsAsOf ?? null,
      where: input.where,
    });
  }
  return { url: offlineQrUrl(input.origin, input.slug, token), codeId };
}

/** "Stop QR codes from this phone" (a Shop Manager, or the Branch Manager for that branch; anyone for their own). */
export async function stopPhone(shop: string, deviceId: string): Promise<boolean | null> {
  const r = await door('device.stop', { shop, device_id: deviceId });
  return r && r.op === 'device.stop' && r.ok ? r.stopped : null;
}

/* ── expo mode and the team ────────────────────────────────────────────────────────────────────────────────────── */

export async function claimDates(shop: string, start: string, end: string, poolId: string | null): Promise<SupplierOfflineReply | null> {
  if (!supplierOfflineSwitchOn()) return null;
  return door('holds.claim', { shop, start_date: start, end_date: end, pool_id: poolId ?? '' });
}

export async function releaseHold(shop: string, holdId: string): Promise<SupplierOfflineReply | null> {
  return door('holds.release', { shop, hold_id: holdId });
}

/** Settings › Offline and the teammates' line: holds, "last seen", the team's phones. */
export async function readTeamOffline(shop: string): Promise<SupplierOfflineReply | null> {
  return door('team.read', { shop });
}

/* ── sign-out ──────────────────────────────────────────────────────────────────────────────────────────────────── */

/**
 * 🧹 A DELIBERATE sign-out (after the R12 warning — the screens) wipes this phone's offline copy of the supplier's work:
 * the queue, the signing keys and the answers, together. A LOST session (an expired token, a password reset) never
 * wipes: the queue waits, scoped to its member and shop (review #2 item 2). The sign-out route stops the keys' rows.
 */
export async function wipeSupplierOfflineOnThisPhone(): Promise<void> {
  setSupplierMember(null);
  await wipeSupplierOffline().catch(() => undefined);
}
