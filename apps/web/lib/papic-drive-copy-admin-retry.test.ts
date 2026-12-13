/**
 * The admin "Retry now" on stranded Drive copies (audit 10 Dec 2026, P0 item 5).
 * Executes the pure core; the action and server helper are checked by source,
 * since they import 'server-only'.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ADMIN_DRIVE_RETRY_ACTION,
  driveRetryKind,
  driveRetrySentence,
  strandedByEvent,
} from './papic-drive-copy-admin-retry';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('stranded copies group to one row per event, most stuck first', () => {
  const row = (eventId: string) => ({
    eventId, artifactType: 'raw', fileName: 'f.jpg', attemptCount: 10, lastErrorText: 'quota', lastErrorAt: null,
  });
  const out = strandedByEvent([row('a'), row('b'), row('b'), row('c'), row('b'), row('a')]);
  assert.deepEqual(out.map((e) => [e.eventId, e.count]), [['b', 3], ['a', 2], ['c', 1]]);
});

test('a missing Drive is said as not connected, never as nothing to do', () => {
  assert.equal(driveRetryKind({ uploaded: 0, failed: 0, remaining: 4 }), 'no_drive');
  assert.match(driveRetrySentence({ ok: true, kind: 'no_drive', uploaded: 0, failed: 0, remaining: 4 }), /not connected/);
  assert.equal(driveRetryKind({ uploaded: 0, failed: 0, remaining: 0 }), 'nothing');
});

test('every outcome has its own sentence', () => {
  assert.equal(driveRetryKind({ uploaded: 3, failed: 0, remaining: 0 }), 'landed');
  assert.equal(driveRetryKind({ uploaded: 3, failed: 1, remaining: 0 }), 'partial');
  assert.equal(driveRetryKind({ uploaded: 3, failed: 0, remaining: 2 }), 'partial');
  assert.equal(driveRetryKind({ uploaded: 0, failed: 5, remaining: 5 }), 'still_failing');
  const kinds = ['landed', 'partial', 'still_failing', 'no_drive', 'nothing'] as const;
  const said = new Set(kinds.map((kind) => driveRetrySentence({ ok: true, kind, uploaded: 2, failed: 1, remaining: 1 })));
  assert.equal(said.size, kinds.length);
  assert.match(driveRetrySentence({ ok: false, error: 'boom' }), /boom/);
});

test('the action checks the admin and the area before it uploads anything', () => {
  const src = read('app/admin/papic-storage/drive-retry-actions.ts');
  const gate = src.indexOf('requireAdminAction(');
  const area = src.indexOf('adminCanRefusal(');
  const work = src.indexOf('adminRetryStrandedDriveCopies(eventId');
  assert.ok(gate >= 0 && area > gate && work > area, 'admin gate, then area gate, then the retry');
});

test('the retry reaches past the sweep ceiling and leaves a record', () => {
  const src = read('lib/papic-drive-copy-admin-retry.server.ts');
  assert.ok(src.includes('attemptCap: Number.MAX_SAFE_INTEGER'), 'must reach rows past DRIVE_COPY_RETRY_CEILING');
  assert.ok(!src.includes('retryDue'), 'a person pressed: no back-off gate');
  assert.ok(src.includes("from('admin_audit_log')") && src.includes('ADMIN_DRIVE_RETRY_ACTION'), 'every press is logged');
  assert.ok(!/\.delete\(|\.update\(/.test(src), 'a retry deletes and resets nothing');
  assert.equal(ADMIN_DRIVE_RETRY_ACTION, 'drive_copy_retried_by_admin');
});

test('the stranded list offers the press per event', () => {
  const page = read('app/admin/papic-storage/page.tsx');
  assert.ok(page.includes('strandedByEvent(stranded.rows)') && page.includes('<DriveRetryRow'), 'one Retry now per event');
});
