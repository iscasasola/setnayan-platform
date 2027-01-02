import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PDFDocument } from 'pdf-lib';
import { parseClientRef, vendorVerificationDocPolicy } from '@/lib/r2-client-ref';
import { r2Delete, r2GetBytes } from '@/lib/r2';
import { receiptReaderConfigured } from '@/lib/payment-receipt-read.server';
import { resolveGuestSessionSecret } from '@/lib/guest-session';
import { geocodeAddressWithCity } from '@/lib/geo';
import { checkPaperFile, readPaperQr } from '@/lib/verification-paper-file';
import { transcribe } from '@/lib/verification-paper-read.server';
import { isReadableSlotKey, parseModelPaperJson } from '@/lib/verification-paper-read';
import { BRANCH_PAPER_SLOTS } from '@/lib/vendor-branch-papers';
import {
  openSealedSlot,
  INTAKE_MESSAGE,
  PAPER_PAGES_PER_DAY,
  PAPER_REFUSED_AUDIT_ACTION,
  casMerge,
  claimWaiting,
  fileUnread,
  filedFingerprints,
  sameFileAnswer,
  type PriorRead,
  maskLongNumbers,
  intakeAuditEntries,
  mergeIntake,
  type IntakeReport,
  type IntakeSlot,
  type PageRead,
} from '@/lib/paper-intake';

/**
 * paper-intake.server.ts — ONE UPLOAD PLACE, the server half.
 *
 * Reads each uploaded file IN THE REQUEST (owner: "one paper at a time"; target
 * under ~20 s), files it with `mergeIntake` under a compare-and-set, and DELETES
 * from storage every file that was not kept (owner: "we only accept clean
 * files"). It writes ONLY `vendor_verification_applications.doc_uploads` (or, for a branch, ONLY
 * `vendor_branch_papers.doc_uploads`) — never
 * a profile column, never a status. The permit's address becomes a PIN
 * PROPOSAL inside the permit's slot; the shop's pin and `registered_address` are
 * written only when the supplier confirms it (`confirmPermitPin`).
 */

/** How long the whole request may spend reading. Past it, a page reads as "reader unavailable" — never a try. */
const INTAKE_BUDGET_MS = 18_000;
/** A PDF is split page by page; past this many pages the rest are not read. */
const MAX_PDF_PAGES = 4;
/** Files per request — the three business papers and the owner's ID (`lib/paper-intake-shared.ts`). */
import { MAX_FILES_PER_INTAKE, permitOnFile } from '@/lib/paper-intake-shared';
import { PAPER_ASKS_PER_DAY } from '@/lib/paper-limits';
export { MAX_FILES_PER_INTAKE };

/** The paper-seal key, derived from the server secret; null when none is configured. */
export function paperSealKey(): Buffer | null {
  const r = resolveGuestSessionSecret();
  if (!r.ok) return null;
  return createHmac('sha256', r.material).update('setnayan-paper-seal-key:v1').digest();
}

/** Today in Manila, `YYYY-MM-DD`. */
export function todayManila(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** An application's or a branch's own permit, opened through its seal (`permitOnFile`). */
export function permitFiled(docUploads: unknown, submittedAt: string | null): ReturnType<typeof permitOnFile> {
  const key = paperSealKey();
  const raw = docUploads && typeof docUploads === 'object' ? (docUploads as Record<string, unknown>).mayors_permit : null;
  return permitOnFile(key ? openSealedSlot('mayors_permit', raw, key) : null, submittedAt);
}

/** Each page of a PDF as its own one-page PDF (so one PDF can hold two papers). */
async function splitPdf(bytes: Uint8Array): Promise<Uint8Array[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const n = Math.min(src.getPageCount(), MAX_PDF_PAGES);
  if (n <= 1) return [bytes];
  const out: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const one = await PDFDocument.create();
    const [p] = await one.copyPages(src, [i]);
    one.addPage(p);
    out.push(await one.save());
  }
  return out;
}

/** 🧬 A file's fingerprint: sha256 of its bytes, hex. The fingerprint is kept; a refused file's bytes never are. */
export function fingerprintOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** One page, ready to read (or already refused). */
type PreparedPage = { r2Key: string; sha256: string; page: number | null; bytes: Uint8Array | null; fileProblem: string | null };

/** Check a file and split a PDF into its pages. NEVER THROWS. */
async function prepareFile(r2Key: string, bytes: Uint8Array): Promise<PreparedPage[]> {
  const sha256 = fingerprintOf(bytes);
  const check = await checkPaperFile(bytes);
  if (!check.ok) return [{ r2Key, sha256, page: null, bytes: null, fileProblem: check.reason }];
  let parts: Uint8Array[] = [bytes];
  if (check.kind === 'pdf') {
    try {
      parts = await splitPdf(bytes);
    } catch {
      parts = [bytes];
    }
  }
  return parts.map((part, i) => ({ r2Key, sha256, page: check.kind === 'pdf' && parts.length > 1 ? i : null, bytes: part, fileProblem: null }));
}

async function readPage(p: PreparedPage, timeoutMs: number): Promise<PageRead> {
  const [qr, transcript] = await Promise.all([
    readPaperQr(p.bytes!),
    receiptReaderConfigured() ? transcribe(p.bytes!, timeoutMs) : Promise.resolve(null),
  ]);
  return { r2Key: p.r2Key, page: p.page, sha256: p.sha256, fileProblem: null, model: transcript ? parseModelPaperJson(transcript) : null, qrTexts: qr.qrTexts };
}

/**
 * Classify and read ONE file: every page of a PDF on its own. NEVER THROWS.
 * A refused file returns one page carrying `fileProblem`. (No daily limit here — `intakePapers` applies it.)
 */
export async function classifyAndRead(r2Key: string, bytes: Uint8Array, timeoutMs = INTAKE_BUDGET_MS): Promise<PageRead[]> {
  const prepared = await prepareFile(r2Key, bytes);
  return Promise.all(
    prepared.map((p) =>
      p.fileProblem
        ? Promise.resolve<PageRead>({ r2Key, page: null, sha256: p.sha256, fileProblem: p.fileProblem, model: null, qrTexts: [] })
        : readPage(p, timeoutMs),
    ),
  );
}

// ---------------------------------------------------------------------------
// 📄 Ten pages a day · 🧬 the same file is never read twice
// ---------------------------------------------------------------------------

/** `admin_audit_log.action` of the one row written per page SENT TO THE READER — the day's count and the fingerprints. */
export const PAPER_READ_AUDIT_ACTION = 'vendor_verification_paper_read';

/** Midnight today in Manila, as an instant. */
export function manilaDayStartIso(now: Date = new Date()): string {
  return new Date(`${todayManila(now)}T00:00:00+08:00`).toISOString();
}

/**
 * Pages this shop has had read today (Manila). null when the count could not be read — and then the limit is NOT
 * applied (a failed count must never lock a shop out of its own papers; the cost of one missed count is pennies).
 */
async function pagesReadToday(admin: SupabaseClient, vendorProfileId: string): Promise<{ read: number; asked: number } | null> {
  try {
    const { data, error } = await admin
      .from('admin_audit_log')
      .select('reason')
      .eq('action', PAPER_READ_AUDIT_ACTION)
      .eq('metadata->>vendor_profile_id', vendorProfileId)
      .gte('created_at', manilaDayStartIso())
      .limit(PAPER_ASKS_PER_DAY);
    if (error) {
      console.error('[intakePapers] daily page count failed', error.message);
      return null;
    }
    const rows = (data ?? []) as Array<{ reason: string | null }>;
    // A page the reader never answered was not read: it uses none of the day's pages.
    return { read: rows.filter((r) => r.reason !== 'reader_unavailable').length, asked: rows.length };
  } catch {
    return null;
  }
}


/** What happened the last time each of these files (fingerprint + page) was read, for this shop. */
async function priorReads(admin: SupabaseClient, vendorProfileId: string, hashes: readonly string[]): Promise<Map<string, PriorRead>> {
  const out = new Map<string, PriorRead>();
  if (hashes.length === 0) return out;
  try {
    const { data, error } = await admin
      .from('admin_audit_log')
      .select('metadata,created_at')
      .eq('action', PAPER_READ_AUDIT_ACTION)
      .eq('metadata->>vendor_profile_id', vendorProfileId)
      .in('metadata->>sha256', [...new Set(hashes)])
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      console.error('[intakePapers] fingerprint lookup failed', error.message);
      return out;
    }
    for (const row of (data ?? []) as Array<{ metadata: Record<string, unknown> | null; created_at: string }>) {
      const m = row.metadata ?? {};
      const k = `${String(m.sha256)}#${m.page ?? 'x'}`;
      const known = out.get(k);
      if (known) {
        // Newest first: an older line adds only the day the file was first sent while the reader was away.
        if (known.outcome === 'reader_unavailable' && m.outcome === 'reader_unavailable') known.sentAt = row.created_at;
        continue;
      }
      out.set(k, {
        outcome: typeof m.outcome === 'string' ? m.outcome : '',
        message: typeof m.message === 'string' ? m.message : null,
        slot: typeof m.slot === 'string' ? m.slot : null,
        ...(m.outcome === 'reader_unavailable' ? { sentAt: row.created_at } : {}),
      });
    }
  } catch {
    // No lookup → the file is simply read; never a refusal.
  }
  return out;
}



export type IntakeResponse =
  | { ok: true; reports: IntakeReport[] }
  | { ok: false; error: string };

/**
 * 🏬 Where the papers are filed. The SHOP's go into its draft application (`vendor_verification_applications`,
 * status `draft`). A BRANCH's go into `vendor_branch_papers` (owner 8 Dec 2026, Q2): only its Business Permit and
 * BIR 2303 are taken, and a file that is one of the MAIN shop's own papers is turned back, not read and not a try
 * (specs prototypes/supplier_branch_verification_2026-11-14_fable.html §2: "This is your Pasig permit — upload the
 * Cebu studio's own").
 */
type PaperStore =
  | { kind: 'shop'; applicationId: string }
  | { kind: 'branch'; branchId: string; shopFiled: ReadonlyMap<string, string> };

function storeOf(args: { applicationId?: string; branch?: { branchId: string; shopFiled: ReadonlyMap<string, string> } }): PaperStore {
  return args.branch
    ? { kind: 'branch', branchId: args.branch.branchId, shopFiled: args.branch.shopFiled }
    : { kind: 'shop', applicationId: args.applicationId ?? '' };
}

async function loadStore(admin: SupabaseClient, store: PaperStore): Promise<{ docUploads: unknown; version: string | null } | null> {
  if (store.kind === 'shop') {
    const { data, error } = await admin
      .from('vendor_verification_applications')
      .select('doc_uploads,updated_at,status')
      .eq('application_id', store.applicationId)
      .maybeSingle();
    if (error) console.error('[intakePapers] application read failed', error.message);
    if (error || !data || (data as { status: string }).status !== 'draft') return null;
    const row = data as { doc_uploads: unknown; updated_at: string | null };
    return { docUploads: row.doc_uploads ?? {}, version: row.updated_at };
  }
  const { data, error } = await admin
    .from('vendor_branch_papers')
    .select('doc_uploads,updated_at')
    .eq('branch_id', store.branchId)
    .maybeSingle();
  if (error) {
    console.error('[intakePapers] branch papers read failed', error.message);
    return null;
  }
  // No row yet: the first upload creates it (`saveStore`, version null).
  const row = data as { doc_uploads: unknown; updated_at: string } | null;
  return row ? { docUploads: row.doc_uploads ?? {}, version: row.updated_at } : { docUploads: {}, version: null };
}

async function saveStore(
  admin: SupabaseClient,
  store: PaperStore,
  vendorProfileId: string,
  next: Record<string, unknown>,
  version: string | null,
): Promise<boolean> {
  if (store.kind === 'shop') {
    let q = admin
      .from('vendor_verification_applications')
      .update({ doc_uploads: next, updated_at: new Date().toISOString() })
      .eq('application_id', store.applicationId)
      .eq('status', 'draft');
    q = version === null ? q.is('updated_at', null) : q.eq('updated_at', version);
    const { data, error } = await q.select('application_id');
    return !error && Array.isArray(data) && data.length === 1;
  }
  if (version === null) {
    // The row's shop is derived from its branch by the database (`vendor_branch_papers_follow_branch`).
    const { data, error } = await admin
      .from('vendor_branch_papers')
      .upsert({ branch_id: store.branchId, vendor_profile_id: vendorProfileId, doc_uploads: next }, { onConflict: 'branch_id', ignoreDuplicates: true })
      .select('branch_id');
    return !error && Array.isArray(data) && data.length === 1;
  }
  const { data, error } = await admin
    .from('vendor_branch_papers')
    .update({ doc_uploads: next })
    .eq('branch_id', store.branchId)
    .eq('updated_at', version)
    .select('branch_id');
  return !error && Array.isArray(data) && data.length === 1;
}

/**
 * Read 1–3 files and file them. The caller has ALREADY checked that this is the
 * signed-in supplier's own editable draft (or, for `branch`, that shop's own branch request in draft or sent back,
 * read by an owner/admin). `admin` is the service-role client.
 */
export async function intakePapers(args: {
  admin: SupabaseClient;
  /** The shop's draft application. Ignored when `branch` is given. */
  applicationId?: string;
  /** 🏬 File into this branch's papers instead; `shopFiled` = the main shop's filed fingerprints (`sha#page` → slot). */
  branch?: { branchId: string; shopFiled: ReadonlyMap<string, string> };
  vendorProfileId: string;
  r2Refs: readonly string[];
  /** 📥 "Read them now": read the files that wait (`waiting_to_read`) instead; `r2Refs` is not looked at. */
  waiting?: boolean;
  /** 📥 The shop says which paper a waiting file is: it is filed unread, for a person. `r2Refs` is not looked at. */
  unreadAs?: { ref: string; slot: string };
}): Promise<IntakeResponse> {
  const store = storeOf(args);
  const targetTable = store.kind === 'shop' ? 'vendor_verification_applications' : 'vendor_branch_papers';
  const targetId = store.kind === 'shop' ? store.applicationId : store.branchId;
  const key = paperSealKey();
  if (!key) return { ok: false, error: 'We couldn’t read papers just now. Try again in a minute.' };
  if (args.unreadAs) {
    const { ref, slot } = args.unreadAs;
    // A branch's place is read off its own permit, so a branch's papers wait for the reader.
    if (!isReadableSlotKey(slot) || store.kind === 'branch') return { ok: false, error: 'Unknown paper.' };
    let refused: string | null = null;
    const out = await casMerge({
      load: () => loadStore(args.admin, store),
      save: (next, version) => saveStore(args.admin, store, args.vendorProfileId, next, version),
      merge: (cur) => {
        const r = fileUnread(cur, { ref, slot, nowIso: new Date().toISOString(), key });
        refused = r.ok ? null : r.error;
        return { next: r.ok ? r.next : ((cur ?? {}) as Record<string, unknown>) };
      },
    });
    if (refused) return { ok: false, error: refused };
    return out ? { ok: true, reports: [] } : { ok: false, error: 'That couldn’t be saved just now. Your file is still kept. Try again.' };
  }
  let refs = args.r2Refs.slice(0, MAX_FILES_PER_INTAKE);
  if (args.waiting) {
    const nowIso = new Date().toISOString();
    const claim = await casMerge({
      load: () => loadStore(args.admin, store),
      save: (next, version) => saveStore(args.admin, store, args.vendorProfileId, next, version),
      merge: (cur) => claimWaiting(cur, nowIso, MAX_FILES_PER_INTAKE),
    });
    if (!claim) return { ok: false, error: 'Your papers couldn’t be read just now. They are still kept — try again.' };
    if (claim.busy) return { ok: false, error: 'These are being read right now. Look again in a minute.' };
    if (claim.refs.length === 0) return { ok: true, reports: [] };
    refs = claim.refs;
  }
  const policy = vendorVerificationDocPolicy(args.vendorProfileId);

  // ── Read every file (in parallel) ─────────────────────────────────────────
  const located = refs.map((ref) => ({ ref, asset: parseClientRef(ref, policy) }));
  if (located.some((l) => !l.asset)) return { ok: false, error: 'That file reference isn’t valid — re-upload and try again.' };
  const prepared = (
    await Promise.all(
      located.map(async ({ ref, asset }): Promise<PreparedPage[]> => {
        try {
          const { bytes } = await r2GetBytes({ bucket: asset!.bucket, key: asset!.key });
          return await prepareFile(ref, bytes);
        } catch {
          return [{ r2Key: ref, sha256: '', page: null, bytes: null, fileProblem: 'We couldn’t open that file — upload it again.' }];
        }
      }),
    )
  ).flat();

  // ── 🧬 the same file is never read twice · 📄 ten pages a day ────────────
  const [current, usedToday, prior] = await Promise.all([
    loadStore(args.admin, store).then((row) => row?.docUploads ?? null),
    pagesReadToday(args.admin, args.vendorProfileId),
    priorReads(args.admin, args.vendorProfileId, prepared.map((p) => p.sha256).filter(Boolean)),
  ]);
  const onFile = filedFingerprints(current);
  let budget = usedToday === null ? Number.POSITIVE_INFINITY : Math.max(0, Math.min(PAPER_PAGES_PER_DAY - usedToday.read, PAPER_ASKS_PER_DAY - usedToday.asked));
  const sentToReader: PreparedPage[] = [];
  const pages = await Promise.all(
    prepared.map((p): Promise<PageRead> => {
      const sentAt = p.sha256 ? prior.get(`${p.sha256}#${p.page ?? 'x'}`)?.sentAt : undefined;
      const base = { r2Key: p.r2Key, page: p.page, sha256: p.sha256 || undefined, model: null, qrTexts: [] as string[], ...(sentAt ? { sentAt } : {}) };
      if (p.fileProblem) return Promise.resolve({ ...base, fileProblem: p.fileProblem });
      const same = p.sha256 ? sameFileAnswer({ sha256: p.sha256, page: p.page }, onFile, prior, todayManila()) : null;
      if (same) return Promise.resolve({ ...base, fileProblem: null, skip: same });
      // 🏬 The main shop's own paper sent for a branch: turned back by name, never read (owner 8 Dec 2026, Q2).
      const shopPaper = store.kind === 'branch' && p.sha256 ? store.shopFiled.get(`${p.sha256}#${p.page ?? 'x'}`) : undefined;
      if (shopPaper) {
        return Promise.resolve({
          ...base,
          fileProblem: null,
          skip: { outcome: 'same_file' as const, slot: null, message: `This is your main shop’s ${shopPaper} — upload this branch’s own. Not counted as a try.` },
        });
      }
      if (budget <= 0) return Promise.resolve({ ...base, fileProblem: null, skip: { outcome: 'daily_limit', message: INTAKE_MESSAGE.dailyLimit } });
      budget -= 1;
      sentToReader.push(p);
      return readPage(p, INTAKE_BUDGET_MS).then((r) => (sentAt ? { ...r, sentAt } : r));
    }),
  );

  // ── The permit locates the shop: a PROPOSAL only ─────────────────────────
  const permitPage = pages.find((p) => p.model?.registry === 'lgu' && p.model.address);
  let proposal: IntakeSlot['pin_proposal'] = null;
  if (permitPage?.model?.address) {
    try {
      const g = await geocodeAddressWithCity(
        [permitPage.model.address, permitPage.model.city].filter(Boolean).join(', '),
      );
      if (g) proposal = { lat: g.latitude, lng: g.longitude, address: permitPage.model.address, city: g.city || permitPage.model.city };
    } catch {
      proposal = null;
    }
  }

  // ── File them: ONE row update per request, compare-and-set ───────────────
  const nowIso = new Date().toISOString();
  const today = todayManila();
  const out = await casMerge({
    load: () => loadStore(args.admin, store),
    save: (next, version) => saveStore(args.admin, store, args.vendorProfileId, next, version),
    merge: (cur) => {
      const r = mergeIntake(cur, pages, {
        nowIso,
        todayManila: today,
        key,
        ...(store.kind === 'branch' ? { onlySlots: BRANCH_PAPER_SLOTS } : {}),
      });
      if (proposal && r.touched.includes('mayors_permit')) {
        const permit = r.next.mayors_permit as IntakeSlot;
        if (permit.r2_key) {
          // The proposal sits beside the seal (it is not evidence); still re-sealed for one shape.
          r.next.mayors_permit = { ...permit, pin_proposal: proposal };
        }
      }
      return r;
    },
  });
  if (!out) {
    // Nothing filed: every file this request brought is unkept — a file that was waiting stays as it was.
    if (args.waiting) return { ok: false, error: 'Your papers couldn’t be read just now. They are still kept — try again.' };
    await discard(refs, policy);
    return { ok: false, error: 'Your papers could not be saved just now — upload them again.' };
  }

  // ── Only clean files are kept: delete the rest from storage ──────────────
  await discard(out.discard, policy);
  // ── …but WHY a page was refused is kept on record (owner 2 Dec 2026) ────
  await logRefusals(args.admin, targetTable, targetId, args.vendorProfileId, intakeAuditEntries(pages, out.reports));
  // ── …and every page SENT TO THE READER is counted, with its fingerprint ─
  await logReads(args.admin, targetTable, targetId, args.vendorProfileId, sentToReader, out.reports);
  return { ok: true, reports: out.reports };
}

/**
 * 📄🧬 One `admin_audit_log` row per page that was sent to the reader (and so cost money): the day's count reads
 * these, and the fingerprint lets the same file be answered next time without reading it again. Holds the
 * fingerprint, the outcome and the plain sentence (long numbers masked) — never the file, its key or what it says.
 * Best effort: a failed write never changes what the supplier is told.
 */
async function logReads(
  admin: SupabaseClient,
  targetTable: string,
  applicationId: string,
  vendorProfileId: string,
  sent: readonly PreparedPage[],
  reports: readonly IntakeReport[],
): Promise<void> {
  if (sent.length === 0) return;
  try {
    const { error } = await admin.from('admin_audit_log').insert(
      sent.map((p) => {
        const r = reports.find((x) => x.r2Key === p.r2Key && x.page === p.page) ?? null;
        return {
          action: PAPER_READ_AUDIT_ACTION,
          target_table: targetTable,
          target_id: applicationId,
          actor_user_id: null,
          reason: r?.outcome ?? null,
          metadata: {
            vendor_profile_id: vendorProfileId,
            sha256: p.sha256,
            page: p.page ?? 'x',
            outcome: r?.outcome ?? null,
            slot: r?.slot ?? null,
            message: maskLongNumbers(r?.message ?? null),
          },
        };
      }),
    );
    if (error) console.error('[intakePapers] read log write failed', error.message);
  } catch {
    // The log never decides anything.
  }
}

/**
 * 🧾 One `admin_audit_log` row per page the intake refused or could not place (owner 2 Dec 2026, "Business permit
 * cannot be detected" — prod had no record of why, because a refused page is deleted and nothing was logged). The
 * entries are built by `intakeAuditEntries`: the outcome, the reader's paper-type guess, its `read_as`, the issuer it
 * read and what it could not read — never file bytes, never a file key or signed link, every long number masked.
 * Best effort, like the auto-check's log: a failed write never changes what the supplier is told.
 */
async function logRefusals(
  admin: SupabaseClient,
  targetTable: string,
  applicationId: string,
  vendorProfileId: string,
  entries: ReadonlyArray<Record<string, unknown>>,
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const { error } = await admin.from('admin_audit_log').insert(
      entries.map((e) => ({
        action: PAPER_REFUSED_AUDIT_ACTION,
        target_table: targetTable,
        target_id: applicationId,
        actor_user_id: null,
        reason: typeof e.outcome === 'string' ? e.outcome : null,
        metadata: { ...e, vendor_profile_id: vendorProfileId },
      })),
    );
    if (error) console.error('[intakePapers] refusal log write failed', error.message);
  } catch {
    // The log never decides anything.
  }
}

async function discard(refs: readonly string[], policy: ReturnType<typeof vendorVerificationDocPolicy>): Promise<void> {
  await Promise.all(
    refs.map(async (ref) => {
      const asset = parseClientRef(ref, policy);
      if (!asset) return;
      try {
        await r2Delete({ bucket: asset.bucket, key: asset.key });
      } catch (e) {
        // Best effort by contract (r2.ts): an orphan is cleaned by the lifecycle rule. No key or TIN in the log.
        console.error('[intakePapers] discard failed', e instanceof Error ? e.name : 'error');
      }
    }),
  );
}

/**
 * 🗑 Delete a REMOVED paper's file from storage, the way the intake deletes a refused one (owner 2 Dec 2026: "how can
 * they delete the uploaded file?"). Folder-pinned to THIS shop's verification folder (`vendorVerificationDocPolicy`),
 * so a ref outside it is never touched. Best effort by contract: an orphan is cleaned by the bucket's lifecycle rule.
 */
export async function deletePaperFile(r2Ref: string, vendorProfileId: string): Promise<void> {
  await discard([r2Ref], vendorVerificationDocPolicy(vendorProfileId));
}
