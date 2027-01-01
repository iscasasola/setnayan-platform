import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React, { isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

(globalThis as unknown as { React: unknown }).React = React;
type Standing = { role: string; duty: string; branchId: null } | null;
let standing: Standing | 'down' = null;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/auth')) return { getCurrentUser: async () => ({ id: 'u' }) };
    if (request.endsWith('lib/supabase/server')) return { createClient: async () => ({}) };
    if (request.endsWith('lib/vendor-role'))
      return {
        resolveVendorStanding: async () => {
          if (standing === 'down') throw new Error('down');
          return standing;
        },
      };
    return load.call(this, request, ...rest);
  };
}
const { shopPageLock } = require('./_components/shop-page-lock') as typeof import('./_components/shop-page-lock');
const as = async (role: string, duty: string, ...a: Parameters<typeof shopPageLock>) => {
  standing = { role, duty, branchId: null };
  const shut = await shopPageLock(...a);
  return isValidElement(shut) ? renderToStaticMarkup(shut) : null;
};

test('a Helper and Event Crew read who opens the shop’s pages', async () => {
  const html = await as('viewer', 'helper', 'Service cards');
  assert.match(html!, /<h1[^>]*>Service cards<\/h1>/);
  assert.match(html!, /Your role, Helper, doesn’t open the shop page, cards and photos\./);
  assert.match(html!, /Ask a Shop Manager or Marketing/);
  assert.ok(await as('viewer', 'event_crew', 'Shop'));
});

test('everybody else keeps what they have', async () => {
  for (const [role, duty] of [['owner', 'shop_manager'], ['admin', 'shop_manager'], ['viewer', 'marketing'], ['agent', 'account_manager'], ['agent', 'branch_manager']] as const) assert.equal(await as(role, duty, 'Shop'), null, duty);
  assert.ok(await as('viewer', 'marketing', 'Your plan', 'plan'), 'the plan is not Marketing’s');
  standing = 'down';
  assert.equal(await shopPageLock('Shop'), null, 'a role that was not read is not told that it may not');
});

test('the lock is the first thing each of the shop’s own pages asks', () => {
  const pages = ['activities', 'attributes', 'collections', 'collections/albums', 'creators', 'deep-search', 'moodboard-library', 'packages', 'packages/[packageId]', 'partnerships', 'profile', 'repertoire', 'services', 'services/[serviceId]', 'services/new', 'services/new/[category]', 'services/requests', 'services/their-work', 'shop', 'shop/promote', 'shop/qrs/[code]', 'shop/store', 'shop/store/[shelf]', 'shop/store/[shelf]/[item]', 'spaces', 'subscription', 'website'];
  for (const p of pages) {
    const src = readFileSync(path.join(__dirname, p, 'page.tsx'), 'utf8');
    const body = src.slice(src.indexOf('export default async function'));
    assert.match(body, /\) ?(?:: [^\n{]+)?\{\n  const shut = await shopPageLock\('[^)]+\);\n  if \(shut\) return shut;\n/, p);
  }
});
