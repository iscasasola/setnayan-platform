/**
 * 📌 BOOKED IS ONE SET (walkthrough 27 Nov, C2 · owner 29 Nov). "Booked" — the `event_vendors.status` values that
 * mean the couple has a booking — is written down ONCE, in `lib/booked-status.ts`
 * (`BOOKED_EVENT_VENDOR_STATUSES` · `isBookedStatus`). Every other module re-exports it or asks the test.
 *
 * Three checks:
 *   1. the eight copies the walkthrough named now read the one leaf and keep no set of their own;
 *   2. no source outside the leaf hand-types the four statuses, except the files in `STILL_TO_MOVE` — a list that
 *      may only SHRINK: a new copy fails, and a file that stops copying must leave the list;
 *   3. the two counts name their unit (owner ruling C2): Home says "N of M categories booked", the schedule tile
 *      says "N suppliers without a time".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

import { BOOKED_EVENT_VENDOR_STATUSES, isBookedStatus } from './booked-status';
import { BOOKED_EVENT_VENDOR_STATUSES as COORDINATOR_SET, isBookedEventVendorStatus } from './coordinator-trade';
import { BOOKED_VENDOR_STATUSES as SEATING_SET } from './vendors';
import { BOOKED_VENDOR_STATUSES as DELETION_SET } from './event-deletion-gate';
import { CONFIRMED_VENDOR_STATUSES } from './events';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/**
 * The four statuses, in the order every copy wrote them. Spaces and line breaks between them do not matter. A list
 * that starts earlier ('shortlisted', …) is the whole `vendor_status` enum or "on the couple's list" — another fact.
 */
const HAND_TYPED_SET = /(?<!'shortlisted',\s*)'contracted',\s*'deposit_paid',\s*'delivered',\s*'complete'/;

/** The eight copies the 27 Nov walkthrough named (C2). Each now reads the one leaf. */
const MOVED: Record<string, RegExp> = {
  'lib/coordinator-trade.ts': /from '\.\/booked-status'/,
  'lib/booked-by-payment.ts': /from '\.\/booked-status'/,
  'lib/vendors.ts': /from '@\/lib\/booked-status'/,
  'lib/event-deletion-gate.ts': /from '\.\/booked-status'/,
  'lib/vendor-activity.ts': /from '@\/lib\/booked-status'/,
  'lib/answers-desk.ts': /from '\.\/booked-status'/,
  'lib/events.ts': /from '@\/lib\/booked-status'/,
  'lib/suppliers-build.ts': /from '\.\/booked-status'/,
};

/**
 * Copies found on 29 Nov that the C2 scope did not reach. Each still hand-types the four statuses. Move one to the
 * leaf, then delete its line here. NEVER add a line: a new screen imports `isBookedStatus` instead.
 */
const STILL_TO_MOVE = new Set<string>([
  'app/api/v1/vendor/bookings/route.ts',
  'app/dashboard/[eventId]/_components/event-dashboard.tsx',
  'app/dashboard/[eventId]/_components/nikah-imam.ts',
  'app/dashboard/[eventId]/studio/playlist/page.tsx',
  'app/dashboard/[eventId]/vendors/[vendorId]/review/actions.ts',
  'app/dashboard/[eventId]/vendors/[vendorId]/review/page.tsx',
  'app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/promote-coordinator-card.tsx',
  'app/dashboard/[eventId]/vendors/_actions/reuse-actions.ts',
  'app/dashboard/[eventId]/vendors/_components/build-locked.tsx',
  'app/dashboard/[eventId]/vendors/_components/plan-budget-accordion.tsx',
  'app/dashboard/[eventId]/vendors/build-3state-actions.ts',
  'app/vendor-dashboard/clients/[eventId]/script-actions.ts',
  'lib/admin/suppliers-to-review.ts',
  'lib/badge-earned.server.ts',
  'lib/booking-fee-mint.server.ts',
  'lib/chat-lock-booking.ts',
  'lib/checklist-budget.ts',
  'lib/couple-booked-and-settled.ts',
  'lib/date-change.server.ts',
  'lib/favorites.ts',
  'lib/lock-impact-inputs.ts',
  'lib/officiant-auto-resolve.ts',
  'lib/papic-supplier-way-in.ts',
  'lib/pax.ts',
  'lib/people-with-access.server.ts',
  'lib/reusable-bookings.server.ts',
  'lib/reusable-bookings.ts',
  'lib/setnayan-ai-cockpit.ts',
  'lib/supplier-night-before-email.ts',
  'lib/supplier-where.ts',
  'lib/their-event.server.ts',
  'lib/vendor-addon-first5-free.ts',
  'lib/vendor-manpower-reads.ts',
  'lib/vendor-overview-desk-reads.ts',
  'lib/vendors-plan-budget.ts',
]);

const LEAF = 'lib/booked-status.ts';

function sources(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name) || /\.lab\.tsx$/.test(name) || name.endsWith('.d.ts')) continue;
      const rel = relative(WEB, full).split('\\').join('/');
      if (rel.startsWith('app/dev/')) continue;
      out.push(rel);
    }
  };
  for (const top of ['app', 'lib', 'components']) walk(join(WEB, top));
  return out;
}

test('C2 · every old name is the one set, and the old helper is the one test', () => {
  for (const [name, set] of Object.entries({ COORDINATOR_SET, SEATING_SET, DELETION_SET, CONFIRMED_VENDOR_STATUSES })) {
    assert.equal(set, BOOKED_EVENT_VENDOR_STATUSES, `${name} is a second array, not the one set`);
  }
  assert.equal(isBookedEventVendorStatus, isBookedStatus, 'isBookedEventVendorStatus is a second test');
});

test('C2 · the eight named copies read the leaf and hand-type nothing', () => {
  for (const [file, importsLeaf] of Object.entries(MOVED)) {
    const src = code(file);
    assert.match(src, importsLeaf, `${file} must import the one booked reader`);
    assert.doesNotMatch(src, HAND_TYPED_SET, `${file} grew its own booked set back`);
    assert.doesNotMatch(src, /\b(?:FINALIZED_STATUSES|BOOKED_FOR_COMPLETION|LOCKED)\.has\(/, `${file} keeps a private booked set`);
  }
});

test('C2 · no new copy of the booked set anywhere (the list of leftovers only shrinks)', () => {
  const copies = new Set<string>();
  for (const rel of sources()) {
    if (rel === LEAF) continue;
    if (HAND_TYPED_SET.test(code(rel))) copies.add(rel);
  }
  const fresh = [...copies].filter((f) => !STILL_TO_MOVE.has(f)).sort();
  assert.deepEqual(fresh, [], `new copy of the booked statuses — import isBookedStatus / BOOKED_EVENT_VENDOR_STATUSES from '@/lib/booked-status' instead`);
  const gone = [...STILL_TO_MOVE].filter((f) => !copies.has(f)).sort();
  assert.deepEqual(gone, [], 'these files no longer copy the set — delete their lines from STILL_TO_MOVE');
});

test('C2 · each count names its unit (owner: keep both, name the unit)', () => {
  const faces = code('app/dashboard/[eventId]/_components/home-control-faces.ts');
  assert.match(faces, /`of \$\{n\(s\.of\)\} categories booked`/, 'Home counts categories and must say so');
  assert.match(faces, /'supplier' : 'suppliers'\} without a time`/, 'the schedule tile counts suppliers and must say so');
  const row = code('app/dashboard/[eventId]/_components/home-control-row.tsx');
  assert.match(row, /`\$\{formatCount\(s\.booked\)\} of \$\{formatCount\(s\.of\)\} categories booked`/);
  assert.doesNotMatch(row, /of \$\{formatCount\(s\.of\)\} booked`/, 'a bare "N of M booked" leaves the unit to a guess');
  const dash = code('app/dashboard/[eventId]/_components/event-dashboard.tsx');
  assert.match(dash, /of \$\{formatCount\(totalLockableCategories\)\} categories booked`/);
});
