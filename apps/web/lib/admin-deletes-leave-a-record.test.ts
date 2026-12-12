/**
 * Two admin deletions that left no record, found by the 10 Dec 2026 admin
 * support audit: approving a couple's removal request on /admin/event-deletions,
 * and deleting a verification document on /admin/verification-docs. Both now
 * write an append-only `admin_audit_log` row, and only once the thing is gone.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildVerificationDeleteAuditRow,
  performVerificationDelete,
  VERIFICATION_DOC_DELETED_ACTION,
} from './verification-docs';
import {
  buildEventDeleteAuditRow,
  EVENT_HARD_DELETE_ACTION,
} from './admin-event-delete-audit';

const KEY = 'vendors/vp-1/verification/dti.1700000000.pdf';
const OTHER = 'vendors/vp-2/verification/bir.1700000000.pdf';

function harness(read: { keys: Set<string>; error: string | null; complete: boolean }) {
  const deleted: string[] = [];
  const recorded: string[] = [];
  return {
    deleted,
    recorded,
    run: (opts: { deleteThrows?: boolean; recordThrows?: boolean } = {}) =>
      performVerificationDelete({
        key: KEY,
        readReferences: async () => read,
        deleteObject: async (k) => {
          if (opts.deleteThrows) throw new Error('r2 down');
          deleted.push(k);
        },
        recordDeleted: async (k) => {
          if (opts.recordThrows) throw new Error('audit insert refused');
          recorded.push(k);
        },
      }),
  };
}

test('a verification delete that happened is recorded once', async () => {
  const h = harness({ keys: new Set([OTHER]), error: null, complete: true });
  assert.equal(await h.run(), 'deleted');
  assert.deepEqual(h.deleted, [KEY]);
  assert.deepEqual(h.recorded, [KEY]);
});

test('a refused or failed verification delete records nothing', async () => {
  const refused = harness({ keys: new Set([KEY, OTHER]), error: null, complete: true });
  assert.equal(await refused.run(), 'inuse');
  assert.deepEqual(refused.recorded, []);

  const failed = harness({ keys: new Set([OTHER]), error: null, complete: true });
  assert.equal(await failed.run({ deleteThrows: true }), 'delete');
  assert.deepEqual(failed.recorded, [], 'no record of a wipe that did not happen');
});

test('a failed record never turns a real delete into a reported failure', async () => {
  const h = harness({ keys: new Set([OTHER]), error: null, complete: true });
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await h.run({ recordThrows: true }), 'deleted');
  } finally {
    console.error = original;
  }
  assert.deepEqual(h.deleted, [KEY]);
});

test('the verification record says whose paper, which slot, and who removed it', () => {
  const row = buildVerificationDeleteAuditRow({ key: KEY, adminUserId: 'admin-1' });
  assert.equal(row.action, VERIFICATION_DOC_DELETED_ACTION);
  assert.equal(row.target_id, KEY);
  assert.equal(row.actor_user_id, 'admin-1');
  assert.equal(row.area, 'verification');
  assert.equal(row.metadata.vendor_profile_id, 'vp-1');
  assert.equal(row.metadata.slot, 'dti');

  const noActor = buildVerificationDeleteAuditRow({ key: KEY, adminUserId: null });
  assert.equal(noActor.metadata.actor_resolved, false);
});

test('a requested removal names its request in the record', () => {
  const row = buildEventDeleteAuditRow({
    eventId: 'evt-1',
    adminUserId: 'admin-1',
    snapshot: null,
    media: null,
    reason: 'Refunded ₱2,499 by GCash',
    deletionRequestId: 'req-1',
  });
  assert.equal(row.action, EVENT_HARD_DELETE_ACTION);
  assert.equal(row.reason, 'Refunded ₱2,499 by GCash');
  assert.equal(row.metadata.deletion_request_id, 'req-1');

  const direct = buildEventDeleteAuditRow({
    eventId: 'evt-2',
    adminUserId: 'admin-1',
    snapshot: null,
    media: null,
  });
  assert.equal(direct.metadata.deletion_request_id, null);
});

test('approveEventDeletion snapshots before the delete and records after it', () => {
  const src = readFileSync(join(process.cwd(), 'app/admin/event-deletions/actions.ts'), 'utf8');
  const start = src.indexOf('export async function approveEventDeletion');
  assert.ok(start >= 0, 'approveEventDeletion not found');
  const next = src.indexOf('\nexport ', start + 1);
  const body = src.slice(start, next === -1 ? src.length : next);

  const snapshotAt = body.indexOf('snapshotEventForAudit(');
  const deleteAt = body.indexOf(".from('events')");
  const auditAt = body.indexOf("from('admin_audit_log')");
  assert.ok(snapshotAt >= 0, 'the celebration must be snapshotted');
  assert.ok(deleteAt >= 0, 'the celebration must still be deleted');
  assert.ok(auditAt >= 0, 'approving a removal must write admin_audit_log');
  assert.ok(snapshotAt < deleteAt, 'snapshot BEFORE the delete: afterwards nothing can name it');
  assert.ok(auditAt > deleteAt, 'record AFTER the delete: a refused delete records no wipe');
  assert.ok(body.includes('buildEventDeleteAuditRow('), 'use the shared row builder');
  assert.ok(body.includes('deletionRequestId: req.id'), 'the record names the request');
  assert.ok(body.includes('adminUserId,'), 'the record names the admin');
});
