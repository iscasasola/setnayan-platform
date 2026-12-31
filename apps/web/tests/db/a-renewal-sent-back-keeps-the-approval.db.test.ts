/**
 * The real decision (`applyApplicationDecision`, what the reviewer's Approve and send-back both call) run on rows of the
 * replayed database: a renewal that is sent back leaves the approval the shop has, a first application is answered as
 * before, and an approval renews. Only the notice, the page cache and the reviewer's snapshot are stood in for.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { clientAs, SERVICE } from './pglite-client';
import { deadlineAtApproval, renewalOpenOn } from '@/lib/verified-badge';

let replay: ReplayResult;
let db: ReplayResult['db'];
let decide: typeof import('@/lib/verification-decision.server').applyApplicationDecision;
const told: Array<{ decision: string; sentBackPapers?: readonly string[] }> = [];
type Loader = { _load: (request: string, ...rest: unknown[]) => unknown };
const Mod = createRequire(import.meta.url)('node:module') as Loader;
const load = Mod._load;

before(async () => {
  replay = await createReplayedDb();
  db = replay.db;
  const client = clientAs(db, SERVICE);
  const rpc = async () => ({ data: null, error: null });
  const stubs: Record<string, unknown> = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: client.from, rpc }) },
    '@/lib/vendor-status-notify': { notifyVendorStatusChange: async (a: (typeof told)[number]) => void told.push(a) },
    '@/lib/verification-checks-server': { verificationEvidenceSnapshot: async () => null },
    '@/lib/shop-page-cache': { revalidateShopPage: () => undefined },
    './home-shelf-clear': { clearHomeShelf: () => undefined },
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
  ({ applyApplicationDecision: decide } = await import('@/lib/verification-decision.server'));
});

after(async () => {
  Mod._load = load;
  await db?.close();
});

const PAPERS = Object.fromEntries(['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'].map((k) => [k, { r2_key: `lab/${k}.jpg` }]));
const REASON = 'The photo is cut off.';

let n = 0;
/** A shop and the papers it has waiting; `due` in days from now, null for a shop never approved. */
async function shop(state: string, due: number | null, type: string, tier = 'verified', expires: number | null = null): Promise<{ id: string; app: string }> {
  n += 1;
  const one = async (sql: string, args: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0]!)[0]!;
  const day = (d: number | null) => (d === null ? null : new Date(Date.now() + d * 86_400_000).toISOString());
  const user = await one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}') RETURNING id`, [`sent-back-${n}@test.local`]);
  const id = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, public_visibility, last_verified_at, tier_state, tier_expires_at, next_renewal_due_at)
     VALUES ($1, 'Sent Back Shop', 'Pasig', ARRAY['photography']::text[], $2::public.vendor_verification_state, $3, $4, $5::public.vendor_tier_state, $6, $7) RETURNING vendor_profile_id`,
    [user, state, state === 'verified' ? 'verified' : 'hidden', due === null ? null : day(-300), tier, day(expires), day(due)],
  );
  const app = await one(
    `INSERT INTO public.vendor_verification_applications (vendor_profile_id, application_type, status, doc_uploads, submitted_at)
     VALUES ($1, $2, 'pending_review', $3::jsonb, NOW()) RETURNING application_id`,
    [id, type, JSON.stringify(PAPERS)],
  );
  return { id, app };
}

type Shop = { verification_state: string; public_visibility: string; next_renewal_due_at: string | null; last_verified_at: string | null; papers_lapsed_at: string | null; tier_state: string; tier_expires_at: string | null };
const read = async (id: string): Promise<Shop> =>
  (
    await db.query<Shop>(
      `SELECT verification_state::text, public_visibility::text, next_renewal_due_at::text, last_verified_at::text, papers_lapsed_at::text, tier_state::text, tier_expires_at::text
         FROM public.vendor_profiles WHERE vendor_profile_id = $1`,
      [id],
    )
  ).rows[0]!;
const papers = async (app: string) =>
  (
    await db.query<{ status: string; decision_reason: string | null; doc_uploads: Record<string, { sent_back?: { reason: string } }> }>(
      `SELECT status::text, decision_reason, doc_uploads FROM public.vendor_verification_applications WHERE application_id = $1`,
      [app],
    )
  ).rows[0]!;
const states = async (id: string) =>
  (await db.query<{ to_state: string }>(`SELECT to_state::text FROM public.vendor_tier_history WHERE vendor_profile_id = $1`, [id])).rows.map((r) => r.to_state);
const sendBack = (app: string) => decide({ actor: { user_id: null }, applicationId: app, decision: 'rejected', reason: REASON, sentBackSlots: ['mayors_permit'] });
const approve = (app: string) => decide({ actor: { user_id: null }, applicationId: app, decision: 'approved', reason: null });

/** The papers went back, the named one with its reason and no other. */
async function wentBack(app: string) {
  const a = await papers(app);
  assert.equal(a.status, 'rejected');
  assert.equal(a.decision_reason, REASON);
  assert.deepEqual(Object.entries(a.doc_uploads).filter(([, v]) => v.sent_back).map(([k, v]) => [k, v.sent_back!.reason]), [['mayors_permit', REASON]]);
  assert.equal(told.at(-1)?.decision, 'rejected');
  assert.equal(told.at(-1)?.sentBackPapers?.length, 1);
}

test('a renewal sent back before its day leaves the shop as it was', async () => {
  const { id, app } = await shop('verified', 40, 'annual_renewal');
  const was = await read(id);
  assert.equal(renewalOpenOn({ verified: true, dueAt: was.next_renewal_due_at }), true);
  assert.deepEqual(await sendBack(app), { ok: true });
  assert.deepEqual(await read(id), was);
  assert.deepEqual(await states(id), []);
  await wentBack(app);
});

test('after the day has passed a send-back neither ends nor lengthens anything', async () => {
  const { id, app } = await shop('verified', -2, 'annual_renewal');
  await db.query(`SELECT public.stamp_papers_lapse($1, 'free_drop')`, [id]);
  const was = await read(id);
  assert.notEqual(was.papers_lapsed_at, null);
  assert.deepEqual(await sendBack(app), { ok: true });
  assert.deepEqual(await read(id), was);
  await wentBack(app);
});

test('a first application sent back is answered as before', async () => {
  const { id, app } = await shop('pending_review', null, 'initial', 'free');
  assert.deepEqual(await sendBack(app), { ok: true });
  assert.equal((await read(id)).verification_state, 'rejected');
  assert.deepEqual(await states(id), ['rejected']);
  await wentBack(app);
});

test('an approval gives the new day, ends the lapse and brings a held plan back', async () => {
  const { id, app } = await shop('verified', -2, 'annual_renewal', 'pro', 40);
  await db.query(`SELECT public.stamp_papers_lapse($1, 'hold')`, [id]);
  assert.equal((await read(id)).tier_state, 'free');
  assert.deepEqual(await sendBack(app), { ok: true });
  const again = (
    await db.query<{ application_id: string }>(
      `INSERT INTO public.vendor_verification_applications (vendor_profile_id, application_type, status, doc_uploads, submitted_at)
       VALUES ($1, 'annual_renewal', 'pending_review', $2::jsonb, NOW()) RETURNING application_id`,
      [id, JSON.stringify(PAPERS)],
    )
  ).rows[0]!.application_id;
  assert.deepEqual(await approve(again), { ok: true });
  const s = await read(id);
  assert.equal(s.verification_state, 'verified');
  assert.equal(s.papers_lapsed_at, null);
  assert.equal(Date.parse(s.next_renewal_due_at!), Date.parse(deadlineAtApproval(new Date())));
  assert.ok(Date.now() - Date.parse(s.last_verified_at!) < 60_000);
  assert.equal(s.tier_state, 'pro');
  const days = (Date.parse(s.tier_expires_at!) - Date.now()) / 86_400_000;
  assert.ok(days > 39.9 && days < 40.1, `the plan came back with ${days} days`);
  assert.equal((await papers(again)).status, 'approved');
});
