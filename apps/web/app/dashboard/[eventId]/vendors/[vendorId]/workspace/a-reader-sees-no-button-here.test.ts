/**
 * 👀 THE SUPPLIER'S PAGE FOR SOMEBODY WHO ONLY READS SUPPLIERS: the figures, the changes, the handover and the meetings,
 * without one form or button the server would refuse. The hosts' page is unchanged.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Module from 'node:module';
import React, { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoaderOverlayProvider } from '@/components/sd-loader';
import { ToastProvider } from '@/app/_components/toast/toast-provider';
import { ChatReadOnly } from '@/app/_components/chat/chat-read-only';
import { pickedSupplierMenuFor, visiblePickedSupplierPage } from './_components/picked-supplier-menu';

(globalThis as unknown as { React: unknown }).React = React;
// The cards import their server actions, which are server-only; nothing here presses one.
const Mod = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = Mod._load;
Mod._load = (request, ...rest) => (/(?:\/actions|^server-only)$/.test(request) ? {} : load(request, ...rest));
/* eslint-disable @typescript-eslint/no-require-imports -- after the stub above, on purpose */
const { ChangeOrderTrail } = require('./_components/change-order-trail') as typeof import('./_components/change-order-trail');
const { HandoverInbox } = require('./_components/handover-inbox') as typeof import('./_components/handover-inbox');
const { CostsForm, CostsSubmit } = require('./_components/costs-form') as typeof import('./_components/costs-form');
const { VendorItemizationCard } = require('../../../_components/vendor-itemization-card') as typeof import('../../../_components/vendor-itemization-card');
/* eslint-enable @typescript-eslint/no-require-imports */

const draw = (value: boolean, node: ReactNode) => renderToStaticMarkup(h(LoaderOverlayProvider, null, h(ToastProvider, null, h(ChatReadOnly, { value, children: node }))));

const orders = (['vendor', 'couple'] as const).map((raised_by, i) => ({
  change_order_id: `c${i}`,
  raised_by,
  status: 'proposed',
  title: `Change ${i}`,
  description: null,
  delta_amount_php: 1500,
  proposed_due_date: null,
  decline_reason: null,
  created_at: '2026-12-01T00:00:00Z',
}));

test('changes: read by everybody, proposed and answered by the hosts', () => {
  const trail = h(ChangeOrderTrail, { eventId: 'e', vendorId: 'v', vendorName: 'Lab Florist', changeOrders: orders as never });
  const host = draw(false, trail);
  for (const w of ['Propose a change', 'Accept', 'Decline', 'Withdraw', 'You proposed']) assert.ok(host.includes(w), `the hosts lost "${w}"`);
  const reader = draw(true, trail);
  assert.ok(reader.includes('Change 0') && reader.includes('Change 1') && reader.includes('The hosts proposed'));
  for (const w of ['Propose a change', '>Accept<', 'Decline<', 'Withdraw<', 'You proposed']) assert.ok(!reader.includes(w), `a reader is shown "${w}"`);
});

test('the handover: a reader opens it and does not confirm it', () => {
  const inbox = h(HandoverInbox, {
    eventId: 'e',
    vendorId: 'v',
    vendorName: 'Lab Florist',
    canAdvanceToDelivered: true,
    handovers: [{ handover_id: 'h', kind: 'gallery_link', label: null, payload: 'https://example.com', status: 'delivered', delivered_at: null, couple_acknowledged_at: null } as never],
  });
  assert.ok(draw(false, inbox).includes('Confirm receipt'));
  const reader = draw(true, inbox);
  assert.ok(reader.includes('Open album') && reader.includes('Not confirmed yet'));
  assert.ok(!/Confirm receipt<|type="checkbox"|Awaiting your/.test(reader));
});

test('the costs: the same figures, not to be typed over and with no Save', () => {
  const costs = h(CostsForm, {
    children: [h('input', { key: 'a', name: 'total_cost_php', defaultValue: '500' }), h(CostsSubmit, { key: 'b', children: 'Save costs' })],
  });
  assert.ok(/<form/.test(draw(false, costs)) && draw(false, costs).includes('Save costs'));
  const reader = draw(true, costs);
  assert.match(reader, /<fieldset disabled/);
  assert.ok(reader.includes('500') && !reader.includes('Save costs') && !reader.includes('<form'));
});

test('the lines and payments: read by everybody the hosts show the amounts to, written by the hosts', () => {
  const summary = {
    vendor: { vendor_id: 'v', vendor_name: 'Lab Florist', category: 'florist', status: 'contracted', marketplace_vendor_id: null },
    lineItems: [],
    payments: [],
    itemizedTotal: 1000,
    agreedBeforeChanges: 1000,
    paidTotal: 0,
    priceSource: 'manual',
    vendorControlledItems: [],
    paymentsMeasured: true,
    lineItemsMeasured: true,
  } as never;
  const card = (readOnly: boolean, extra = {}) =>
    draw(false, h(VendorItemizationCard, { summary: { ...(summary as object), ...extra } as never, eventId: 'e', variant: 'embed', readOnly }));
  const host = card(false);
  assert.ok(host.includes('<form') && host.includes('Log a payment') && host.includes('Add line item'));
  // An empty heading says nothing: somebody who only reads is told there is nothing yet, whoever set the price.
  for (const extra of [{}, { priceSource: 'service', agreedTotalStands: true }]) assert.ok(card(true, extra).includes('No line items yet.'), JSON.stringify(extra));
  for (const extra of [{}, { priceSource: 'pending' }, { priceSource: 'service', agreedTotalStands: true }, { noAgreedTotal: true }]) {
    const reader = card(true, extra);
    assert.ok(reader.includes('No payments logged yet.'));
    assert.doesNotMatch(reader, /<form|<button|<details|<input|record one below|in chat|Ask them|Log a payment/, JSON.stringify(extra));
  }
});

test('Report is offered to the hosts, and its address lands somewhere for everybody else', () => {
  const menu = pickedSupplierMenuFor({ chat: true, report: false });
  assert.ok(!menu.some((m) => m.id === 'report'));
  assert.equal(visiblePickedSupplierPage('report', menu), 'chat');
  assert.ok(pickedSupplierMenuFor({ chat: true, report: true }).some((m) => m.id === 'report'));
});

test('somebody who accepted nothing is not told they did, and a door they only read through says Open', () => {
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), 'utf8');
  assert.ok(page.includes("{reads ? 'Open' : 'Manage'}"));
  assert.ok(page.includes("{isHost ? 'the quote you accepted' : 'the accepted quote'}"));
  assert.ok(page.includes("title={isHost ? 'The quote you accepted' : 'The accepted quote'}"));
});

test('the page asks the server’s own rules, and a check that did not answer draws it as before', () => {
  const page = readFileSync(join(process.cwd(), 'app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), 'utf8');
  assert.match(page, /const isHost = await mayAnswerQuotes\(supabase, eventId\);/);
  assert.match(page, /const reads = partRefusal !== null && partRefusal !== LIMITED_HELPER_CHECK_FAILED;/);
  assert.equal(page.match(/<ChatReadOnly value=\{reads\}>/g)?.length, 2, 'one of the two layouts does not say who only reads');
  assert.match(page, /readOnly=\{!isHost\}/, 'the lines and payments are the hosts’ to write');
});
