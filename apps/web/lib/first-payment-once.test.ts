import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import { resolve } from 'node:path';
import { stripComments } from './strip-comments';
import { firstPaymentThereWords, saveFirstPayment, type FirstPaymentSteps } from './first-payment-once';

type Payouts = typeof import('./payouts');

/** `lib/payouts.ts` with its notices counted instead of sent. */
function payoutsWithNotices(told: () => void): Payouts {
  type Loader = { _load: (request: string, ...rest: unknown[]) => unknown };
  const loader = Module as unknown as Loader;
  const real = loader._load;
  loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
    return request === '@/lib/notification-emit' ? { emitNotification: async () => told() } : real.call(this, request, ...rest);
  };
  try {
    return require('./payouts') as Payouts;
  } finally {
    loader._load = real;
  }
}

/** One booking: its mark, its payment rows, its held day. Every step gives way to the other post, as a request does. */
function booking() {
  const b = { mark: null as string | null, rows: [] as number[], dayHeld: true, told: 0, refuseWrites: false };
  const turn = () => new Promise<void>((done) => setImmediate(done));
  const post = (name: string, amount: number, over: Partial<FirstPaymentSteps> = {}): FirstPaymentSteps => ({
    mark: async () => {
      await turn();
      if (b.mark) return 'taken';
      b.mark = name;
      return 'mine';
    },
    write: async () => {
      await turn();
      if (b.refuseWrites) return 'refused';
      b.rows.push(amount);
      return null;
    },
    unmark: async () => {
      await turn();
      if (b.mark === name) b.mark = null;
    },
    read: async () => {
      await turn();
      return { marked: b.mark !== null, savedPhp: b.rows[0] ?? null };
    },
    letDayGo: async () => {
      b.dayHeld = false;
    },
    wait: turn,
    ...over,
  });
  return { b, post };
}

test('two equal first payments sent at once: one row, both read saved, the day stays held', async () => {
  const { b, post } = booking();
  const both = await Promise.all([saveFirstPayment(post('a', 15000)), saveFirstPayment(post('b', 15000))]);
  assert.deepEqual(b.rows, [15000]);
  assert.deepEqual(both.map((r) => r.kind).sort(), ['saved', 'there']);
  const loser = both.find((r) => r.kind === 'there')!;
  assert.equal(firstPaymentThereWords(loser.kind === 'there' ? loser.savedPhp : -1, 15000), null, 'the loser is not told it is saved');
  assert.ok(b.mark, 'the winner’s mark is gone');
  assert.equal(b.dayHeld, true, 'the loser gave the held day back');
});

test('two amounts sent at once: the one that lost reads which amount stands, and writes nothing', async () => {
  const { b, post } = booking();
  const both = await Promise.all([saveFirstPayment(post('a', 15000)), saveFirstPayment(post('b', 20000))]);
  assert.equal(b.rows.length, 1);
  const lost = both.find((r) => r.kind === 'there')!;
  const sent = b.rows[0] === 15000 ? 20000 : 15000;
  assert.match(firstPaymentThereWords(lost.kind === 'there' ? lost.savedPhp : null, sent)!, new RegExp(`^This was saved already as ₱${b.rows[0]!.toLocaleString('en-PH')}`));
  assert.equal(b.dayHeld, true);
});

test('the payment cannot be written: its own mark comes off, the day goes back, and neither post says saved', async () => {
  const { b, post } = booking();
  b.refuseWrites = true;
  const both = await Promise.all([saveFirstPayment(post('a', 15000)), saveFirstPayment(post('b', 15000))]);
  assert.deepEqual(both.map((r) => r.kind), ['failed', 'failed']);
  assert.equal(b.mark, null);
  assert.equal(b.dayHeld, false);
});

test('a mark that failed to send gives the day back only when nobody else holds the booking', async () => {
  const failing = { mark: async () => ({ error: 'The connection was lost.' }) };
  const alone = booking();
  assert.deepEqual(await saveFirstPayment(alone.post('a', 15000, failing)), { kind: 'failed', message: 'The connection was lost.' });
  assert.equal(alone.b.dayHeld, false);
  const beside = booking();
  await saveFirstPayment(beside.post('a', 15000));
  assert.deepEqual(await saveFirstPayment(beside.post('b', 15000, failing)), { kind: 'there', savedPhp: 15000 });
  assert.equal(beside.b.dayHeld, true);
});

test('a booking that cannot be read never says saved, and never gives a day back', async () => {
  const { b, post } = booking();
  const r = await saveFirstPayment(post('a', 15000, { mark: async () => 'taken', read: async () => null }));
  assert.equal(r.kind, 'there');
  assert.match(firstPaymentThereWords(null, 15000)!, /Refresh to see it/);
  assert.equal(b.dayHeld, true);
});

test('a payout marked paid twice at once is paid once, with one log line and one notice', async () => {
  let told = 0;
  const { markPayoutPaid } = payoutsWithNotices(() => (told += 1));
  const row = { payout_id: 'p1', audit_log: [] as unknown[], paid_at: null as string | null, vendor_profile_id: 'v1', vendor_net_centavos: 100, amount_centavos: 100, payout_stage: 'x' };
  const payouts = () => {
    let change: Partial<typeof row> | null = null;
    let onlyUnpaid = false;
    const q = {
      select: () => q,
      eq: () => q,
      is: () => ((onlyUnpaid = true), q),
      update: (c: Partial<typeof row>) => ((change = c), q),
      maybeSingle: async () => ({ data: { ...row }, error: null }),
      then: (ok: (r: unknown) => unknown) => {
        const hit = !onlyUnpaid || row.paid_at === null;
        if (hit && change) Object.assign(row, change);
        return Promise.resolve({ data: hit ? [{ payout_id: 'p1' }] : [], error: null }).then(ok);
      },
    };
    return q;
  };
  const db = {
    from: (table: string) => {
      if (table === 'vendor_payouts') return payouts();
      const shop = { select: () => shop, eq: () => shop, maybeSingle: async () => ({ data: { user_id: 'owner' }, error: null }) };
      return shop;
    },
  } as unknown as Parameters<Payouts['markPayoutPaid']>[0];
  const pay = () => markPayoutPaid(db, { payoutId: 'p1', actorUserId: 'admin', paymentMethod: 'maya' } as Parameters<Payouts['markPayoutPaid']>[1]);
  const both = await Promise.all([pay(), pay()]);
  assert.deepEqual(both.map((r) => r.ok), [true, false]);
  assert.equal(row.audit_log.length, 1);
  assert.equal(told, 1);
});

test('recordDeposit hands in one-winner writes: the mark only where there is none, and only its own mark comes off', () => {
  const all = readFileSync(resolve(__dirname, '../app/dashboard/[eventId]/vendors/actions.ts'), 'utf8');
  const src = stripComments(all.slice(all.indexOf('export async function recordDeposit(')));
  const part = (from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
  assert.match(part('mark: async', 'write: async'), /\.update\(update\)[\s\S]*markAlone\s*\? booking\.eq\('updated_at', ev\.updated_at \?\? ''\)\s*: booking\.is\('deposit_recorded_at', null\)\s*\)\.select\(/);
  assert.match(part('unmark: async', 'read: readFirstPayment'), /\.eq\('deposit_recorded_at', markedAt\)/);
  assert.equal(src.slice(0, src.indexOf('letDayGo: async')).split('releaseSchedulePoolsForBooking(').length, 1, 'the day is given back outside letDayGo');
  const answered = src.indexOf("if (first.kind === 'there') return alreadyThere(");
  assert.ok(answered > 0 && answered < src.indexOf('emitShopNotice('), 'the post that lost tells the shop again');
});
