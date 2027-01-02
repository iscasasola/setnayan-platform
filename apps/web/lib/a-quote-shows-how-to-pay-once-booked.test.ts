import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { payMethodNameOnly } from './vendor-payment-methods';

// The reads under test are server modules; the service client here is a stand-in.
const Mod = createRequire(import.meta.url)('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  return request === 'server-only' ? {} : load.call(this, request, ...rest);
};
const { fetchProposalPaymentMethods, quoteShowsPayDetails } = createRequire(import.meta.url)('./vendor-payment-methods.server') as typeof import('./vendor-payment-methods.server');

type Row = Record<string, unknown>;
const NUMBER = '0917 000 0000';
const WAYS: Row[] = [
  { payment_method_id: 'm1', vendor_profile_id: 's', method_type: 'bank', label: 'GCash', provider: 'GCash', account_name: 'A. Name', account_number: NUMBER, is_shown: true, moderation_status: 'approved', is_primary: true, note: `or ${NUMBER}` },
  { payment_method_id: 'm2', vendor_profile_id: 's', method_type: 'bank', label: `BDO ${NUMBER}`, provider: 'BDO', account_name: 'A. Name', account_number: NUMBER, is_shown: true, moderation_status: 'approved', is_primary: false, decoded_destination: NUMBER },
];
function client(booking: Row | null, refused = false) {
  const tables: Record<string, Row[]> = {
    vendor_profiles: [{ user_id: 'u', vendor_profile_id: 's' }],
    vendor_payment_methods: WAYS,
    event_vendors: booking ? [{ vendor_id: 'v', marketplace_vendor_id: 's', lock_request_state: null, deposit_acknowledged_at: null, ...booking }] : [],
  };
  return {
    from: (t: string) => {
      const error = refused && t === 'event_vendors' ? { message: 'refused', code: 'x' } : null;
      const data = error ? null : tables[t] ?? [];
      const q: Row = { then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data, error }).then(ok, no) };
      for (const m of ['select', 'eq', 'in', 'is', 'not', 'gt', 'gte', 'order', 'limit', 'range']) q[m] = () => q;
      q.maybeSingle = async () => ({ data: data?.[0] ?? null, error });
      return q;
    },
    rpc: async () => ({ data: null, error: null }),
  } as never;
}
const AT = { eventId: 'e', vendorProfileId: 's' };
const withHandshake = async (run: () => Promise<void>) => {
  const was = process.env.NEXT_PUBLIC_LOCK_HANDSHAKE_ENABLED;
  process.env.NEXT_PUBLIC_LOCK_HANDSHAKE_ENABLED = 'true';
  try { await run(); } finally { process.env.NEXT_PUBLIC_LOCK_HANDSHAKE_ENABLED = was; }
};

test('the details open with the booking, and stay back on any doubt', () => withHandshake(async () => {
  assert.equal(await quoteShowsPayDetails(client({ status: 'contracted', lock_request_state: 'agreed' }), AT), true);
  assert.equal(await quoteShowsPayDetails(client({ status: 'shortlisted' }), AT), false, 'accepted, not booked');
  assert.equal(await quoteShowsPayDetails(client({ status: 'shortlisted', lock_request_state: 'requested' }), AT), false, 'asked, no yes yet');
  assert.equal(await quoteShowsPayDetails(client(null), AT), false, 'the shop is not on the event');
  assert.equal(await quoteShowsPayDetails(client(null, true), AT), false, 'a read that failed');
  assert.equal(await quoteShowsPayDetails(client({ status: 'contracted' }), { ...AT, eventId: null }), false, 'a quote without an event');
}));

test('until then only the names leave the server', async () => {
  const back = await fetchProposalPaymentMethods({ adminClient: client(null), vendorProfileId: 's', methodIds: [], detailsOpen: false });
  assert.deepEqual(back.map((m) => m.label), ['GCash', 'BDO']);
  assert.doesNotMatch(JSON.stringify(back), /0917|A\. Name/);
  const open = await fetchProposalPaymentMethods({ adminClient: client(null), vendorProfileId: 's', methodIds: [], detailsOpen: true });
  assert.deepEqual(open.map((m) => m.account_number), [NUMBER, NUMBER]);
});

test('a name that is a number gives way to the kind', () => {
  assert.equal(payMethodNameOnly({ label: NUMBER, provider: null, method_type: 'bank' }), 'Bank / e-wallet');
  assert.equal(payMethodNameOnly({ label: 'BDO 24/7', provider: 'BDO', method_type: 'bank' }), 'BDO 24/7');
});

test('the quote’s page asks before it reads, and says when the details come', () => {
  const page = readFileSync('app/proposals/[publicId]/page.tsx', 'utf8');
  assert.match(page, /detailsOpen: payDetailsOpen,/);
  assert.match(page, /QUOTE_PAY_DETAILS_LATER\[isVendorSide \? 'shop' : 'client'\]/);
  assert.match(readFileSync('app/_components/proposal-maker.tsx', 'utf8'), /\{QUOTE_PAY_DETAILS_LATER\.shop\}/);
});
