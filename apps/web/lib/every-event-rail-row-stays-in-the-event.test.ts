/**
 * 🧭 EVERY EVENT TAB AND RAIL ROW STAYS IN ITS EVENT (2 Dec 2026, live fault: Suppliers inside an event "jumped to the
 * supplier dashboard"). The phone bar and the tablet/desktop rail draw `customerBarItems`; the rail's one level more
 * is `eventRailSubRows`. Every address either opens — and every page a tab lights — is under `/dashboard/<eventId>`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { customerBarItems } from '@/app/dashboard/[eventId]/_components/customer-nav-config';
import { eventRailSubRows } from '@/lib/rail-sub-rows-event';
import type { EventStudioRow } from '@/lib/customer-menu';

const E = 'S89EVT-0000000001';
const BASE = `/dashboard/${E}`;
const inEvent = (href: string) => href === BASE || href.startsWith(`${BASE}/`) || href.startsWith(`${BASE}?`) || href.startsWith(`${BASE}#`);

const STUDIO = [
  { key: 'mood-board', href: `${BASE}/studio/mood-board`, name: 'Mood Board' },
  { key: 'palogo', href: `${BASE}/monogram`, name: 'Logo Maker' },
] as unknown as EventStudioRow[];

const CTXS = [
  {},
  { seatingEnabled: false },
  { studioRows: STUDIO },
  { phase: 'day_of' as never },
  { phase: 'after' as never },
  { storeShell: true },
  { websiteEnabled: false },
];

test('every event tab (phone bar = rail) opens and lights only pages of its event', () => {
  for (const ctx of CTXS) {
    const items = customerBarItems(E, ctx);
    assert.ok(items.length >= 3, `the bar drew tabs for ${JSON.stringify(ctx)}`);
    for (const it of items) {
      assert.ok(inEvent(it.href), `${it.key} opens ${it.href}, outside ${BASE}`);
      const lights = [...(Array.isArray(it.activeMatch) ? it.activeMatch : [it.activeMatch]), ...(it.activeMatchAlsoExact ?? [])];
      for (const m of lights) assert.ok(inEvent(m), `${it.key} lights ${m}, outside ${BASE}`);
    }
  }
});

test("every rail sub-row under every event tab opens a page of its event", () => {
  for (const ctx of CTXS) {
    const rows = eventRailSubRows(E, ctx);
    for (const [tab, list] of Object.entries(rows)) {
      for (const r of list) assert.ok(inEvent(r.href), `${tab} › ${r.label} opens ${r.href}, outside ${BASE}`);
    }
  }
});
