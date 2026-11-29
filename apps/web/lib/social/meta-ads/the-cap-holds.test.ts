/**
 * THE CAP HOLDS — the money rules that stand between an auto ad and the card.
 * Owner 2026-11-28: "Max in a month for setnayan until i change it in admin";
 * 2026-11-30: auto ads launch on their own. So every rule here is load-bearing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  budgetFor,
  capVerdict,
  committed,
  countedPhp,
  grossOf,
  manilaMonthKey,
  newAdCode,
  tagLink,
  bucketShares,
  type AdMoneyRow,
} from './money';

const ad = (over: Partial<AdMoneyRow>): AdMoneyRow => ({
  bucket: 'supplier',
  status: 'running',
  month_key: '2026-12',
  reserved_php: 0,
  spend_php: 0,
  ...over,
});

test('the month is Manila’s: 31 Dec 17:00 UTC is already January', () => {
  assert.equal(manilaMonthKey(new Date('2026-12-31T15:59:00Z')), '2026-12');
  assert.equal(manilaMonthKey(new Date('2026-12-31T16:00:00Z')), '2027-01');
});

test('the cap counts what the card pays: spend plus VAT', () => {
  assert.equal(grossOf(1000, 0.12), 1120);
  assert.equal(grossOf(1000, '0.12'), 1120);
});

test('a whole ad is reserved up front: daily × (test + run days) × (1 + VAT)', () => {
  assert.deepEqual(budgetFor({ dailyBudgetPhp: 300, testDays: 2, runDays: 4, vatRate: 0.12 }), {
    netPhp: 1800,
    reservedPhp: 2016,
  });
});

test('a live, paused or next-up ad counts its full reservation; an ended one counts what it spent', () => {
  assert.equal(countedPhp(ad({ status: 'running', reserved_php: 2016, spend_php: 500 }), 0.12), 2016);
  assert.equal(countedPhp(ad({ status: 'paused', reserved_php: 2016, spend_php: 500 }), 0.12), 2016);
  assert.equal(countedPhp(ad({ status: 'next_up', reserved_php: 2016 }), 0.12), 2016);
  assert.equal(countedPhp(ad({ status: 'ended', reserved_php: 2016, spend_php: 1500 }), 0.12), 1680);
  assert.equal(countedPhp(ad({ status: 'stopped', reserved_php: 2016, spend_php: 100 }), 0.12), 112);
  assert.equal(countedPhp(ad({ status: 'skipped', reserved_php: 2016 }), 0.12), 0);
});

test('if Meta ever reports more than was reserved, the bigger number counts', () => {
  assert.equal(countedPhp(ad({ status: 'running', reserved_php: 1000, spend_php: 1000 }), 0.12), 1120);
});

test('only this month counts, and each bucket keeps its own total', () => {
  const c = committed(
    [
      ad({ bucket: 'supplier', reserved_php: 2000 }),
      ad({ bucket: 'host', reserved_php: 1000 }),
      ad({ bucket: 'host', reserved_php: 9999, month_key: '2026-11' }),
    ],
    '2026-12',
    0.12,
  );
  assert.equal(c.total, 3000);
  assert.deepEqual(c.byBucket, { supplier: 2000, host: 1000, did_well: 0 });
});

test('reaching the cap exactly is allowed; one centavo past it is refused, with what is left', () => {
  assert.deepEqual(capVerdict(30000, 28000, 2000), { ok: true, remainingAfter: 0 });
  assert.deepEqual(capVerdict(30000, 28000, 2000.01), { ok: false, remaining: 2000, over: 0.01 });
  assert.deepEqual(capVerdict('30000', 18400, 14000), { ok: false, remaining: 11600, over: 2400 });
});

test('a month already over the cap refuses everything and says nothing is left', () => {
  assert.deepEqual(capVerdict(30000, 31000, 10), { ok: false, remaining: 0, over: 1010 });
});

test('a zero or negative ad is never "within the cap"', () => {
  assert.equal(capVerdict(30000, 0, 0).ok, false);
});

test('the split is the owner’s 50 / 30 / 20 of the cap setting', () => {
  assert.deepEqual(
    bucketShares({ monthly_cap_php: 30000, vat_rate: 0.12, split_supplier_pct: 50, split_host_pct: 30, split_did_well_pct: 20 }),
    { supplier: 15000, host: 9000, did_well: 6000 },
  );
});

test('every ad link carries our own tag, never a pixel', () => {
  const u = new URL(tagLink('https://setnayan.com/open-shop?x=1', 'ad-abc12345'));
  assert.equal(u.searchParams.get('utm_source'), 'facebook');
  assert.equal(u.searchParams.get('utm_medium'), 'paid');
  assert.equal(u.searchParams.get('utm_campaign'), 'ad-abc12345');
  assert.equal(u.searchParams.get('x'), '1');
});

test('an ad code matches the column check', () => {
  for (let i = 0; i < 50; i++) assert.match(newAdCode(), /^ad-[a-z0-9]{6,16}$/);
});
