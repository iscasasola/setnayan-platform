/**
 * EVERY DOOR THAT CAN CHANGE WHERE AN EVENT IS ASKS FIRST (31 Dec 2026).
 *
 * The booked suppliers are told when the places on their client's page change (`lib/place-moved.server.ts`). What the page
 * showed BEFORE is gone once a write is done, so each door asks right before it writes. This test finds the doors instead
 * of trusting a list: a write that adds, books, ends, renames, moves or deletes a supplier's row, its contact card, or a
 * typed place, straight or through a database function. One that does not ask is red until it does, or until it stands
 * below with its reason. A name below that is no longer such a door is red too, so the list cannot go stale.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const MIGRATIONS = join(WEB, '../../supabase/migrations');

/** The columns that decide which place a page shows, and what it is called. */
const ROW = /(^|[\s,{(.'"])(status|archived_at|vendor_name|category|marketplace_vendor_id|manual_vendor_id)['"]?\s*[:=,}](?!=)/;
const CARD = /\b(business_name|address)\b/;
const TYPED = /\b(venue_name|venue_address|ceremony_venue_address|std_film_venue_name|std_film_ceremony_name)\b\s*[:=](?!=)/;
const ASKS = /tellIfThePlacesChange\(|tellIfThisBookingIsAPlace\(/;

/** Doors that need not ask, each with its reason. Shorter is better; a new one is somebody's decision. */
const NEED_NOT_ASK: Record<string, string> = {
  'app/(shell)/explore/actions.ts · saveVendorToPicks': 'adds a supplier that is only being considered',
  'app/dashboard/[eventId]/vendors/_actions/unlock-category.ts · unlockCategoryWithInquiry': 'adds suppliers that are only being considered',
  'app/dashboard/[eventId]/vendors/actions.ts · updateVendorCosts': 'writes amounts and counts only',
  'app/dashboard/[eventId]/vendors/actions.ts · attachManualVendorToCategory': 'adds a supplier that is only being considered',
  'app/dashboard/[eventId]/vendors/actions.ts · attachMarketplaceVendorToCategory': 'adds a supplier that is only being considered',
  'app/dashboard/[eventId]/vendors/actions.ts · saveSelfAddedPriceBasis': 'writes amounts only',
  'app/dashboard/[eventId]/vendors/page.tsx · sweepRipeReviewRequests': 'booked to delivered: a booked place stays one',
  'app/onboarding/wedding/actions.ts · commitOnboardingWedding': 'a new event: no shop is booked on it yet',
  'app/v/[slug]/inquiry-actions.ts · startServiceInquiry': 'an inquiry: the supplier is only being considered',
  'lib/reusable-bookings.server.ts · acceptReuseRequest': 'puts the supplier on the shortlist, not booked',
  'lib/vendor-couple-invite.ts · importVendorToEventShortlist': 'adds a supplier that is only being considered',
};

/** Database functions that write such a row without changing what a page shows, each with its reason. */
const FUNCTIONS_THAT_NEED_NOT: Record<string, string> = {
  respond_vendor_proposal: 'a yes to a quote puts the supplier on the shortlist; booking is its own press',
  change_ask_write_version: 'a new price: a row that is booked stays booked, any other is at most on the shortlist',
  supersede_prior_vendor_proposals: 'an older quote steps back: shortlist to considering, never a booked row',
  work_credit_book: 'a credit for work done, booked after the event; nobody is told of a place once the event is over',
};

type Door = { key: string; asks: boolean };

function* sources(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules' && p !== join(WEB, 'app/dev')) yield* sources(p);
    } else if (/\.tsx?$/.test(e.name) && !/\.(test|spec|d)\.tsx?$/.test(e.name)) yield p;
  }
}

/** What stands between the bracket at `open` and its partner. */
function inBrackets(text: string, open: number): string {
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') depth += 1;
    else if (text[i] === ')' && (depth -= 1) === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}

/** A plain variable is not readable here, so it counts; so does an object that spreads one. */
const notReadable = (arg: string) => /^\s*[\w.]+\s*(,|$)/.test(arg) || /\.\.\.\w+\s*[,}]/.test(arg);

/** Where in this text a place, or the booking behind it, is written. */
function placeWrites(text: string, functions: Set<string>): number[] {
  const at: number[] = [];
  for (const m of text.matchAll(/\.from\('(event_vendors|event_manual_vendors|event_vendor_payments|events)'\)\s*\.(insert|upsert|update|delete)\(/g)) {
    const arg = inBrackets(text, m.index + m[0].length - 1);
    const [, table, verb] = m;
    if (table === 'events') {
      if (verb === 'update' && (TYPED.test(arg) || (notReadable(arg) && TYPED.test(text)))) at.push(m.index);
    } else if (table === 'event_vendor_payments') {
      // A logged payment books a hand-added supplier, and one taken back or refused no longer does (`lib/booked-by-payment.ts`).
      if (verb !== 'update' || notReadable(arg) || /\bpayment_refused_at\b/.test(arg)) at.push(m.index);
    } else if (verb === 'delete') at.push(m.index);
    else if (table === 'event_manual_vendors') {
      if (verb === 'update' && (notReadable(arg) || CARD.test(arg))) at.push(m.index);
    } else if (verb !== 'update' || notReadable(arg) || ROW.test(arg)) at.push(m.index);
  }
  for (const m of text.matchAll(/\.rpc\(\s*'(\w+)'/g)) if (functions.has(m[1]!)) at.push(m.index);
  return at;
}

export function doorsIn(name: string, raw: string, functions: Set<string>): Door[] {
  const text = stripComments(raw);
  const heads = [...text.matchAll(/^(?:export )?(?:default )?(?:async )?(?:function\*? (\w+)|const (\w+)\b[^\n;]*=)/gm)];
  return heads.flatMap((h, i) => {
    const body = text.slice(h.index, heads[i + 1]?.index ?? text.length);
    const writes = placeWrites(body, functions);
    if (writes.length === 0) return [];
    const asked = body.search(ASKS);
    return [{ key: `${name} · ${h[1] ?? h[2]}`, asks: asked >= 0 && asked < writes[0]! }];
  });
}

/** Every database function whose newest text writes one of those columns, or calls one that does. */
function writingFunctions(): Set<string> {
  const newest = new Map<string, string>();
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8');
    for (const m of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?"?(\w+)"?\s*\([\s\S]*?\bAS\s+(\$\w*\$)/gi)) {
      const from = m.index + m[0].length;
      newest.set(m[1]!, sql.slice(from, sql.indexOf(m[2]!, from)).replace(/--[^\n]*/g, ''));
    }
  }
  const writes = (body: string) =>
    /\b(?:insert\s+into|delete\s+from)\s+(?:public\.)?event_vendors\b/i.test(body) ||
    [...body.matchAll(/\bupdate\s+(?:only\s+)?(?:public\.)?event_vendors\b([^;]*)/gi)].some((u) =>
      /\b(status|archived_at|vendor_name|category|marketplace_vendor_id|manual_vendor_id)\s*=/i.test(u[1]!.split(/\bwhere\b/i)[0]!),
    );
  const pays = (body: string) =>
    /\b(?:insert\s+into|delete\s+from)\s+(?:public\.)?event_vendor_payments\b/i.test(body) ||
    [...body.matchAll(/\bupdate\s+(?:only\s+)?(?:public\.)?event_vendor_payments\b([^;]*)/gi)].some((u) => /\bpayment_refused_at\s*=/i.test(u[1]!.split(/\bwhere\b/i)[0]!));
  const found = new Set([...newest].filter(([, body]) => writes(body) || pays(body)).map(([n]) => n));
  for (let grew = true; grew; ) {
    grew = false;
    for (const [n, body] of newest)
      if (!found.has(n) && [...found].some((f) => !(f in FUNCTIONS_THAT_NEED_NOT) && new RegExp(`\\b${f}\\s*\\(`).test(body))) grew = Boolean(found.add(n));
  }
  return found;
}

const FUNCTIONS = writingFunctions();
const CALLED = new Set([...FUNCTIONS].filter((f) => !(f in FUNCTIONS_THAT_NEED_NOT)));
const DOORS = ['app', 'lib', 'components']
  .flatMap((d) => [...sources(join(WEB, d))])
  .flatMap((p) => doorsIn(relative(WEB, p), readFileSync(p, 'utf8'), CALLED));

test('every door that can change where an event is asks before it writes, or says here why it need not', () => {
  const silent = DOORS.filter((d) => !d.asks && !(d.key in NEED_NOT_ASK)).map((d) => d.key);
  assert.deepEqual(silent, [], 'Put `await tellIfThePlacesChange(eventId)` or `await tellIfThisBookingIsAPlace(vendorId)` right before the write.');
});

test('no excuse outlives its door, and none is added by accident', () => {
  const quiet = new Set(DOORS.filter((d) => !d.asks).map((d) => d.key));
  assert.deepEqual(Object.keys(NEED_NOT_ASK).filter((k) => !quiet.has(k)), [], 'This door is gone, renamed, or asks now: take it off the list.');
  assert.deepEqual(Object.keys(FUNCTIONS_THAT_NEED_NOT).filter((f) => !FUNCTIONS.has(f)), [], 'This function is gone or writes no such column now: take it off the list.');
  // Only down. Raise it on purpose, with the reason beside the new name.
  assert.ok(Object.keys(NEED_NOT_ASK).length <= 11, 'A new door that does not ask');
  assert.ok(Object.keys(FUNCTIONS_THAT_NEED_NOT).length <= 4, 'A new database function that is not asked about');
  for (const why of [...Object.values(NEED_NOT_ASK), ...Object.values(FUNCTIONS_THAT_NEED_NOT)]) assert.ok(why.length > 15, 'Say why.');
});

test('the finder sees each kind of write, and an ask that comes too late', () => {
  const seen = (body: string) => doorsIn('x.ts', `export async function door(patch: object) {\n${body}\n}\n`, new Set(['book_it']))[0]?.asks;
  for (const write of [
    "await db.from('event_vendors').update({ status: 'contracted' }).eq('vendor_id', id);",
    "await db\n  .from('event_vendors')\n  .update(patch);",
    "await db.from('event_vendors').insert({ event_id: id });",
    "await db.from('event_vendors').delete();",
    "await db.from('event_manual_vendors').update({ address });",
    "await db.from('events').update({ venue_name: name });",
    "patch.std_film_venue_name = name; await db.from('events').update(patch);",
    "await db.from('event_vendor_payments').insert({ amount });",
    "await db.from('event_vendor_payments').delete().eq('payment_id', id);",
    "await db.from('event_vendor_payments').update({ payment_refused_at: now });",
    "await db.rpc('book_it', { id });",
  ]) {
    assert.equal(seen(write), false, write);
    assert.equal(seen(`await tellIfThePlacesChange(id);\n${write}`), true, write);
    assert.equal(seen(`${write}\nawait tellIfThePlacesChange(id);`), false, `too late: ${write}`);
  }
  for (const other of [
    "await db.from('event_vendors').update({ crew_size: 6 }).eq('status', 'contracted');",
    "await db.from('events').update({ estimated_pax: 100 });",
    "await db.from('event_vendor_payments').update({ schedule_instance_seq: 2 });",
    "await db.from('event_vendors').select('status');",
    "await db.rpc('read_it', { id });",
  ]) assert.equal(seen(other), undefined, other);
});

test('the doors this was written for are found', () => {
  const asking = DOORS.filter((d) => d.asks).map((d) => d.key);
  for (const fn of ['finalizeVendor', 'cancelBookingAsHost', 'recordDeposit', 'vendorAgreeToLock', 'bookVendorAtChatLock', 'moveSupplierToCategory', 'takePackageLineOut', 'saveAllStdContent', 'decideBookingEnd', 'answerDateChange', 'addManualSupplier', 'logPayment', 'deletePayment', 'refuseVendorPayment'])
    assert.ok(asking.some((k) => k.endsWith(`· ${fn}`)), fn);
  assert.ok(asking.length >= 25, `${asking.length} doors`);
});
