/**
 * the-chapters-ask-never-chains.test.ts — walkthrough 29 Nov (2c3128b), N1: on `E/vendors?tab=budget` the
 * "Which chapters will they serve?" sheet opened for each booked supplier in turn — "Not now" and ✕ only opened the
 * next one. Closing must close: ONE sheet per visit, and a supplier once asked is not asked again on the next visit.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { whereAskAnswered, whereAskRow, type SupplierWhere } from '@/lib/supplier-where';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

const needs = (): SupplierWhere => ({ kind: 'set', picked: [], names: '', needsOne: true, options: [{ key: 'r', label: 'Reception' }], inHouse: [] });
const has = (): SupplierWhere => ({ kind: 'set', picked: ['r'], names: 'Reception', needsOne: false, options: [{ key: 'r', label: 'Reception' }], inHouse: [] });
const ROWS = [
  { vendorId: 'a', where: has() },
  { vendorId: 'b', where: needs() },
  { vendorId: 'c', where: needs() },
  { vendorId: 'd', where: needs() },
];

test('the first visit asks about ONE supplier — the first on no chapter', () => {
  assert.equal(whereAskRow(ROWS, new Set(), false)?.vendorId, 'b');
});

test('Not now / ✕ closes the sheet — the next supplier does not open behind it', () => {
  const asked = whereAskAnswered(ROWS, new Set(), { kind: 'closed' });
  assert.equal(whereAskRow(ROWS, asked, true), null, 'the sheet re-opened in the same visit');
  // …and the next visit does not walk down the line either.
  assert.equal(whereAskRow(ROWS, asked, false), null, 'the next visit opened it for the next supplier');
});

test('Confirm answers the one it saved; nothing else opens this visit', () => {
  const asked = whereAskAnswered(ROWS, new Set(), { kind: 'confirmed', vendorId: 'b' });
  assert.equal(whereAskRow(ROWS, asked, true), null);
  assert.equal(whereAskRow(ROWS, asked, false)?.vendorId, 'c', 'a later visit may ask about the next one, once');
});

test('the sheet is wired to the rule, remembered per event, and ✕ is the same as Not now', () => {
  const where = code('app/dashboard/[eventId]/vendors/_components/booked-where.tsx');
  const ask = where.slice(where.indexOf('export function WhereAsk'), where.indexOf('function WhereAskSheet'));
  assert.match(ask, /whereAskRow\(rows, asked, closed\)/);
  assert.match(ask, /setClosed\(true\)/, 'closing does not stop the visit');
  assert.match(ask, /localStorage\.setItem\(whereAskedKey\(eventId\)/, 'who was asked is forgotten on the next visit');
  assert.doesNotMatch(ask, /sessionStorage/, 'a per-tab memory re-asks every visit');
  const sheet = where.slice(where.indexOf('function WhereAskSheet'));
  assert.match(sheet, /<Sheet open onClose=\{onSkip\}/, '✕ does something other than Not now');
  assert.match(sheet, /label="Not now" quiet onClick=\{onSkip\}/);
});
