/**
 * 🧭 A TAB KEEPS AND OPENS ONLY ITS OWN PAGES (2 Dec 2026, live fault: "there is an error on the suppliers menu on the
 * event. it jumped to the supplier dashboard"). The bar's tab memory writes `window.location`, which can already be the
 * next area's address while the old bar is still mounted. A kept view the tab does not light is never kept or followed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { saveTabView, tabDoor, tabOwnsView, type TabStore } from './tab-memory';
import { customerBarItems } from '@/app/dashboard/[eventId]/_components/customer-nav-config';

const E = 'S89EVT-0000000001';
const items = customerBarItems(E);
const suppliers = items.find((i) => i.key === 'explore')!;

function memStore(): TabStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

test("the event's Suppliers tab owns its own pages and never the supplier dashboard", () => {
  assert.ok(suppliers, 'the event bar has its Suppliers tab');
  for (const own of [`/dashboard/${E}/vendors`, `/dashboard/${E}/vendors/categories?x=1`, `/dashboard/${E}/messages`, `/dashboard/${E}/contracts`]) {
    assert.ok(tabOwnsView(own, suppliers), `${own} is Suppliers' own page`);
  }
  for (const foreign of ['/vendor-dashboard', '/vendor-dashboard/clients', '/dashboard', `/dashboard/OTHER/vendors`, '//evil.example/x', 'https://x']) {
    assert.equal(tabOwnsView(foreign, suppliers), false, `${foreign} is not the Suppliers tab's page`);
  }
});

test('no event tab owns a page outside its event', () => {
  for (const it of items) {
    assert.equal(tabOwnsView('/vendor-dashboard', it), false, `${it.key} must not keep /vendor-dashboard`);
    assert.ok(tabOwnsView(it.href, it), `${it.key} owns its own door ${it.href}`);
  }
});

test('a foreign view kept in storage is not followed: the bar draws the tab\'s own address', () => {
  const s = memStore();
  // What the race wrote: the Suppliers tab's key, the next area's address.
  saveTabView(s, suppliers.href, { href: '/vendor-dashboard', y: 0 });
  const door = tabDoor(s, suppliers.href);
  assert.equal(door, '/vendor-dashboard', 'the store holds the bad view (the premise)');
  assert.equal(tabOwnsView(door, suppliers), false);
  const src = readFileSync(path.join(__dirname, 'bottom-nav.tsx'), 'utf8');
  assert.match(src, /tabForgets\(door, it\.forgets\) \|\| !tabOwnsView\(door, it\) \? it\.href : door/, 'the door falls back to the tab\'s own address');
  assert.match(src, /if \(!tabOwnsView\(here\(\), activeItemRef\.current\)\) return;/, 'the scroll save keeps only an owned page');
  assert.match(src, /if \(activeTab && tabOwnsView\(at, active\)\) saveTabView/, 'the page save keeps only an owned page');
  assert.match(src, /if \(activeTab && tabOwnsView\(here\(\), activeItemRef\.current\)\) saveTabView/, 'the tap save keeps only an owned page');
});

test("My Home's tabs still keep their own views (they share /dashboard and light by ?seg=)", async () => {
  const { accountBarItems } = await import('@/lib/account-bar-items');
  const bar = accountBarItems(['home', 'people', 'memories', 'discover'], { seg: null, hasShop: true });
  for (const it of bar) {
    assert.ok(tabOwnsView(it.href, it), `${it.key} owns its own door ${it.href}`);
    if (it.key !== 'discover') assert.equal(tabOwnsView('/vendor-dashboard', it), false, `${it.key} must not keep the shop`);
  }
});
