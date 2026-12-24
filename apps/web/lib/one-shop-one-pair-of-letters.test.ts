/**
 * 🔤 ONE SHOP, ONE PAIR OF LETTERS. Walk of 24 Dec 2026: the same shop was "RC" in its chapter and "RP" on the couple's
 * list, because each screen had its own rule (first and last word here, first two words there). Every screen that marks
 * a shop with no logo asks `shopInitials`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { deriveVendorInitials } from '@/app/_components/vendor-avatar';
import { initialsOf as budgetInitials } from '@/lib/budget-page-view';
import { initialsForSupplierName } from '@/lib/conversation-list';
import { initialsOf as dayInitials } from '@/lib/day-list';
import { shopInitials } from '@/lib/shop-initials';
import { supplierInitials } from '@/lib/story-suppliers';
import { initialsOf as teamInitials } from '@/lib/your-team-rows';

const RULES = { deriveVendorInitials, budgetInitials, initialsForSupplierName, dayInitials, supplierInitials, teamInitials };

test('a shop is the same two letters on every screen', () => {
  for (const name of ['Rehearsal Photographer Co.', 'Kusina ni Tita', 'Emcee', 'Saysay Live Band (FIXTURE)', '& Co Events'])
    for (const [rule, initials] of Object.entries(RULES)) assert.equal(initials(name), shopInitials(name), `${rule}: ${name}`);
});

test('the screens that wrote their own rule ask the shared one', () => {
  for (const [file, call] of [
    ['app/dashboard/[eventId]/schedule/_components/chapters-host.tsx', 'shopInitials(s.name)'],
    ['app/dashboard/[eventId]/details/_components/governed-fields.tsx', 'return shopInitials(name'],
    ['app/_components/account-switcher/account-switcher.tsx', 'shopInitials(shop.name)'],
    ['app/_components/chat-message-stream.tsx', 'shopInitials(counterpartyLabel)'],
    ['lib/check-a-date.server.ts', 'return shopInitials(name'],
  ] as const) {
    const src = readFileSync(file, 'utf8');
    assert.ok(src.includes("from '@/lib/shop-initials'"), `${file} no longer imports the shared rule`);
    assert.ok(src.includes(call), `${file} no longer calls ${call}`);
    assert.ok(!/function shopInitials/.test(src), `${file} has its own copy again`);
  }
});
