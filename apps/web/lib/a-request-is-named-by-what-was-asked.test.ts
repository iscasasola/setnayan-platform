/**
 * 📋 A REQUEST IS NAMED BY WHAT WAS ASKED (walkthrough 29 Nov, N7). For Ana & Ben, the supplier's Today card said
 * "Mobile bar" while Clients said "Classic Photo Booth": Today printed the shop's FIRST listed category on every card,
 * Clients named the request (`requestedServices`). Today now reads `readAskedServiceNames`, which runs the same namer.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { requestedServices } from './supplier-event-lines';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('N7 · the namer names the card the couple asked for, not the shop’s first category', () => {
  const services = [
    { id: 'bar', name: 'Mobile bar', category: 'mobile_bar' },
    { id: 'booth', name: 'Classic Photo Booth', category: 'photo_booth' },
  ];
  const { requested } = requestedServices({
    plan: [{ service_id: 'booth', requested_service_ids: null, category: 'photo_booth' }],
    interests: [],
    services,
    labelOf: (k) => k,
  });
  assert.deepEqual(requested.map((s) => s.name), ['Classic Photo Booth']);
});

test('N7 · Today’s cards are named by readAskedServiceNames, never the shop’s first category', () => {
  const overview = code('lib/vendor-overview.ts');
  assert.doesNotMatch(overview, /primaryCategoryLabel|vendorCategory/, 'the shop’s first listed category is back on the cards');
  assert.match(overview, /readAskedServiceNames\(admin, vendorProfileId,/);
  assert.equal((overview.match(/category: requestLabel\(askedNames, /g) ?? []).length, 2, 'the inquiry card and the booked row both name the request');
  const reader = code('lib/supplier-event-lines.server.ts');
  const lean = reader.slice(reader.indexOf('export async function readAskedServiceNames'));
  assert.match(lean, /requestedServices\(\{ plan, interests, services, labelOf: displayServiceLabel \}\)/, 'Today must name requests with the namer Clients uses');
});
