'use client';

// 🎟 The supplier claim scanner's side of the offline queue. A thin layer over the SHIPPED offline daemon
// (`lib/offline/db.ts` + `lib/offline/sync-daemon.ts`), the same shape as the Check-in desk's `checkin-queue.ts` —
// the scanner has no queue of its own; a scan made with no signal is an `OfflineItem` in the daemon's `supplier_scan`
// store, and it is sent by the daemon's `triggerSyncNow()`. Lazy-loaded by the scanner (`import()`), so none of this
// is in the console's first load.

import { dequeueOfflineItem, enqueueOfflineItem, listOfflineItems } from './db';
import { triggerSyncNow } from './sync-daemon';
import { setSupplierScanViewer, type SupplierScanPayload, type SupplierScanVia } from './service-handlers/supplier-scan-handler';

export { readSupplierScanNotes, dismissSupplierScanNote, type SupplierScanNote } from './service-handlers/supplier-scan-handler';

export type QueuedSupplierScan = { itemId: string; coverageId: number; token: string; scannedAt: string };

export async function queueSupplierScan(input: {
  viewer: string;
  eventId: string;
  coverageId: number;
  service: string;
  token: string;
  via: SupplierScanVia;
}): Promise<QueuedSupplierScan> {
  const scannedAt = new Date().toISOString();
  const payload: SupplierScanPayload = {
    viewer: input.viewer,
    coverageId: input.coverageId,
    service: input.service,
    token: input.token,
    via: input.via,
    scannedAt,
  };
  const itemId = await enqueueOfflineItem('supplier_scan', { event_id: input.eventId, payload, queued_at: scannedAt });
  return { itemId, coverageId: input.coverageId, token: input.token, scannedAt };
}

/** This account's unsent scans for this event (every service), oldest first. */
export async function queuedSupplierScans(viewer: string, eventId: string): Promise<QueuedSupplierScan[]> {
  const items = await listOfflineItems('supplier_scan');
  return items
    .filter((i) => i.event_id === eventId && (i.payload as Partial<SupplierScanPayload>).viewer === viewer)
    .map((i) => {
      const p = i.payload as Partial<SupplierScanPayload>;
      return { itemId: i.item_id, coverageId: Number(p.coverageId ?? 0), token: String(p.token ?? ''), scannedAt: String(p.scannedAt ?? i.queued_at) };
    })
    .filter((q) => q.token && q.coverageId > 0)
    .sort((a, b) => (a.scannedAt < b.scannedAt ? -1 : 1));
}

/** An unsent scan taken back on this phone — out of the queue before it is ever sent. */
export async function unqueueSupplierScan(itemId: string): Promise<void> {
  await dequeueOfflineItem('supplier_scan', itemId);
}

/** Send what this account has queued (the daemon's own pass over every queue). Returns how many scans left. */
export async function sendQueuedSupplierScans(viewer: string): Promise<number> {
  setSupplierScanViewer(viewer);
  const summary = await triggerSyncNow();
  return summary.find((s) => s.service === 'supplier_scan')?.synced ?? 0;
}
