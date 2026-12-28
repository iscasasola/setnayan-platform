/**
 * 🔔 AN INQUIRY IS TOLD ONCE (28 Dec 2026). `runLoginGhostingCheck` runs here for real, over an in-memory database whose
 * two "told" tables keep their primary keys. What it holds:
 *   · two sign-ins in a row, and two pages opened at once: one alert;
 *   · a refused read, or an alert that was not written: nothing is marked, the next sign-in asks again;
 *   · an inquiry that waits again after it stopped is told again (the rows go by a trigger, played here);
 *   · a hosts' group chat, a withdrawn, answered or booked inquiry: no alert;
 *   · one sign-in asks both sides, whichever page opened first;
 *   · the 7-day email goes once per booking and day, again for a moved day, never from a month's first day.
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';

type Row = Record<string, unknown>;
const DAY = 86_400_000;
const iso = (daysFromNow: number) => new Date(Date.now() + daysFromNow * DAY).toISOString();
const day = (daysFromNow: number) => iso(daysFromNow).slice(0, 10);

const db: Record<string, Row[]> = {};
let refuse: { table: string; op: string } | null = null;
let alertsFail = false;
let mailFails = false;
const alerts: { type: string; title: string }[] = [];
const mails: string[] = [];

const KEYS: Record<string, string[]> = {
  waiting_inquiry_told: ['thread_id', 'user_id', 'side'],
  booking_week_email_told: ['vendor_profile_id', 'event_id', 'event_date'],
};

function query(table: string) {
  let op = 'select';
  let payload: Row[] = [];
  let single = false;
  const where: ((r: Row) => boolean)[] = [];
  const at = (r: Row, col: string) => (col.startsWith('event.') ? (r.event as Row)[col.slice(6)] : r[col]);
  const add = (f: (r: Row) => boolean) => {
    where.push(f);
    return q;
  };
  const run = () => {
    if (refuse && refuse.table === table && refuse.op === op) return { data: null, error: { message: 'refused' } };
    const rows = (db[table] ??= []);
    const hit = rows.filter((r) => where.every((f) => f(r)));
    if (op === 'upsert') {
      const key = (r: Row) => KEYS[table]!.map((k) => r[k]).join('|');
      const fresh = payload.filter((p) => !rows.some((r) => key(r) === key(p)));
      rows.push(...fresh);
      return { data: fresh, error: null };
    }
    if (op === 'delete') db[table] = rows.filter((r) => !hit.includes(r));
    if (op === 'update') for (const r of hit) Object.assign(r, payload[0]);
    return { data: single ? (hit[0] ?? null) : hit, error: null };
  };
  const q = {
    select: () => q,
    upsert: (p: Row | Row[], o: { ignoreDuplicates?: boolean; onConflict?: string }) => {
      assert.equal(o.ignoreDuplicates, true, 'a second claim must not overwrite the first');
      assert.equal(o.onConflict, KEYS[table]!.join(','));
      op = 'upsert';
      payload = Array.isArray(p) ? p : [p];
      return q;
    },
    update: (p: Row) => ((op = 'update'), (payload = [p]), q),
    delete: () => ((op = 'delete'), q),
    eq: (c: string, v: unknown) => add((r) => at(r, c) === v),
    is: (c: string, v: unknown) => add((r) => (at(r, c) ?? null) === v),
    in: (c: string, v: unknown[]) => add((r) => v.includes(at(r, c))),
    lt: (c: string, v: string) => add((r) => String(at(r, c)) < v),
    gte: (c: string, v: string) => add((r) => String(at(r, c)) >= v),
    lte: (c: string, v: string) => add((r) => String(at(r, c)) <= v),
    match: (m: Row) => add((r) => Object.entries(m).every(([k, v]) => r[k] === v)),
    maybeSingle: () => ((single = true), q),
    then: (ok: (v: unknown) => unknown, no?: (e: unknown) => unknown) => new Promise((r) => setImmediate(() => r(run()))).then(ok, no),
  };
  return q;
}

const internals = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const load = internals._load;
internals._load = function (request, ...rest) {
  if (request === 'server-only') return {};
  if (/(^|\/)supabase\/admin(\.ts)?$/.test(request)) return { createAdminClient: () => ({ from: query }) };
  if (/(^|\/)notification-emit(\.ts)?$/.test(request))
    return {
      emitNotification: async (a: { type: string; title: string; onRow?: () => void }) => {
        if (alertsFail) return;
        alerts.push({ type: a.type, title: a.title });
        a.onRow?.();
      },
    };
  if (/(^|\/)vendor-email-triggers(\.ts)?$/.test(request))
    return {
      sendVendorGhostWarningEmail: async (vp: string, ev: string) => {
        if (mailFails) return { ok: false, reason: 'send_failed' };
        mails.push(`${vp}:${ev}`);
        return { ok: true };
      },
    };
  return load.call(this, request, ...rest);
};

const check = async () => (await import('./ghosting')).runLoginGhostingCheck('me');
let logins = 0;
const signIn = async () => {
  db.users![0]!.last_login_at = new Date(Date.now() + ++logins * 1000).toISOString();
  await check();
};
const inquiry = (id: string, over: Row = {}): Row => ({
  thread_id: id, event_id: 'wedding', vendor_profile_id: `shop-of-${id}`, kind: 'supplier', inquiry_status: 'pending',
  archived_at: null, vendor_first_reply_at: null, created_at: iso(-3), ...over,
});
const booking = (over: Row = {}, event: Row = {}): Row => ({
  event_id: 'party', marketplace_vendor_id: 'my-shop', status: 'contracted',
  event: { event_id: 'party', event_date: day(5), event_date_precision: 'day', ...event }, ...over,
});

beforeEach(() => {
  for (const k of Object.keys(db)) delete db[k];
  db.users = [{ user_id: 'me', last_login_at: null, last_ghost_check_at: null }];
  db.event_members = [{ user_id: 'me', event_id: 'wedding', member_type: 'couple' }];
  db.vendor_profiles = [];
  db.event_vendors = [];
  db.chat_threads = [];
  refuse = null;
  alertsFail = mailFails = false;
  alerts.length = mails.length = 0;
});

test('two sign-ins in a row tell one inquiry once; a further one is told by itself', async () => {
  db.chat_threads = [inquiry('a')];
  await signIn();
  await signIn();
  assert.deepEqual(alerts.map((a) => a.title), ['A supplier hasn’t replied yet']);
  db.chat_threads.push(inquiry('b'));
  await signIn();
  assert.deepEqual(alerts.map((a) => a.title), ['A supplier hasn’t replied yet', 'A supplier hasn’t replied yet'], 'only the new one is counted');
});

test('several new at once are one alert', async () => {
  db.chat_threads = [inquiry('a'), inquiry('b'), inquiry('young', { created_at: iso(-1) })];
  await signIn();
  assert.deepEqual(alerts.map((a) => a.title), ['2 of your inquiries haven’t been answered']);
});

test('two pages opened at once: one alert', async () => {
  db.chat_threads = [inquiry('a')];
  db.users![0]!.last_login_at = iso(0);
  await Promise.all([check(), check()]);
  assert.equal(alerts.length, 1);
});

for (const [what, table, op] of [['the inquiries', 'chat_threads', 'select'], ['the seats', 'event_members', 'select'], ['the bookings', 'event_vendors', 'select'], ['the mark', 'waiting_inquiry_told', 'upsert']] as const) {
  test(`a refused read of ${what} tells nothing and marks nothing; the next sign-in asks again`, async () => {
    db.chat_threads = [inquiry('a')];
    refuse = { table, op };
    await signIn();
    assert.equal(alerts.length, 0);
    assert.equal((db.waiting_inquiry_told ?? []).length, 0);
    refuse = null;
    await signIn();
    assert.equal(alerts.length, 1);
  });
}

test('an alert that was not written gives its mark back', async () => {
  db.chat_threads = [inquiry('a')];
  alertsFail = true;
  await signIn();
  assert.equal(db.waiting_inquiry_told!.length, 0);
  alertsFail = false;
  await signIn();
  assert.equal(alerts.length, 1);
});

test('an inquiry that stopped waiting and waits again is told again', async () => {
  db.chat_threads = [inquiry('a')];
  await signIn();
  db.waiting_inquiry_told = []; // what the trigger does when it stops waiting (tests/db holds the trigger itself)
  await signIn();
  assert.equal(alerts.length, 2);
});

test('a group chat, a withdrawn, an answered and a booked inquiry are not waiting for a supplier', async () => {
  db.chat_threads = [
    inquiry('group', { kind: 'group', vendor_profile_id: null, created_at: iso(-90) }),
    inquiry('withdrawn', { archived_at: iso(-1) }),
    inquiry('answered', { vendor_first_reply_at: iso(-1) }),
    inquiry('booked'),
  ];
  db.event_vendors = [{ event_id: 'wedding', marketplace_vendor_id: 'shop-of-booked', status: 'deposit_paid', event: {} }];
  await signIn();
  assert.deepEqual(alerts, []);
});

test('one sign-in asks both sides, and each side keeps its own mark', async () => {
  db.vendor_profiles = [{ user_id: 'me', vendor_profile_id: 'my-shop' }];
  db.chat_threads = [inquiry('sent'), inquiry('received', { event_id: 'other', vendor_profile_id: 'my-shop' })];
  await signIn();
  assert.deepEqual(alerts.map((a) => a.type).sort(), ['inquiry_awaiting_reply', 'inquiry_no_response']);
  assert.deepEqual(db.waiting_inquiry_told!.map((r) => `${r.side}:${r.thread_id}`).sort(), ['host:sent', 'shop:received']);
});

test('a refused host side does not silence the shop side', async () => {
  db.vendor_profiles = [{ user_id: 'me', vendor_profile_id: 'my-shop' }];
  db.chat_threads = [inquiry('received', { event_id: 'other', vendor_profile_id: 'my-shop' })];
  refuse = { table: 'event_members', op: 'select' };
  await signIn();
  assert.deepEqual(alerts.map((a) => a.type), ['inquiry_awaiting_reply']);
});

test('the 7-day email goes once for a day, and once more for the day the event was moved to', async () => {
  db.vendor_profiles = [{ user_id: 'me', vendor_profile_id: 'my-shop' }];
  db.event_vendors = [booking(), booking()]; // two services of one shop on one event
  await signIn();
  await signIn();
  assert.deepEqual(mails, ['my-shop:party']);
  db.event_vendors = [booking({}, { event_date: day(3) })];
  await signIn();
  await signIn();
  assert.equal(mails.length, 2);
});

test('a day moved from months away to three days from now is told', async () => {
  db.vendor_profiles = [{ user_id: 'me', vendor_profile_id: 'my-shop' }];
  db.event_vendors = [booking({}, { event_date: day(80) })];
  await signIn();
  assert.deepEqual(mails, []);
  db.event_vendors = [booking({}, { event_date: day(3) })];
  await signIn();
  assert.equal(mails.length, 1);
});

test('no 7-day email from a month alone; an email that failed is asked again', async () => {
  db.vendor_profiles = [{ user_id: 'me', vendor_profile_id: 'my-shop' }];
  db.event_vendors = [booking({}, { event_date_precision: 'month' })];
  await signIn();
  assert.deepEqual(mails, []);
  db.event_vendors = [booking()];
  mailFails = true;
  await signIn();
  assert.equal(db.booking_week_email_told!.length, 0);
  mailFails = false;
  await signIn();
  assert.equal(mails.length, 1);
});
