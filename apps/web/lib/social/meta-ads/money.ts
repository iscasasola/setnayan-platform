/**
 * META ADS · THE MONEY RULES — pure, no I/O, so every rule has a test.
 *
 * Owner rulings (specs DECISION_LOG):
 *   2026-11-28 "Max in a month for setnayan until i change it in admin" — the
 *              monthly cap is a SETTING (meta_ads_settings.monthly_cap_php), and
 *              every ad is refused once it would pass it.
 *   2026-11-28 split 50% supplier · 30% host · 20% 8 PM posts that did well.
 *   2026-11-30 auto ads launch on their own — so these rules are the ONLY thing
 *              standing between an auto pick and the card. They must be exact.
 *
 * 🔑 RESERVED, NOT HOPED. An ad's whole gross budget (daily × all its days ×
 * (1 + VAT)) counts against the month it starts in from the moment it is
 * created, and Meta is given a LIFETIME budget of exactly that net amount, so
 * Meta itself cannot overspend it. Once an ad has ended, what it really spent
 * (× (1 + VAT)) replaces the reservation. Two ads created a second apart can
 * therefore never jointly pass the cap: the second one already sees the first.
 *
 * 🔑 THE CAP IS WHAT THE CARD PAYS. Meta reports spend before VAT; the
 * Philippine VAT on digital services is added on top (vat_rate, a setting).
 *
 * Never guess a number here. Every amount comes in from settings or the ad row.
 */

export type AdBucket = 'supplier' | 'host' | 'did_well';
export const AD_BUCKETS: readonly AdBucket[] = ['supplier', 'host', 'did_well'];

export type AdStatus =
  | 'next_up'
  | 'test_running'
  | 'running'
  | 'paused'
  | 'ended'
  | 'stopped'
  | 'skipped'
  | 'failed';

/** The slice of a meta_ads row the money rules read. */
export type AdMoneyRow = {
  bucket: AdBucket;
  status: AdStatus;
  month_key: string;
  reserved_php: number | string;
  spend_php: number | string;
};

export type MoneySettings = {
  monthly_cap_php: number | string;
  vat_rate: number | string;
  split_supplier_pct: number;
  split_host_pct: number;
  split_did_well_pct: number;
};

/** Pesos to centavos-exact two decimals (money never carries float dust). */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function num(v: number | string | null | undefined): number {
  const n = typeof v === 'string' ? Number(v) : v ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/** 'YYYY-MM' of an instant in Manila (UTC+8, no daylight saving). */
export function manilaMonthKey(at: Date): string {
  const m = new Date(at.getTime() + 8 * 60 * 60 * 1000);
  return `${m.getUTCFullYear()}-${String(m.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** What the card is charged for a net Meta amount. */
export function grossOf(netPhp: number, vatRate: number | string): number {
  return round2(netPhp * (1 + num(vatRate)));
}

/** Total days an ad runs: its test days plus its run days. */
export function totalDays(testDays: number, runDays: number): number {
  return Math.max(0, Math.trunc(testDays)) + Math.max(0, Math.trunc(runDays));
}

/** The net lifetime budget handed to Meta, and the gross amount held against the cap. */
export function budgetFor(input: {
  dailyBudgetPhp: number;
  testDays: number;
  runDays: number;
  vatRate: number | string;
}): { netPhp: number; reservedPhp: number } {
  const netPhp = round2(input.dailyBudgetPhp * totalDays(input.testDays, input.runDays));
  return { netPhp, reservedPhp: grossOf(netPhp, input.vatRate) };
}

/** Statuses whose money is settled: what Meta really spent counts, not the reservation. */
const SETTLED: ReadonlySet<AdStatus> = new Set(['ended', 'stopped', 'failed']);
/** Statuses that never cost anything. */
const FREE: ReadonlySet<AdStatus> = new Set(['skipped']);

/** What one ad counts against its month (gross). */
export function countedPhp(ad: AdMoneyRow, vatRate: number | string): number {
  if (FREE.has(ad.status)) return 0;
  if (SETTLED.has(ad.status)) return grossOf(num(ad.spend_php), vatRate);
  // Live, paused or next up: the whole reservation — or more, if Meta somehow reports more.
  return Math.max(num(ad.reserved_php), grossOf(num(ad.spend_php), vatRate));
}

/** Everything counted against `monthKey` (gross), overall and per bucket. */
export function committed(
  ads: readonly AdMoneyRow[],
  monthKey: string,
  vatRate: number | string,
): { total: number; byBucket: Record<AdBucket, number> } {
  const byBucket: Record<AdBucket, number> = { supplier: 0, host: 0, did_well: 0 };
  let total = 0;
  for (const ad of ads) {
    if (ad.month_key !== monthKey) continue;
    const c = countedPhp(ad, vatRate);
    total += c;
    byBucket[ad.bucket] = (byBucket[ad.bucket] ?? 0) + c;
  }
  return {
    total: round2(total),
    byBucket: { supplier: round2(byBucket.supplier), host: round2(byBucket.host), did_well: round2(byBucket.did_well) },
  };
}

/** Each bucket's share of the cap in pesos. */
export function bucketShares(s: MoneySettings): Record<AdBucket, number> {
  const cap = num(s.monthly_cap_php);
  return {
    supplier: round2((cap * s.split_supplier_pct) / 100),
    host: round2((cap * s.split_host_pct) / 100),
    did_well: round2((cap * s.split_did_well_pct) / 100),
  };
}

export type CapVerdict =
  | { ok: true; remainingAfter: number }
  | { ok: false; remaining: number; over: number };

/**
 * May an ad holding `reservedPhp` start in a month that already counts `committedPhp`?
 * Exactly reaching the cap is allowed; one centavo past it is not.
 */
export function capVerdict(capPhp: number | string, committedPhp: number, reservedPhp: number): CapVerdict {
  const cap = num(capPhp);
  const remaining = round2(cap - committedPhp);
  const after = round2(remaining - reservedPhp);
  if (reservedPhp > 0 && after >= 0) return { ok: true, remainingAfter: after };
  return { ok: false, remaining: Math.max(0, remaining), over: round2(Math.max(0, -after)) };
}

/** The tag every ad link carries, so our own visit counts can name the ad (no pixel). */
export function tagLink(url: string, code: string): string {
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', 'facebook');
    u.searchParams.set('utm_medium', 'paid');
    u.searchParams.set('utm_campaign', code);
    return u.toString();
  } catch {
    return url;
  }
}

/** A fresh short ad code: `ad-` + 8 lowercase base-36 characters. */
export function newAdCode(random: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += Math.floor(random() * 36).toString(36);
  return `ad-${s}`;
}

/** ₱ with thousands separators; whole pesos unless there are centavos. */
export function peso(n: number): string {
  const whole = Number.isInteger(round2(n));
  return `₱${round2(n).toLocaleString('en-PH', {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
