/**
 * 📥 Papers the reader could not read, sent by a shop that said which is which (`fileUnread`): a person decides. Run on
 * rows of the replayed database with the real submit check (`runAutoVerifyOnSubmit`) and the real decision both of the
 * reviewer's buttons call (`applyApplicationDecision`).
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createReplayedDb, type ReplayResult } from './replay-migrations';
import { clientAs, SERVICE } from './pglite-client';
import { deadlineAtApproval } from '@/lib/verified-badge';
import { decideAutoVerify } from '@/lib/auto-verify';
import { fileUnread, mergeIntake, type PageRead } from '@/lib/paper-intake';
import { paperNotRead } from '@/lib/paper-intake-shared';
import { countCompleteRequiredSlots, seedDraftAfterSendBack } from '@/lib/vendor-verification';

type Slot = 'dti_certificate' | 'bir_2303' | 'mayors_permit' | 'government_id';
const SLOTS: readonly Slot[] = ['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'];
const REASON = 'The photo is cut off.';

let replay: ReplayResult;
let db: ReplayResult['db'];
let admin: ReturnType<typeof clientAs>;
let decide: typeof import('@/lib/verification-decision.server').applyApplicationDecision;
let check: typeof import('@/lib/auto-verify.server').runAutoVerifyOnSubmit;
let key: string | Buffer;
type Loader = { _load: (request: string, ...rest: unknown[]) => unknown };
const Mod = createRequire(import.meta.url)('node:module') as Loader;
const load = Mod._load;

before(async () => {
  process.env.GUEST_SESSION_SECRET ??= 'a-test-secret-long-enough-for-a-paper-seal';
  replay = await createReplayedDb();
  db = replay.db;
  admin = clientAs(db, SERVICE);
  const rpc = async () => ({ data: null, error: null });
  const stubs: Record<string, unknown> = {
    'server-only': {},
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: admin.from, rpc }) },
    '@/lib/vendor-status-notify': { notifyVendorStatusChange: async () => undefined },
    '@/lib/verification-checks-server': { verificationEvidenceSnapshot: async () => null },
    '@/lib/shop-page-cache': { revalidateShopPage: () => undefined },
    './home-shelf-clear': { clearHomeShelf: () => undefined },
  };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
  ({ applyApplicationDecision: decide } = await import('@/lib/verification-decision.server'));
  ({ runAutoVerifyOnSubmit: check } = await import('@/lib/auto-verify.server'));
  const k = (await import('@/lib/paper-intake.server')).paperSealKey();
  assert.ok(k, 'no seal key in the test');
  key = k;
});

after(async () => {
  Mod._load = load;
  await db?.close();
});

/** Four files kept while the reader was away, each filed under the paper the shop named. */
function unreadPapers(): Record<string, unknown> {
  const now = new Date();
  const nowIso = now.toISOString();
  const page = (r2Key: string): PageRead => ({ r2Key, page: null, sha256: r2Key, fileProblem: null, model: null, qrTexts: [] });
  let uploads = mergeIntake({}, SLOTS.map((s) => page(`lab/${s}.jpg`)), { nowIso, todayManila: nowIso.slice(0, 10), key }).next as Record<string, unknown>;
  for (const slot of SLOTS) {
    const filed = fileUnread(uploads, { ref: `lab/${slot}.jpg`, slot, nowIso, key });
    assert.ok(filed.ok, `${slot} was not filed`);
    uploads = filed.next;
  }
  return uploads;
}

let n = 0;
async function submitted(): Promise<{ id: string; app: string }> {
  n += 1;
  const one = async (sql: string, args: unknown[]) => Object.values((await db.query<Record<string, string>>(sql, args)).rows[0]!)[0]!;
  const user = await one(`INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, '{"account_type":"customer"}') RETURNING id`, [`not-read-${n}@test.local`]);
  const id = await one(
    `INSERT INTO public.vendor_profiles (user_id, business_name, location_city, services, verification_state, public_visibility)
     VALUES ($1, 'Not Read Shop', 'Pasig', ARRAY['photography']::text[], 'pending_review', 'hidden') RETURNING vendor_profile_id`,
    [user],
  );
  const app = await one(
    `INSERT INTO public.vendor_verification_applications (vendor_profile_id, application_type, status, doc_uploads, submitted_at)
     VALUES ($1, 'initial', 'pending_review', $2::jsonb, NOW()) RETURNING application_id`,
    [id, JSON.stringify(unreadPapers())],
  );
  return { id, app };
}

const shop = async (id: string) =>
  (await db.query<{ state: string; due: string | null }>(`SELECT verification_state::text AS state, next_renewal_due_at::text AS due FROM public.vendor_profiles WHERE vendor_profile_id = $1`, [id])).rows[0]!;
const papers = async (app: string) =>
  (await db.query<{ status: string; doc_uploads: Record<string, { sent_back?: { reason: string } }> }>(`SELECT status::text, doc_uploads FROM public.vendor_verification_applications WHERE application_id = $1`, [app])).rows[0]!;

test('the submit check hands it to a person, names each paper, and changes nothing', async () => {
  const { id, app } = await submitted();
  assert.ok(SLOTS.every((s) => paperNotRead((unreadPapers() as Record<string, never>)[s])));
  const d = await check({ admin, applicationId: app, vendorProfileId: id });
  assert.equal(d.decision, 'to_admin');
  assert.equal((await papers(app)).status, 'pending_review');
  assert.deepEqual(await shop(id), { state: 'pending_review', due: null });
  const log = (await db.query<{ said: string }>(`SELECT metadata->>'checks' AS said FROM public.admin_audit_log WHERE target_id = $1`, [app])).rows;
  assert.equal(log.length, 1);
  for (const paper of ["Mayor's Permit", 'ID']) assert.match(log[0]!.said, new RegExp(`${paper} was not read automatically`));
  // The rule itself says no, not only the switch that holds every automatic approval.
  const byRule = decideAutoVerify({ papers: SLOTS.map((slotKey) => ({ slotKey, model: null, qrTexts: [], fileProblem: null, manual: false, notRead: true })), livePage: null, duplicates: { registrationNumber: false, tin: false }, todayManila: '2027-01-02' });
  assert.equal(byRule.decision, 'to_admin');
});

test('a person approves it: verified, with the day every approval gives', async () => {
  const { id, app } = await submitted();
  assert.deepEqual(await decide({ actor: { user_id: null }, applicationId: app, decision: 'approved', reason: null }), { ok: true });
  const s = await shop(id);
  assert.equal(s.state, 'verified');
  assert.equal(Date.parse(s.due!), Date.parse(deadlineAtApproval(new Date())));
  assert.equal((await papers(app)).status, 'approved');
});

test('a person sends one paper back: only that one is asked for again, the others stay in', async () => {
  const { id, app } = await submitted();
  assert.deepEqual(await decide({ actor: { user_id: null }, applicationId: app, decision: 'rejected', reason: REASON, sentBackSlots: ['mayors_permit'] }), { ok: true });
  assert.equal((await shop(id)).state, 'rejected');
  const a = await papers(app);
  assert.equal(a.status, 'rejected');
  assert.deepEqual(Object.entries(a.doc_uploads).filter(([, v]) => v.sent_back).map(([k, v]) => [k, v.sent_back!.reason]), [['mayors_permit', REASON]]);
  const next = seedDraftAfterSendBack(a.doc_uploads as never);
  assert.equal(countCompleteRequiredSlots(next), 3);
  assert.ok(paperNotRead(next.dti_certificate as never), 'a paper that stayed lost its mark');
});
