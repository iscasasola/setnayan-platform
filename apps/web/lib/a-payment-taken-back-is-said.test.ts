/**
 * 💬 A PAYMENT THE HOSTS TAKE BACK IS SAID IN THE CHAT (30 Dec 2026). "Payment logged · ₱15,000" stood alone after the row was
 * gone, so the shop went on waiting for it. The press that removed the row writes "Payment taken back · ₱15,000", once, as a
 * line of the app and with no notice; a press that removed nothing writes nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

type Call = { table: string; verb: string; row?: Record<string, unknown> };

function world(over: { gone?: unknown[]; shop?: string | null; bookingError?: boolean }) {
  const calls: Call[] = [];
  const client = (who: 'host' | 'admin') => ({
    auth: { getUser: async () => ({ data: { user: { id: 'host' } } }) },
    from(table: string) {
      let verb = 'select';
      const q: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'in', 'order', 'limit']) q[m] = () => q;
      q.delete = () => ((verb = 'delete'), q);
      q.insert = (row: Record<string, unknown>) => ((verb = 'insert'), calls.push({ table: `${who}:${table}`, verb, row }), q);
      const answer = () => {
        if (table === 'event_vendor_payments' && verb === 'delete') return { data: over.gone ?? [{ payment_id: 'p1', amount_php: '15000.00' }], error: null };
        if (table === 'event_vendor_payments') return { data: { vendor_id: 'b1', vendor_confirmed_at: null, payment_refused_at: null, payment_dispute_settled_at: null }, error: null };
        if (table === 'event_vendors') return over.bookingError ? { data: null, error: { message: 'x' } } : { data: { marketplace_vendor_id: over.shop === undefined ? 'shop1' : over.shop }, error: null };
        if (table === 'chat_threads') return { data: { thread_id: 't1' }, error: null };
        return { data: null, error: null };
      };
      q.maybeSingle = async () => answer();
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(answer()).then(ok);
      return q;
    },
  });
  return { calls, client };
}

async function remove(over: Parameters<typeof world>[0]) {
  const w = world(over);
  const notices: unknown[] = [];
  const need = createRequire(import.meta.url);
  const Mod = need('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (/supabase\/server$/.test(request)) return { createClient: async () => w.client('host') };
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => w.client('admin') };
    if (/host-gate$/.test(request)) return { refuseLimitedHelper: async () => undefined, limitedHelperRefusal: async () => null };
    if (/shop-notice\.server$/.test(request)) return { emitShopNotice: async (n: unknown) => void notices.push(n) };
    if (request === 'next/cache') return { revalidatePath: () => undefined };
    return load.call(this, request, ...rest);
  };
  try {
    const { deletePayment } = need('../app/dashboard/[eventId]/budget/actions') as typeof import('../app/dashboard/[eventId]/budget/actions');
    const form = new FormData();
    form.set('event_id', 'e1');
    form.set('payment_id', 'p1');
    const answer = await deletePayment(form);
    return { answer, notices, lines: w.calls.filter((c) => c.table === 'admin:chat_messages').map((c) => c.row!) };
  } finally {
    Mod._load = load;
    for (const k of Object.keys(need.cache)) if (/budget\/actions|chat-system-line/.test(k)) delete need.cache[k];
  }
}

test('the press that removed it writes one line of the app, and no notice', async () => {
  const { answer, notices, lines } = await remove({});
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(lines, [{ thread_id: 't1', event_id: 'e1', vendor_profile_id: 'shop1', sender_user_id: null, sender_role: 'system', body: 'Payment taken back · ₱15,000' }]);
  assert.equal(notices.length, 0);
});

test('a press that removed nothing writes nothing; a supplier without a shop here has no chat to write in', async () => {
  const repeat = await remove({ gone: [] });
  assert.equal(repeat.answer.ok, false);
  assert.equal(repeat.lines.length, 0);
  assert.equal((await remove({ shop: null })).lines.length, 0);
});

test('a booking that can’t be read leaves the removal as done: the payment is gone', async () => {
  const { answer, lines } = await remove({ bookingError: true });
  assert.deepEqual([answer.ok, lines.length], [true, 0]);
});
