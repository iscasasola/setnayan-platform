/**
 * paper-intake.ts — ONE UPLOAD PLACE; THE APP TELLS WHICH PAPER IT IS. The pure half.
 *
 * Owner rulings (DECISION_LOG, 2026-11-14):
 *   · "ONE UPLOAD PLACE — THE APP TELLS WHICH PAPER IT IS": no boxes chosen by
 *     the supplier, no order. Each file (each PAGE of a PDF) is classified and
 *     filed under the paper it turns out to be.
 *   · "VERIFICATION GOES ONE PAPER AT A TIME, UP TO THREE TRIES EACH": a try
 *     counts only when the paper was RECOGNISED but could not be read cleanly.
 *     Wrong kind, unknown, expired: not a try.
 *   · "ONLY CLEAN FILES ARE ACCEPTED": "we reject files that are unreadable. we
 *     only accept clean files." An unclear copy on try 1 or 2 is REFUSED and NOT
 *     KEPT — only its try is counted. Try 3 keeps the file and opens the typed
 *     form ("Yes, keep it"), which marks the paper MANUAL: it always goes to a
 *     person.
 *   · DTI and SEC are ONE paper (2026-09-09): if both arrive, the clearer read
 *     stays and the supplier is told only one is needed.
 *
 * 🔒 SEALED. Every slot this writes carries `sig`, an HMAC over what the final
 * decision will rely on (file, page, kind, tries, manual, the evidence). A
 * supplier CAN patch their own draft's `doc_uploads` through RLS, so on Submit
 * an unsealed or altered slot is treated as unread and goes to a person
 * (`openSealedEvidence`). The secret never leaves the server; this module is
 * handed only the derived key.
 *
 * PURE: no network, no database, no clock.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  ALL_PAPER_SLOTS,
  BUSINESS_PAPER_SLOTS,
  toPaperRead,
  type ModelPaperRead,
  type ReadableSlotKey,
} from '@/lib/verification-paper-read';
import { ONLY_THESE_IDS, OWNER_ID_WORD, judgeOwnerId, maskIdNumber } from '@/lib/owner-id';
import type { PaperRead } from '@/lib/verification-pairs';
import { formatLongDate } from '@/lib/format-date';
import { lastYearsPermitMonth, manilaDayOf, permitEndedOn } from '@/lib/papers-due';
import { foldBusinessName, maskTin, nameSimilarity, samePerson } from '@/lib/auto-verify';
import { isBarangayClearance, notRecognisedBecause } from '@/lib/paper-recognised';
export { isBarangayClearance };

/** Below this similarity (0..1, folded names) a paper is "from a different shop name". */
export const DIFFERENT_NAME_BELOW = 0.6;

import { MAX_TRIES, NOT_RECOGNISED_PREFIX, PAPER_PAGES_PER_DAY, WAITING_KEY, waitingPapers, type WaitingPaper } from '@/lib/paper-intake-shared';
import { MAX_WAITING_PAPERS } from '@/lib/paper-limits';
export { MAX_TRIES };

export type DetectedKind = 'dti' | 'sec' | 'bir' | 'lgu' | 'id' | 'other' | 'unknown';

/** What reading ONE page produced, before any filing decision. */
export type PageRead = {
  r2Key: string;
  /** 0-based page inside a PDF, or null for a picture. */
  page: number | null;
  /** The file failed the type / size / damage check — nothing was read. */
  fileProblem: string | null;
  /** null = the reader could not run (no key, model down). */
  model: ModelPaperRead | null;
  qrTexts: string[];
  /** 🧬 The file's fingerprint (sha256 of its bytes) — kept so the same file sent again is never read (paid) twice. */
  sha256?: string;
  /** When this file was first sent, if the reader was away that time (the server's own read log). Unset = now. */
  sentAt?: string;
  /**
   * Set by the server when this page was NOT sent to the reader: the shop has used today's pages, or the very same
   * file was read before. Never a try, never a charge.
   */
  skip?: { outcome: 'daily_limit' | 'same_file'; message: string; slot?: ReadableSlotKey | null };
};

export type IntakeOutcome =
  | 'read_ok'
  | 'replaced'
  | 'only_one_needed'
  | 'unreadable'
  | 'tries_used_kept'
  | 'tries_used'
  | 'unknown'
  | 'other'
  | 'expired'
  | 'file_refused'
  | 'reader_unavailable'
  | 'different_name'
  | 'daily_limit'
  | 'same_file';

/**
 * 🧾 WHAT DOES NOT COUNT AS A TRY (owner-approved supplier papers demo, DECISION_LOG 7e4de291 — "What doesn't
 * count as a try?"). Only a recognised paper that could not be read cleanly uses one of the three tries; every
 * outcome below leaves `attempts` exactly as it was:
 *   · `other` / `unknown` / `only_one_needed` — a photo of the wrong paper, or one we could not place
 *   · `different_name`  — a paper from a different shop name than the papers already in
 *   · `expired`         — a permit (or DTI/SEC) that has already ended
 *   · `file_refused`    — a file too big to send, or one that does not open
 *   · `reader_unavailable` — our checker being busy or timing out
 * Two more never reach the server at all, so they cannot count by construction: the internet dropping
 * mid-upload, and a file the picker refuses as too big (the upload widget stops both before a ref exists).
 * Held by `lib/paper-intake.test.ts` — every listed outcome is driven through `mergeIntake` and the try count
 * is asserted unchanged.
 */
export const NOT_A_TRY: readonly IntakeOutcome[] = [
  'other',
  'unknown',
  'only_one_needed',
  'different_name',
  'expired',
  'file_refused',
  'reader_unavailable',
  'daily_limit',
  'same_file',
];

export type IntakeReport = {
  r2Key: string;
  page: number | null;
  outcome: IntakeOutcome;
  slot: ReadableSlotKey | null;
  /** The plain sentence for the supplier. Never raw. */
  message: string;
  /** read_ok / replaced: the fields, for READ-ONLY autofill. */
  fields?: Record<string, string>;
  /** Tries used on that slot after this file. */
  attempts?: number;
  /**
   * 🔎 What the reader thought this page was, in its own one sentence (`read_as`) — on a page we could not place or
   * could not read cleanly, so the supplier can tell a bad photo from the wrong paper (owner 2 Dec 2026: "Business
   * permit cannot be detected"). Their own paper, shown back to them only; never logged unmasked.
   */
  saw?: string | null;
  /** 📥 The file is kept and waits to be read (`waiting_to_read`): nothing to upload again. */
  waiting?: boolean;
};

export type SlotEvidence = {
  model: ModelPaperRead | null;
  qrTexts: string[];
  read_at: string;
  /** 🧬 The fingerprint of the file this was read from. */
  sha256?: string;
  /** When the shop sent it, if that was before it was read (the reader was away). */
  sent_at?: string;
};

/** What a filed paper looks like in `doc_uploads[slot]`. */
export type IntakeSlot = {
  r2_key?: string;
  uploaded_at?: string;
  page?: number | null;
  kind?: 'dti' | 'sec' | 'bir' | 'lgu' | 'id';
  attempts: number;
  /** Set on the third unclear try: the file is kept and the supplier types. */
  manual?: boolean;
  typed?: Record<string, string>;
  typed_by_supplier?: boolean;
  evidence?: SlotEvidence;
  read?: PaperRead;
  /** The permit's address, geocoded — a PROPOSAL. Never the shop's pin until confirmed. */
  pin_proposal?: { lat: number; lng: number; address: string; city: string | null } | null;
  /** 🔁 A renewal asks for this paper again: the day the one on file ended (`lib/papers-renewal.ts`). */
  renewal?: { ended_on: string | null };
  /** The reader was away and the shop said which paper this is: nobody read it, a person checks it. Never a read. */
  not_read?: boolean;
  sig?: string;
};

const SLOT_OF: Record<'dti' | 'sec' | 'bir' | 'lgu' | 'id', ReadableSlotKey> = {
  dti: 'dti_certificate',
  sec: 'dti_certificate',
  bir: 'bir_2303',
  lgu: 'mayors_permit',
  id: 'government_id',
};

const PAPER_WORD: Record<ReadableSlotKey, string> = {
  dti_certificate: 'DTI or SEC certificate',
  bir_2303: 'BIR 2303',
  mayors_permit: "Mayor's Permit",
  government_id: 'owner’s ID',
};

/**
 * 📄 PAGES READ PER SHOP PER DAY (owner 2 Dec 2026, verbatim: *"does it auto detect? every upload they make? so if
 * they keep uploading, we keep getting charged?"* → *"limit it to 10 pages"*). Counted per shop, per Manila day, on
 * every page actually sent to the reader. The same file sent again is NOT read and NOT counted (its fingerprint is
 * kept — *"keep a fingerprint, not a copy"*).
 */
export { PAPER_PAGES_PER_DAY };

export const INTAKE_MESSAGE = {
  unclear: 'This copy isn’t clear enough — please upload a cleaner one.',
  keptTyped: 'We still can’t read this copy, so we kept it for a person at Setnayan to check.',
  triesUsed: 'This copy wasn’t clearer, so we kept the one you sent before for a person at Setnayan to check.',
  unknown: 'We couldn’t tell which paper this is. Upload your DTI or SEC certificate, BIR 2303, Mayor’s Permit, or the owner’s ID.',
  other: 'This isn’t one of the papers we need.',
  /** 🪪 Owner's own list (2 Dec 2026). */
  idNotAllowed: `This ID isn’t one we take. ${ONLY_THESE_IDS} Not counted as a try.`,
  idDifferentName: 'This ID’s name doesn’t match the owner on your business papers — upload the owner’s ID. Not counted as a try.',
  /** 📄 Ten pages a day per shop (owner 2 Dec 2026: "limit it to 10 pages"). */
  dailyLimit: `You’ve used today’s ${PAPER_PAGES_PER_DAY} pages. Send this one again tomorrow — it was not kept. Your other papers are still in.`,
  /** 📥 Kept while the reader is away: nothing to upload again. */
  readerDownKept: 'We couldn’t read papers just now. This one is kept, not read yet.',
  dailyLimitKept: `You’ve used today’s ${PAPER_PAGES_PER_DAY} pages. This one is still kept — read it tomorrow.`,
  differentName: 'This paper is for a different shop name than your other papers — upload the one for your shop. Not counted as a try.',
  readerDown: 'We couldn’t read papers just now. Try again in a minute.',
  barangayClearance: 'This is a barangay clearance — we need the Mayor’s / Business Permit from city hall.',
  /** 🏬 A branch sends its own two papers only (owner 8 Dec 2026, Q2); the DTI/SEC and the owner's ID are the shop's. */
  branchUnknown: 'We couldn’t tell which paper this is. Upload this branch’s Business Permit or BIR 2303.',
  notABranchPaper: 'This branch needs only its own Business Permit and BIR 2303 — your DTI or SEC and the owner’s ID come from your main shop. Not counted as a try.',
} as const;


/** Long digit runs (a TIN, a registration number) masked to their last three — for a log line, never the screen. */
export function maskLongNumbers(text: string | null | undefined): string | null {
  if (!text) return null;
  // Seven digits or more is a number worth hiding; a date ("2026-12-31", eight digits) is kept readable.
  return text
    .replace(/\d[\d\s-]{4,}\d/g, (m) => (/^\d{4}-\d{2}-\d{2}$/.test(m) || m.replace(/\D/g, '').length < 7 ? m : (maskTin(m) ?? '•••')))
    .slice(0, 300);
}

/** `admin_audit_log.action` of the one row written per page the intake refused or could not place. */
export const PAPER_REFUSED_AUDIT_ACTION = 'vendor_verification_paper_refused';

/** Outcomes that put a paper on file — every OTHER outcome is a refusal or a page we could not place, and is logged. */
const FILED_OUTCOMES: ReadonlySet<IntakeOutcome> = new Set<IntakeOutcome>(['read_ok', 'replaced', 'tries_used_kept']);

/**
 * 🧾 WHY A PAGE WAS REFUSED, KEPT ON RECORD (owner 2 Dec 2026: "Business permit cannot be detected" — and prod had no
 * record of why, because a refused page is deleted and nothing was logged). One log entry per refused / unplaced page:
 * the outcome, the reader's paper-type guess, its `read_as` sentence, the issuer it read and what it could not read.
 * NO file bytes, NO file key, NO signed link, and every long number masked (a TIN never reaches the log).
 */
export function intakeAuditEntries(
  pages: readonly PageRead[],
  reports: readonly IntakeReport[],
): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const r of reports) {
    if (FILED_OUTCOMES.has(r.outcome)) continue;
    const p = pages.find((x) => x.r2Key === r.r2Key && x.page === r.page) ?? null;
    const m = p?.model ?? null;
    out.push({
      outcome: r.outcome,
      slot: r.slot,
      page: r.page,
      message: maskLongNumbers(r.message),
      file_problem: p?.fileProblem ? maskLongNumbers(p.fileProblem) : null,
      registry: m?.registry ?? null,
      read_as: maskLongNumbers(m?.readAs ?? null),
      issuer: maskLongNumbers(m?.issuer ?? null),
      could_not_read: m ? [...m.couldNotRead] : [],
      qr_found: (p?.qrTexts.length ?? 0) > 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------

export function kindOf(model: ModelPaperRead | null): DetectedKind {
  if (!model) return 'unknown';
  const r = model.registry;
  if (r === 'dti' || r === 'sec' || r === 'bir' || r === 'lgu' || r === 'id' || r === 'other') return r;
  return 'unknown';
}

/** A recognised paper is CLEAN when nothing is unreadable and its key lines are there. */
export function isCleanRead(model: ModelPaperRead): boolean {
  if (model.couldNotRead.length > 0) return false;
  // 🪪 An ID is clean when its holder's name and its number were both read.
  if (model.registry === 'id') return Boolean(model.ownerName && model.idNumber);
  if (!model.accountName && !model.ownerName) return false;
  if ((model.registry === 'dti' || model.registry === 'sec' || model.registry === 'bir') && !model.registrationNumber) {
    return false;
  }
  return true;
}

/** Higher = clearer. Used only to choose between a DTI and an SEC read. */
export function clarity(model: ModelPaperRead | null): number {
  if (!model) return -100;
  return -(model.unsure.length + model.couldNotRead.length * 2);
}

/**
 * Has this paper run out (Manila date)? A Mayor's Permit is asked its own question: last year's still counts when it was
 * sent by 31 January (`permitEndedOn`). `sentOn` = the Manila day it was sent; unset, it is being sent now.
 */
export function expiredOn(model: ModelPaperRead, todayManila: string, sentOn: string | null = null): string | null {
  const exp = model.expirationDate;
  if (!exp) return null;
  if (model.registry === 'lgu') return permitEndedOn(exp, { sentOn: sentOn ?? todayManila, today: todayManila });
  return exp < todayManila ? exp : null;
}

function fieldsFor(slot: ReadableSlotKey, model: ModelPaperRead): Record<string, string> {
  const out: Record<string, string> = {};
  const set = (k: string, v: string | null) => {
    if (v) out[k] = v;
  };
  if (slot === 'dti_certificate') {
    set('registered_business_name', model.accountName);
    set('business_owner_name', model.ownerName);
    set('registration_number_raw', model.registrationNumber);
  } else if (slot === 'bir_2303') {
    set('tin_number', model.registrationNumber);
    set('registered_address', model.address);
  } else if (slot === 'government_id') {
    // 🪪 Shown back to the supplier only, and the number masked to its last four.
    set('owner_name', model.ownerName);
    const t = model.idType;
    if (t === 'philsys' || t === 'drivers_license' || t === 'passport') set('id_kind', OWNER_ID_WORD[t]);
    set('id_number', maskIdNumber(model.idNumber));
  } else {
    set('location_city', model.city);
    set('permit_address', model.address);
  }
  set('valid_until', model.expirationDate);
  return out;
}

function asSlot(v: unknown): IntakeSlot | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return { ...(o as IntakeSlot), attempts: typeof o.attempts === 'number' && o.attempts >= 0 ? Math.floor(o.attempts) : 0 };
}

function hasCleanFile(slot: IntakeSlot | null): boolean {
  return Boolean(slot?.r2_key && slot.evidence?.model && !slot.manual);
}

// ---------------------------------------------------------------------------
// The seal
// ---------------------------------------------------------------------------

/**
 * JSON with every object's keys SORTED, at every depth. `doc_uploads` is a Postgres `jsonb` column, and jsonb
 * stores keys shortest-first, not in the order they were written — so a plain `JSON.stringify` of a slot read back
 * from the database differs from the one that was sealed, and the seal "breaks" on every paper with a read
 * (W1-B37, live 18 Nov 2026: the typed form refused with "Type the details only after three tries." on a paper
 * at try 3, and auto-verify saw every paper as unconfirmed). Sorting makes the payload the same before and after
 * a save. Payloads with no nested objects are unchanged byte for byte.
 */
function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? 'null' : canonicalJson(x))).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Exactly what the final decision relies on, in a fixed order. */
function sealPayload(slotKey: string, s: IntakeSlot): string {
  return canonicalJson([
    'setnayan-paper-seal:v1',
    slotKey,
    s.r2_key ?? null,
    s.page ?? null,
    s.kind ?? null,
    s.attempts,
    s.manual === true,
    s.typed ?? null,
    s.evidence ?? null,
  ]);
}

export function sealSlot(slotKey: string, s: IntakeSlot, key: Uint8Array | string): IntakeSlot {
  const sig = createHmac('sha256', key).update(sealPayload(slotKey, s)).digest('base64url');
  return { ...s, sig };
}

/** The slot, if its seal is intact; else null (→ treated as unread → a person). */
export function openSealedSlot(slotKey: string, raw: unknown, key: Uint8Array | string): IntakeSlot | null {
  const s = asSlot(raw);
  if (!s || typeof s.sig !== 'string') return null;
  const want = createHmac('sha256', key).update(sealPayload(slotKey, s)).digest();
  let got: Buffer;
  try {
    got = Buffer.from(s.sig, 'base64url');
  } catch {
    return null;
  }
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  return s;
}

// ---------------------------------------------------------------------------
// The merge — ONE pass over the whole request, applied to the CURRENT row
// ---------------------------------------------------------------------------

export type IntakeResult = {
  next: Record<string, unknown>;
  reports: IntakeReport[];
  /** Objects to DELETE from storage: everything not filed (only clean files are kept). */
  discard: string[];
  /** Slots this request changed (to be sealed). */
  touched: ReadableSlotKey[];
};

/**
 * File one request's pages into `doc_uploads`. Re-runnable on a fresher row
 * (the caller's compare-and-set retry), because it is a pure function of
 * (current row, pages): that is what keeps parallel uploads from losing a slot.
 */
export function mergeIntake(
  current: unknown,
  pages: readonly PageRead[],
  ctx: {
    nowIso: string;
    todayManila: string;
    key: Uint8Array | string;
    /**
     * 🏬 The papers this upload place takes — unset for the shop (all four). A BRANCH takes only its own Business
     * Permit and BIR 2303 (owner 8 Dec 2026, Q2): any other paper it is sent is refused here, not a try, and its file
     * is not kept.
     */
    onlySlots?: readonly ReadableSlotKey[];
  },
): IntakeResult {
  const base: Record<string, unknown> =
    current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  const reports: IntakeReport[] = [];
  // 📥 The files kept while the reader was away, and those this request leaves waiting.
  const waitingBefore = waitingPapers(base[WAITING_KEY]);
  const wasWaiting = new Set(waitingBefore.map((w) => w.r2_key));
  const stillWaiting = new Map<string, WaitingPaper>();
  const keepWaiting = (p: PageRead): boolean => {
    const before = waitingBefore.find((w) => w.r2_key === p.r2Key);
    if (!before && !stillWaiting.has(p.r2Key) && new Set([...wasWaiting, ...stillWaiting.keys()]).size >= MAX_WAITING_PAPERS) return false;
    stillWaiting.set(p.r2Key, { r2_key: p.r2Key, kept_at: before?.kept_at ?? ctx.nowIso, ...(p.sha256 ? { sha256: p.sha256 } : before?.sha256 ? { sha256: before.sha256 } : {}) });
    return true;
  };
  const touched = new Set<ReadableSlotKey>();
  const keep = new Set<string>();
  const seen = new Set<string>();

  // A slot whose seal does not hold is not trusted as a clean file; only its
  // stored try count carries over.
  const slotNow = (k: ReadableSlotKey): IntakeSlot => {
    // Filed earlier in THIS request: the working copy (sealed at the end).
    if (touched.has(k)) return asSlot(base[k]) ?? { attempts: 0 };
    const raw = base[k];
    const sealed = openSealedSlot(k, raw, ctx.key);
    if (sealed) return sealed;
    const loose = asSlot(raw);
    return { attempts: loose?.attempts ?? 0 };
  };

  for (const p of pages) {
    seen.add(p.r2Key);
    const say = (r: Omit<IntakeReport, 'r2Key' | 'page'>) => reports.push({ r2Key: p.r2Key, page: p.page, ...r });

    // 📄🧬 Not sent to the reader: today's pages are used, or this exact file was read before. Never a try.
    if (p.skip) {
      if (p.skip.outcome === 'daily_limit' && wasWaiting.has(p.r2Key) && keepWaiting(p)) {
        say({ outcome: 'daily_limit', slot: null, message: INTAKE_MESSAGE.dailyLimitKept, waiting: true });
        continue;
      }
      say({ outcome: p.skip.outcome, slot: p.skip.slot ?? null, message: p.skip.message });
      continue;
    }
    if (p.fileProblem) {
      // Not opened just now (no fingerprint: our storage didn't answer) says nothing about a file we already hold.
      if (!p.sha256 && wasWaiting.has(p.r2Key) && keepWaiting(p)) {
        say({ outcome: 'reader_unavailable', slot: null, message: INTAKE_MESSAGE.readerDownKept, waiting: true });
        continue;
      }
      say({ outcome: 'file_refused', slot: null, message: p.fileProblem });
      continue;
    }
    if (!p.model) {
      const kept = keepWaiting(p);
      say({ outcome: 'reader_unavailable', slot: null, message: kept ? INTAKE_MESSAGE.readerDownKept : INTAKE_MESSAGE.readerDown, ...(kept ? { waiting: true } : {}) });
      continue;
    }
    const kind = kindOf(p.model);
    // 🔎 What the reader thought it was, shown back on a page we could not place (owner 2 Dec 2026).
    const saw = p.model.readAs ?? null;
    if (kind === 'unknown') {
      say({ outcome: 'unknown', slot: null, message: ctx.onlySlots ? INTAKE_MESSAGE.branchUnknown : INTAKE_MESSAGE.unknown, saw });
      continue;
    }
    // 🏘 A barangay clearance is never filed as the permit — even when the reader called it `lgu` (owner 2 Dec 2026).
    if (isBarangayClearance(p.model) && (kind === 'other' || kind === 'lgu')) {
      say({ outcome: 'other', slot: null, message: INTAKE_MESSAGE.barangayClearance, saw });
      continue;
    }
    if (kind === 'other') {
      say({ outcome: 'other', slot: null, message: INTAKE_MESSAGE.other, saw });
      continue;
    }
    const slot = SLOT_OF[kind];
    if (ctx.onlySlots && !ctx.onlySlots.includes(slot)) {
      say({ outcome: 'other', slot: null, message: INTAKE_MESSAGE.notABranchPaper, saw });
      continue;
    }
    const cur = slotNow(slot);
    // 🔁 A renewal's ask for this paper ("Ended 31 Dec 2026") stays with its place, an unclear copy and a filed one
    // included: taken out again, or sent back, the row asks for the same paper with the same words.
    const askedAgain = renewalAsk(base[slot]);

    // 🪪 THE OWNER'S ID — only a National ID, a Driver's License or a Passport (owner 2 Dec 2026). Any other ID is
    // refused, not a try; the one we take must be the OWNER's: its holder is the owner on the business papers.
    if (kind === 'id') {
      const verdict = judgeOwnerId(
        { idType: p.model.idType ?? null, idNumber: p.model.idNumber ?? null, ownerName: p.model.ownerName, expirationDate: p.model.expirationDate, mrz: p.model.mrz ?? [] },
        ctx.todayManila,
      );
      if (verdict.kind === 'not_allowed') {
        say({ outcome: 'other', slot: null, message: INTAKE_MESSAGE.idNotAllowed, saw });
        continue;
      }
      const owners: string[] = [];
      for (const k of BUSINESS_PAPER_SLOTS) {
        const other = slotNow(k);
        if (hasCleanFile(other) && other.evidence?.model?.ownerName) owners.push(other.evidence.model.ownerName);
      }
      if (p.model.ownerName && owners.length > 0 && !owners.some((o) => samePerson(o, p.model!.ownerName!))) {
        say({ outcome: 'different_name', slot, message: INTAKE_MESSAGE.idDifferentName });
        continue;
      }
    }

    // A paper from a DIFFERENT shop name than the clean papers already in is not one of theirs — refused, not a
    // try (NOT_A_TRY). Compared on the REGISTERED names only (account + owner, folded), never the shop's own name,
    // and only when both sides were read: a name we could not read proves nothing either way.
    const theseNames = new Set([p.model.accountName, p.model.ownerName].filter(Boolean).map((n) => foldBusinessName(n!)));
    const otherNames = new Set<string>();
    // The business papers are compared with each other only — never with the owner's ID, which carries a person's
    // name and no business name (an SEC company would never match it). The ID is matched on its own, above.
    for (const k of kind === 'id' ? [] : BUSINESS_PAPER_SLOTS) {
      if (k === slot) continue;
      const other = slotNow(k);
      if (!hasCleanFile(other)) continue;
      for (const n of [other.evidence?.model?.accountName, other.evidence?.model?.ownerName]) if (n) otherNames.add(foldBusinessName(n));
    }
    // Only a CLEARLY different name is refused here (under DIFFERENT_NAME_BELOW alike). A near match ("Liwanag Photo
    // & Film" beside "Liwanag Photo and Film Services") is filed, and the Submit check (auto-verify, check 2) sends
    // it to a person — refusing it here would leave a real shop unable to file its own paper.
    const best = Math.max(0, ...[...theseNames].flatMap((a) => [...otherNames].map((b) => nameSimilarity(a, b))));
    // 🧑 The same OWNER printed in another order is the same shop (owner walk 2 Dec 2026: a BIR 2303 prints the
    // taxpayer surname first, "CASASOLA, INDALECIO S. II", beside the DTI's "INDALECIO SACDALAN CASASOLA II").
    const samePersonAnywhere = [...theseNames].some((a) => [...otherNames].some((b) => samePerson(a, b)));
    if (theseNames.size > 0 && otherNames.size > 0 && best < DIFFERENT_NAME_BELOW && !samePersonAnywhere) {
      say({ outcome: 'different_name', slot, message: INTAKE_MESSAGE.differentName });
      continue;
    }

    if (!isCleanRead(p.model)) {
      if (cur.not_read && cur.r2_key) {
        // The copy kept for a person stays with them: an unclear one never knocks it out, and is not a try.
        say({ outcome: 'unknown', slot, message: `This copy isn’t clear enough, so we kept the ${PAPER_WORD[slot]} you sent before for a person to check.` });
        continue;
      }
      if (hasCleanFile(cur)) {
        // A clean copy is already filed: an unclear one never knocks it out, and is not a try.
        say({ outcome: 'unknown', slot, message: `Your ${PAPER_WORD[slot]} is already in — this copy was not clearer, so we kept the one you sent before.` });
        continue;
      }
      // 🧑‍💼 PAST THE TRIES, A PERSON — NEVER A LOCKED DOOR (owner ruling 17, walk W1-B13, 16 Nov 2026: "after the
      // 3rd refused paper, the paper goes to admin review instead of locking the supplier out"). A copy already kept
      // for a person stays with them; when NONE is kept (its seal did not hold, so only the try count carried over),
      // this copy is kept for a person instead of the old "you've used your three tries" refusal, which filed
      // nothing and could never be passed. MANUAL = the existing admin queue's "typed after three tries" paper.
      if (cur.attempts >= MAX_TRIES && cur.r2_key && cur.manual) {
        say({ outcome: 'tries_used', slot, message: INTAKE_MESSAGE.triesUsed, attempts: cur.attempts });
        continue;
      }
      const attempts = Math.min(cur.attempts + 1, MAX_TRIES);
      if (attempts < MAX_TRIES) {
        // REFUSED AND NOT KEPT — only the try is written.
        base[slot] = { ...stripFile(cur), attempts, ...(askedAgain ? { renewal: askedAgain } : {}) };
        touched.add(slot);
        say({ outcome: 'unreadable', slot, message: INTAKE_MESSAGE.unclear, attempts, saw: p.model.readAs ?? null });
        continue;
      }
      // The third unclear try: KEEP the file, open the typed form.
      base[slot] = {
        r2_key: p.r2Key,
        uploaded_at: ctx.nowIso,
        page: p.page,
        kind,
        attempts,
        manual: true,
        evidence: { model: p.model, qrTexts: p.qrTexts, read_at: ctx.nowIso, ...(p.sha256 ? { sha256: p.sha256 } : {}), ...(p.sentAt ? { sent_at: p.sentAt } : {}) },
        read: toPaperRead(slot, p.model, ctx.nowIso),
        ...(askedAgain ? { renewal: askedAgain } : {}),
      } satisfies IntakeSlot;
      touched.add(slot);
      keep.add(p.r2Key);
      say({ outcome: 'tries_used_kept', slot, message: INTAKE_MESSAGE.keptTyped, attempts });
      continue;
    }

    const exp = expiredOn(p.model, ctx.todayManila, manilaDayOf(p.sentAt)) ?? (kind === 'lgu' ? olderThanOnFile(p.model, cur, askedAgain, ctx.todayManila) : null);
    if (exp) {
      // REFUSED, NOT STORED, NOT A TRY (owner: "we also detect if the document is expired").
      say({ outcome: 'expired', slot, message: `This ${PAPER_WORD[slot]} ended on ${formatLongDate(exp)} — please upload your current one.` });
      continue;
    }

    // DTI or SEC — ONE paper. Keep the clearer; tell them only one is needed.
    if (slot === 'dti_certificate' && cur.kind && cur.kind !== kind && hasCleanFile(cur)) {
      if (clarity(cur.evidence?.model ?? null) >= clarity(p.model)) {
        say({ outcome: 'only_one_needed', slot, message: 'Only one of DTI or SEC is needed — we kept the clearer one you sent before.' });
        continue;
      }
    }

    const replacing = hasCleanFile(cur);
    const prior = cur.r2_key ?? null;
    base[slot] = {
      r2_key: p.r2Key,
      uploaded_at: ctx.nowIso,
      page: p.page,
      kind,
      attempts: cur.attempts,
      evidence: { model: p.model, qrTexts: p.qrTexts, read_at: ctx.nowIso, ...(p.sha256 ? { sha256: p.sha256 } : {}), ...(p.sentAt ? { sent_at: p.sentAt } : {}) },
      read: { ...toPaperRead(slot, p.model, ctx.nowIso), qrText: p.qrTexts[0] ?? null, qrUnreadable: p.qrTexts.length === 0 },
      ...(askedAgain ? { renewal: askedAgain } : {}),
    } satisfies IntakeSlot;
    touched.add(slot);
    keep.add(p.r2Key);
    if (prior && prior !== p.r2Key) keep.delete(prior);
    const crossKind = replacing && cur.kind && cur.kind !== kind && slot === 'dti_certificate';
    // 🛂 W1-B34: filed is not Recognised. A paper with a TEST stamp, a missing line or an issuer that is not the
    // government body is kept (the machine never refuses) and told plainly that a person checks it — never "Read as".
    const held = notRecognisedBecause(p.model);
    say({
      outcome: replacing ? (crossKind ? 'only_one_needed' : 'replaced') : 'read_ok',
      slot,
      message: held
        ? `${NOT_RECOGNISED_PREFIX}${held.charAt(0).toUpperCase()}${held.slice(1)}. A person at Setnayan will check it.`
        : replacing
          ? crossKind
            ? 'Only one of DTI or SEC is needed — this one was clearer, so it replaced the other.'
            : `This replaced the ${PAPER_WORD[slot]} you sent before.`
          : `Read as your ${PAPER_WORD[slot]}.`,
      fields: fieldsFor(slot, p.model),
      attempts: cur.attempts,
    });
  }

  // Anything this request brought that is not filed now is not kept.
  const filed = new Set<string>();
  for (const k of ALL_PAPER_SLOTS) {
    const s = asSlot(base[k]);
    if (s?.r2_key) filed.add(s.r2_key);
  }
  // 📥 What waits now: the ones this request left unread, and the ones it didn't touch — except a file sent again just
  // now (the same fingerprint), which the new upload replaces.
  const sentAgain = new Set(pages.map((p) => p.sha256).filter(Boolean));
  const replaced = waitingBefore.filter((w) => !seen.has(w.r2_key) && w.sha256 && sentAgain.has(w.sha256));
  const waitingNow = [
    ...waitingBefore.filter((w) => !seen.has(w.r2_key) && !replaced.includes(w)),
    ...stillWaiting.values(),
  ];
  if (waitingNow.length > 0) base[WAITING_KEY] = waitingNow;
  else delete base[WAITING_KEY];
  const waits = new Set(waitingNow.map((w) => w.r2_key));
  const discard = [...seen, ...replaced.map((w) => w.r2_key)].filter((r) => !filed.has(r) && !waits.has(r));

  for (const k of touched) {
    base[k] = sealSlot(k, base[k] as IntakeSlot, ctx.key);
  }
  return { next: base, reports, discard, touched: [...touched] };
}

/** What a renewal left on a slot that has no file: the day the last paper ended. */
function renewalAsk(raw: unknown): { ended_on: string | null } | null {
  const mark = asSlot(raw)?.renewal;
  return mark && typeof mark === 'object' && 'ended_on' in mark ? { ended_on: mark.ended_on ?? null } : null;
}

/**
 * Last year's permit never takes the place of a newer one, nor answers a renewal that asks for the one after it: then it
 * is over, as ever. Its printed day, or null.
 */
function olderThanOnFile(model: ModelPaperRead, cur: IntakeSlot, asked: { ended_on: string | null } | null, todayManila: string): string | null {
  const exp = model.expirationDate;
  if (!exp || exp >= todayManila) return null;
  const filed = hasCleanFile(cur) ? (cur.evidence?.model?.expirationDate ?? null) : null;
  return (filed !== null && filed > exp) || (asked?.ended_on != null && asked.ended_on >= exp) ? exp : null;
}

function stripFile(s: IntakeSlot): IntakeSlot {
  return { attempts: s.attempts };
}

/**
 * The typed form, after the third try (owner: "Yes, keep it"). Only for a
 * slot that is MANUAL — never to overwrite a clean read — and the typed values
 * are stored apart from the evidence: they are never evidence.
 */
export function fileTypedValues(
  current: unknown,
  slot: ReadableSlotKey,
  typed: Record<string, string>,
  key: Uint8Array | string,
): { ok: true; next: Record<string, unknown> } | { ok: false; error: string } {
  const base: Record<string, unknown> =
    current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  const s = openSealedSlot(slot, base[slot], key);
  if (!s || !s.manual || s.attempts < MAX_TRIES || !s.r2_key) {
    return { ok: false, error: 'Type the details only after three tries.' };
  }
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(typed)) {
    if (typeof v === 'string' && v.trim()) clean[k.slice(0, 40)] = v.trim().slice(0, 300);
  }
  base[slot] = sealSlot(slot, { ...s, typed: clean, typed_by_supplier: true, manual: true }, key);
  return { ok: true, next: base };
}

/**
 * 🗑 A FILED PAPER CAN BE TAKEN BACK (owner 2 Dec 2026, verbatim: *"if they submitted a different document, how can
 * they delete the uploaded file?"*). While the application is still the supplier's own draft, a filed paper can be
 * removed: its slot is emptied entirely — the file reference, the sealed read, the typed details, the pin proposal
 * AND the try count (a removal starts that paper over at try 1). Nothing of it survives, so it can never later count
 * as a read paper: `paperState` reads an absent slot as "Waiting for a photo", `isSlotComplete` as not in, and the
 * Submit check (`openSealedSlot`) finds nothing to open.
 *
 * Only Setnayan's own asks are kept — a send-back's reason (`sent_back`, "Needs a new copy · …") and a renewal's
 * "Ended on …" (`renewal.ended_on`) — so the row asks again for exactly what it asked for. Neither counts as in.
 *
 * Returns the r2 key that was filed (for the caller to delete from storage) or `removed: false` when there was no file.
 */
export function removeFiledPaper(
  current: unknown,
  slot: ReadableSlotKey,
): { removed: true; next: Record<string, unknown>; r2Key: string } | { removed: false; next: Record<string, unknown> } {
  const base: Record<string, unknown> =
    current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  const raw = base[slot];
  const s =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as { r2_key?: unknown; sent_back?: unknown; renewal?: { ended_on?: unknown } | null })
      : null;
  if (!s || typeof s.r2_key !== 'string' || !s.r2_key) return { removed: false, next: base };
  const r2Key = s.r2_key;
  // Markers that say what Setnayan ASKED for (never that a paper is in) stay: a send-back's reason, and a renewal's
  // "Ended on …" — so the row goes back to asking for exactly what it asked for before.
  const keep: Record<string, unknown> = {};
  if (s.sent_back && typeof s.sent_back === 'object') keep.sent_back = s.sent_back;
  if (s.renewal && typeof s.renewal === 'object' && 'ended_on' in s.renewal) keep.renewal = { ended_on: s.renewal.ended_on ?? null };
  if (Object.keys(keep).length > 0) base[slot] = { attempts: 0, ...keep };
  else delete base[slot];
  return { removed: true, next: base, r2Key };
}

/** How long one press owns the files it reads: longer than the reader is given (`INTAKE_BUDGET_MS`). */
const CLAIM_MS = 90_000;

/**
 * 📥 "Read them now": take up to `max` waiting files for THIS press. A file another press took in the last minute and a
 * half is left to it, so pressing twice (or on two phones) never reads one twice.
 */
export function claimWaiting(current: unknown, nowIso: string, max: number): { next: Record<string, unknown>; refs: string[]; busy: boolean } {
  const base: Record<string, unknown> = current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  const now = Date.parse(nowIso);
  const waiting = waitingPapers(base[WAITING_KEY]);
  const taken = (w: WaitingPaper) => {
    const at = Date.parse(w.reading_at ?? '');
    return Number.isFinite(at) && now - at < CLAIM_MS && now >= at;
  };
  const mine = waiting.filter((w) => !taken(w)).slice(0, max);
  if (mine.length > 0) base[WAITING_KEY] = waiting.map((w) => (mine.includes(w) ? { ...w, reading_at: nowIso } : w));
  return { next: base, refs: mine.map((w) => w.r2_key), busy: waiting.length > 0 && mine.length === 0 };
}

/** 📥 Let waiting files go: one (`ref`), or all of them (the papers are sent). Its files are the caller's to delete. */
export function dropWaiting(current: unknown, ref: string | null): { next: Record<string, unknown>; gone: string[] } {
  const base: Record<string, unknown> = current && typeof current === 'object' && !Array.isArray(current) ? { ...(current as Record<string, unknown>) } : {};
  const waiting = waitingPapers(base[WAITING_KEY]);
  const left = ref === null ? [] : waiting.filter((w) => w.r2_key !== ref);
  if (left.length > 0) base[WAITING_KEY] = left;
  else delete base[WAITING_KEY];
  // A PDF whose other page was read is filed under that paper: the file stays.
  const filed = new Set(ALL_PAPER_SLOTS.map((k) => asSlot(base[k])?.r2_key).filter(Boolean));
  return { next: base, gone: waiting.filter((w) => !left.includes(w)).map((w) => w.r2_key).filter((k) => !filed.has(k)) };
}

/**
 * 📥 SENT WITHOUT BEING READ (owner 2 Jan 2027: "Paper reader down: shops may still send papers; they reach the team's
 * queue marked 'not read automatically', a person checks each"). The shop says which paper a WAITING file is, and it is
 * filed there for a person. Only a file that waits can be (the reader was away when it came), only where no paper is in,
 * and it holds no read: every automatic check says so, and nothing approves by it.
 */
export function fileUnread(
  current: unknown,
  args: { ref: string; slot: ReadableSlotKey; nowIso: string; key: Uint8Array | string },
): { ok: true; next: Record<string, unknown> } | { ok: false; error: string } {
  const before = waitingPapers(asRow(current)[WAITING_KEY]).find((w) => w.r2_key === args.ref);
  if (!before) return { ok: false, error: 'That file isn’t waiting any more. Look again.' };
  const reading = Date.parse(args.nowIso) - Date.parse(before.reading_at ?? '');
  if (reading >= 0 && reading < CLAIM_MS) return { ok: false, error: 'We’re reading that file now. Look again in a minute.' };
  const filed = asSlot(asRow(current)[args.slot]);
  const askedAgain = renewalAsk(filed);
  if (filed?.r2_key) return { ok: false, error: `Your ${PAPER_WORD[args.slot]} is already in. Remove it first to send this one.` };
  const { next } = dropWaiting(current, args.ref);
  next[args.slot] = sealSlot(
    args.slot,
    {
      r2_key: args.ref,
      uploaded_at: args.nowIso,
      page: null,
      attempts: filed?.attempts ?? 0,
      not_read: true,
      ...(askedAgain ? { renewal: askedAgain } : {}),
      evidence: { model: null, qrTexts: [], read_at: args.nowIso, sent_at: before.kept_at, ...(before.sha256 ? { sha256: before.sha256 } : {}) },
    },
    args.key,
  );
  return { ok: true, next };
}

function asRow(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/**
 * 🔢 THE REGISTRATION NUMBER COMES OFF THE PAPER (owner 2026-11-14, DECISION_LOG 93ed7cd0 cut 2:
 * "the registration number is read from the papers, not typed").
 *
 * The DTI/SEC slot, already opened through its seal, gives the number the shop's anti-farm claim is made
 * with: the number READ off a clean copy, or — only on the third unclear try, when the slot is MANUAL — the
 * number the supplier typed from that paper. Nothing else: no form field, no unsealed value.
 */
export function registrationNumberOnPaper(dti: IntakeSlot | null): string | null {
  if (!dti?.r2_key) return null;
  const n = dti.manual ? dti.typed?.registration_number_raw : dti.evidence?.model?.registrationNumber;
  return typeof n === 'string' && n.trim() ? n.trim() : null;
}

/**
 * Compare-and-set loop: load the row, merge, save only if nobody wrote in
 * between; otherwise merge AGAIN on the fresher row. The merge is pure, so a
 * retry can never lose a slot another upload filed meanwhile.
 */
export async function casMerge<T>(args: {
  load: () => Promise<{ docUploads: unknown; version: string | null } | null>;
  save: (next: Record<string, unknown>, version: string | null) => Promise<boolean>;
  merge: (current: unknown) => T & { next: Record<string, unknown> };
  tries?: number;
}): Promise<(T & { next: Record<string, unknown> }) | null> {
  for (let i = 0; i < (args.tries ?? 5); i++) {
    const row = await args.load();
    if (!row) return null;
    const out = args.merge(row.docUploads);
    if (await args.save(out.next, row.version)) return out;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 🧬 The same file is never read twice (owner 2 Dec 2026: "keep a fingerprint, not a copy")
// ---------------------------------------------------------------------------

/** What happened the last time one file (fingerprint + page) was read — from the read log, never the file. */
export type PriorRead = {
  outcome: string;
  message: string | null;
  slot: string | null;
  /** When it was first sent while the reader was away. */
  sentAt?: string;
};

/** Outcomes that FILED the page — a re-send of one of these is "already in", not a repeat refusal. */
const FILED: ReadonlySet<string> = new Set(['read_ok', 'replaced', 'tries_used_kept']);

/**
 * Should this page be read at all? 🧬 The same file already on file → "already in". The same file refused before →
 * the same answer again (a repeat of a refused file cannot read any differently). Otherwise null → read it.
 */
export function sameFileAnswer(
  p: { sha256: string; page: number | null },
  onFile: ReadonlyMap<string, ReadableSlotKey>,
  prior: ReadonlyMap<string, PriorRead>,
  todayManila: string,
): PageRead['skip'] | null {
  const k = `${p.sha256}#${p.page ?? 'x'}`;
  const filedAs = onFile.get(k);
  if (filedAs) return { outcome: 'same_file', slot: filedAs, message: `This exact file is already in as your ${SLOT_WORD[filedAs]}. Not counted as a try.` };
  const before = prior.get(k);
  // 🗓 In January a permit that was over may be last year's, which we take: it is read again.
  if (before?.outcome === 'expired' && before.slot === 'mayors_permit' && lastYearsPermitMonth(todayManila)) return null;
  if (before && !FILED.has(before.outcome) && before.outcome !== 'reader_unavailable' && before.outcome !== 'daily_limit') {
    const said = before.message ? ` Last time: “${before.message}”` : '';
    return { outcome: 'same_file', slot: null, message: `You sent this exact file before.${said} Upload a different copy. Not counted as a try.` };
  }
  return null;
}

const SLOT_WORD: Record<ReadableSlotKey, string> = {
  dti_certificate: 'DTI or SEC certificate',
  bir_2303: 'BIR 2303',
  mayors_permit: 'Business Permit',
  government_id: 'owner’s ID',
};

/** The fingerprints of the files already filed in `doc_uploads`, keyed `sha#page`. */
export function filedFingerprints(docUploads: unknown): Map<string, ReadableSlotKey> {
  const out = new Map<string, ReadableSlotKey>();
  if (!docUploads || typeof docUploads !== 'object' || Array.isArray(docUploads)) return out;
  for (const k of ['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'] as const) {
    const s = (docUploads as Record<string, unknown>)[k] as { r2_key?: unknown; page?: unknown; evidence?: { sha256?: unknown } } | undefined;
    if (!s || typeof s.r2_key !== 'string' || typeof s.evidence?.sha256 !== 'string') continue;
    out.set(`${s.evidence.sha256}#${typeof s.page === 'number' ? s.page : 'x'}`, k);
  }
  return out;
}
