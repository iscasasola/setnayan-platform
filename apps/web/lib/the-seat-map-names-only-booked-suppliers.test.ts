/**
 * 📌 THE SEAT MAP NAMES ONLY THE SUPPLIERS THE COUPLE BOOKED (walkthrough 29 Nov 2026, N10; a guest's card › "As Marco
 * will see it").
 *
 * The fault, on the owner's own event: the map named Saysay Live Band and Tagay Mobile Bar, two suppliers the couple was
 * still only CONSIDERING, because their booths were linked to them and `fetchBooths` attached any linked supplier. And
 * Alon Films — booked, with no booth on the plan — appeared nowhere.
 *
 * Now a booth carries its supplier only when `isBookedStatus` (lib/booked-status.ts) says the couple booked them, in the
 * one booth reader every map uses (the host's editor, the guest's own seat page, the 3D venue, the export); and the
 * card's preview lists every booked supplier by name, through the booth picker's own booked read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchBooths } from '@/lib/seating';
import { boothHasSupplier } from '@/lib/booth-card-from-row';
import { BOOKED_VENDOR_STATUSES } from '@/lib/vendors';
import { BOOKED_EVENT_VENDOR_STATUSES } from '@/lib/booked-status';
import { stripComments } from '@/lib/strip-comments';

const booth = (id: string, label: string, ev: { vendor_name: string; status: string } | null) => ({
  booth_id: id,
  event_id: 'e',
  booth_type: 'custom',
  label,
  x_pos: 10,
  y_pos: 10,
  sort_order: 0,
  zone: 'reception',
  event_vendor_id: ev ? `v-${id}` : null,
  offerings: null,
  event_vendors: ev ? { ...ev, category: 'band_dj', marketplace_vendor_id: null, vendor_profiles: null } : null,
});

// A stand-in client: the booth read answers the rows; the per-event branding RPC answers nothing.
const client = (rows: unknown[]) => {
  const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok) };
  return { from: () => chain, rpc: async () => ({ data: [], error: null }) } as unknown as SupabaseClient;
};

test('a booth names its supplier only once the couple has BOOKED them', async () => {
  const rows = await fetchBooths(
    client([
      booth('b1', 'Live Band', { vendor_name: 'Saysay Live Band', status: 'considering' }),
      booth('b2', 'Mobile Bar', { vendor_name: 'Tagay Mobile Bar', status: 'shortlisted' }),
      booth('b3', 'Lights & Sound', { vendor_name: 'Ilaw Productions', status: 'contracted' }),
      booth('b4', 'Buffet', { vendor_name: 'Hain Catering', status: 'deposit_paid' }),
      booth('b5', 'Dessert Bar', null),
    ]),
    'e',
  );
  const named = rows.filter(boothHasSupplier).map((b) => b.vendor?.vendor_name);
  assert.deepEqual(named, ['Ilaw Productions', 'Hain Catering'], 'a supplier still being considered is named on the map');
  // The booth itself stays on the plan, by its own label.
  assert.deepEqual(rows.map((b) => b.label), ['Live Band', 'Mobile Bar', 'Lights & Sound', 'Buffet', 'Dessert Bar']);
});

test('the booth read asks for the status it decides on, and decides with the ONE booked test', () => {
  const src = stripComments(readFileSync(join(__dirname, 'seating.ts'), 'utf8'));
  const fn = src.slice(src.indexOf('export async function fetchBooths('), src.indexOf('// --- wayfinding signs'));
  assert.match(fn, /event_vendors\(vendor_name,category,status,/, 'the booth read no longer reads the booking status');
  assert.match(fn, /isBookedStatus\(linked\.status\)/, 'a booth attaches a supplier without asking whether they are booked');
  assert.deepEqual([...BOOKED_VENDOR_STATUSES], [...BOOKED_EVENT_VENDOR_STATUSES], 'two booked sets again');
  assert.equal(BOOKED_VENDOR_STATUSES, BOOKED_EVENT_VENDOR_STATUSES, 'vendors.ts types its own booked list again');
});

test('the guest card lists every booked supplier — a booked supplier with no booth too — and a refused read is said', () => {
  const act = stripComments(readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'guests', 'seat-view-actions.ts'), 'utf8'));
  assert.match(act, /fetchBookedVendorsForBooths\(supabase, eventId\)\.catch\(\(\) => null\)/, 'the preview no longer reads the booked suppliers');
  assert.match(act, /booked === null \? \{ message: 'booked suppliers' \} : null/, 'a refused booked read draws an empty list as if there were none');
  assert.match(act, /suppliers: \[\.\.\.new Set\(\(booked \?\? \[\]\)\.map\(\(v\) => v\.vendor_name\)\)\]/);
  const card = stripComments(readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'guests', '_components', 'guest-seat-preview.tsx'), 'utf8'));
  assert.match(card, /Booked suppliers: \{p\.suppliers\.join\(' · '\)\}/, 'the card no longer lists the booked suppliers');
});
