// 🎟 The supplier's claim scanner, offline — drains the `supplier_scan` IndexedDB queue (owner 2026-10-28 EV3: "scans
// … QUEUE offline and sync later; double claims surfaced, never lost"; 2026-11-23: "Scanner … must work offline: the
// app does not function without it"). The same shape as the Check-in desk's `checkin-handler.ts`, one queue each.
//
// The scanner enqueues a scan here only when it could not reach the server (no signal, or the request failed on the
// way). The daemon replays it through the SHIPPED action (`supplierScan({ op: 'claim' })`) — the database still gives
// the number and still decides "Already claimed" / "Not a guest of this event"; nothing is decided on the phone.
//
// THE ENDINGS, none of them silent:
//   · recorded (claimed · ordered · received · served · added · picked up) → dequeued; "Back online · N sent" counts it.
//   · ALREADY claimed (another phone, or this one before the signal went) → dequeued, and a NOTE says so.
//   · NOT A GUEST of this event, no shot open, not ready yet, or REFUSED now → dequeued, and a NOTE says why.
//   · no signal / the request failed on the way → stays queued (`ok: false`); the next pass retries.
// A scan made by one account is only ever sent by that same account (`payload.viewer` must equal the account the
// scanner says is signed in, `setSupplierScanViewer`) — a second person on a shared phone never sends the first's.
// 🔒 The guest's code lives in the queued item only until it is sent (it is what the server checks); a note never
// keeps it — only the time, the service and what came back.

// TYPE-ONLY on purpose: the daemon is mounted on every page (the Maker too), so a value import of `@/lib/supplier-scan`
// would put the whole scan module in every first load (`scripts/check-maker-js-budget.mjs`).
import type { ScanAnswer } from '@/lib/supplier-scan';
import type { OfflineItem, SyncResult } from '../types';

/** 'manual' = a guest picked from Find by name: `token` then holds that guest's id, sent through the same claim op. */
export type SupplierScanVia = 'qr' | 'nfc' | 'manual';

export type SupplierScanPayload = {
  viewer: string;
  coverageId: number;
  /** The service as the scanner showed it ("Photo booth") — for the note, if one is needed. */
  service: string;
  /** The guest's 32-hex invitation code, as `parseGuestQrPayload` read it — or, via 'manual', the picked guest's id. */
  token: string;
  via: SupplierScanVia;
  /** When it was scanned (ISO). */
  scannedAt: string;
};

export type SupplierScanNote = {
  /** The queued item's id — one note per scan (the same guest scanned twice is two scans). */
  itemId: string;
  viewer: string;
  eventId: string;
  coverageId: number;
  service: string;
  scannedAt: string;
  kind: 'already' | 'refused' | 'gave-up';
  detail: string;
};

const NOTES_KEY = 'sn-offline-supplier-scan-notes:v1';
const MAX_NOTES = 200;

let activeViewer: string | null = null;

/** The scanner says who is signed in; only that account's queued scans are sent. */
export function setSupplierScanViewer(viewer: string | null): void {
  activeViewer = viewer;
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readAll(): SupplierScanNote[] {
  const s = storage();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s.getItem(NOTES_KEY) ?? '[]');
    return Array.isArray(parsed) ? (parsed as SupplierScanNote[]) : [];
  } catch {
    return [];
  }
}

function writeAll(notes: SupplierScanNote[]): void {
  try {
    storage()?.setItem(NOTES_KEY, JSON.stringify(notes.slice(-MAX_NOTES)));
  } catch {
    // Quota / private mode: the note cannot be kept — the scan's server outcome stands either way.
  }
}

export function recordSupplierScanNote(note: SupplierScanNote): void {
  writeAll([...readAll().filter((n) => n.itemId !== note.itemId), note]);
}

/** This account's notes for this event — what the scanner shows under "Needs a look". */
export function readSupplierScanNotes(viewer: string, eventId: string): SupplierScanNote[] {
  return readAll().filter((n) => n.viewer === viewer && n.eventId === eventId);
}

export function dismissSupplierScanNote(viewer: string, itemId: string): void {
  writeAll(readAll().filter((n) => !(n.viewer === viewer && n.itemId === itemId)));
}

function payloadOf(item: OfflineItem): Partial<SupplierScanPayload> {
  return (item.payload ?? {}) as Partial<SupplierScanPayload>;
}

/** "#0042" — the same label as `scanNumberLabel` in `lib/supplier-scan.ts` (kept here; see the type-only import above). */
function numberLabel(n: number): string {
  return `#${String(Math.max(0, Math.trunc(n))).padStart(4, '0')}`;
}

function clock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' });
  } catch {
    return '';
  }
}

/** The daemon gave up on an item (7 days / 50 tries): it is NOT dropped silently — a note says so. */
export function noteGaveUp(item: OfflineItem): void {
  const p = payloadOf(item);
  if (!p.viewer || !p.coverageId) return;
  const at = p.scannedAt ?? item.queued_at;
  recordSupplierScanNote({
    itemId: item.item_id,
    viewer: p.viewer,
    eventId: item.event_id,
    coverageId: p.coverageId,
    service: p.service ?? 'Your service',
    scannedAt: at,
    kind: 'gave-up',
    detail: `Scanned at ${clock(at)} but never reached Setnayan — scan them again.`,
  });
}

type ClaimSender = (req: {
  op: 'claim';
  eventId: string;
  coverageId: number;
  raw: string;
  via: SupplierScanVia;
}) => Promise<{ op: string; result?: unknown }>;

/** The shipped action — imported on use: the daemon module is also read where a server action cannot be (its unit
 *  tests, the admin page). */
const shippedClaim: ClaimSender = async (req) => (await import('@/app/_actions/supplier-scan-actions')).supplierScan(req);

export function syncOne(item: OfflineItem): Promise<SyncResult> {
  return syncOneWith(item, shippedClaim);
}

/** `syncOne` with the sender given — the unit test hands a stand-in for the server action. */
export async function syncOneWith(item: OfflineItem, sendClaim: ClaimSender): Promise<SyncResult> {
  const p = payloadOf(item);
  if (!p.viewer || p.viewer !== activeViewer) return { ok: false, error: 'Waiting for the account that scanned it.' };
  if (!p.token || !p.coverageId) return { ok: false, error: 'No guest on this scan.' };
  let reply: { op: string; result?: unknown };
  try {
    reply = await sendClaim({ op: 'claim', eventId: item.event_id, coverageId: p.coverageId, raw: p.token, via: p.via ?? 'qr' });
  } catch {
    return { ok: false, error: 'No signal — kept on this phone.' };
  }
  if (reply.op !== 'claim' || !reply.result) return { ok: false, error: 'Something stopped the scan — kept on this phone.' };
  const a = reply.result as ScanAnswer;
  const at = p.scannedAt ?? item.queued_at;
  const who = 'name' in a && a.name ? `${a.name} · ` : '';
  const note = (kind: SupplierScanNote['kind'], detail: string) =>
    recordSupplierScanNote({
      itemId: item.item_id,
      viewer: p.viewer!,
      eventId: item.event_id,
      coverageId: p.coverageId!,
      service: p.service ?? 'Your service',
      scannedAt: at,
      kind,
      detail,
    });
  switch (a.outcome) {
    case 'claimed':
    case 'ordered':
    case 'received':
    case 'served':
    case 'added':
    case 'picked_up':
      return { ok: true };
    case 'already':
    case 'in_session':
      note('already', `${who}Scanned at ${clock(at)} · already ${a.outcome === 'in_session' ? 'in this shot' : 'claimed'}${a.number != null ? ` · ${numberLabel(a.number)}` : ''} — nothing new was recorded.`);
      return { ok: true };
    case 'not_guest':
      note('refused', `Scanned at ${clock(at)} · not a guest of this event — nothing was recorded.`);
      return { ok: true };
    case 'not_ready':
      note('refused', `${who}Scanned at ${clock(at)} · ${numberLabel(a.number)} isn’t ready yet — tap Ready on it, then scan them again.`);
      return { ok: true };
    case 'no_session':
      note('refused', `Scanned at ${clock(at)} · no shot was open — tap New shot, then scan them again.`);
      return { ok: true };
    case 'unreadable':
      note('refused', `Scanned at ${clock(at)} · that code isn’t a guest’s invitation.`);
      return { ok: true };
    case 'refused':
      note('refused', `Scanned at ${clock(at)} · ${a.message}`);
      return { ok: true };
    case 'no_signal':
    case 'kept':
    case 'kept_again':
      return { ok: false, error: 'No signal — kept on this phone.' };
  }
}
