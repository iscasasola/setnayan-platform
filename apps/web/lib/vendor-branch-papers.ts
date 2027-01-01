/**
 * 🏬 A BRANCH'S OWN TWO PAPERS (owner 8 Dec 2026, Q2 — "Yes, both"; specs DECISION_LOG 2026-12-08 "BRANCHES: PAPERS FIRST, ONE AT A TIME, NO LIMIT").
 *
 * A branch is accepted on ITS OWN Business (Mayor's) Permit and ITS OWN BIR 2303. The DTI/SEC registration and the
 * owner's ID are the main shop's, which is verified first. The papers live in `vendor_branch_papers.doc_uploads`
 * (migration 20271381219862) in the SAME slot shape as the shop's own papers, filed by the one upload place
 * (`lib/paper-intake.ts`, `onlySlots`) and sealed the same way.
 *
 * Pure: imported by the supplier's screen, the branch actions and the admin review alike.
 */
import type { ReadableSlotKey } from '@/lib/verification-paper-read';
import type { IntakeSlot } from '@/lib/paper-intake';
import { WAITING_KEY, waitingPapers } from '@/lib/paper-intake-shared';

/** The two papers a branch sends, in the upload place's order. */
export const BRANCH_PAPER_SLOTS = ['bir_2303', 'mayors_permit'] as const satisfies readonly ReadableSlotKey[];
export type BranchPaperSlot = (typeof BRANCH_PAPER_SLOTS)[number];

export function isBranchPaperSlot(v: unknown): v is BranchPaperSlot {
  return (BRANCH_PAPER_SLOTS as readonly unknown[]).includes(v);
}

/** The words each paper is named by, on the supplier's screen and the admin's. */
export const BRANCH_PAPER_TITLE: Record<BranchPaperSlot, string> = {
  bir_2303: 'BIR 2303',
  mayors_permit: 'Business Permit',
};

/** A send-back reason the supplier reads — the database holds the same ceiling (`vendor_branches_review_reason_short`). */
export const BRANCH_REVIEW_REASON_MAX = 500;

/** The file key of one filed paper, or null. */
export function branchPaperKey(docUploads: unknown, slot: BranchPaperSlot): string | null {
  if (!docUploads || typeof docUploads !== 'object' || Array.isArray(docUploads)) return null;
  const s = (docUploads as Record<string, unknown>)[slot];
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
  const k = (s as { r2_key?: unknown }).r2_key;
  return typeof k === 'string' && k.trim() ? k : null;
}

/**
 * Both papers are filed — the same test the database makes before a branch is sent or accepted
 * (`vendor_branch_papers_complete`): a file in each of the two slots.
 */
export function branchPapersComplete(docUploads: unknown): boolean {
  return BRANCH_PAPER_SLOTS.every((slot) => branchPaperKey(docUploads, slot) !== null);
}

/** The model's names for a TIN and its number, in "could not read" and "unsure". */
const TIN_LINES = ['registration_number', 'registrationNumber', 'tin'];

/**
 * How a branch's BIR 2303 ends when the TIN read on it is a main shop's: "000" (or "00000"), else null. Said, never a
 * refusal: the team decides. Null too when the paper wasn't read, a line of the number was unclear, two numbers were
 * read, or no ending is printed.
 */
export function mainShopTinEnding(docUploads: unknown): string | null {
  if (!docUploads || typeof docUploads !== 'object' || Array.isArray(docUploads)) return null;
  const model = ((docUploads as Record<string, unknown>).bir_2303 as IntakeSlot | null | undefined)?.evidence?.model;
  if (!model || [...(model.unsure ?? []), ...(model.couldNotRead ?? [])].some((k) => TIN_LINES.includes(k))) return null;
  const read = [...new Set([model.registrationNumber, model.tin].filter((v): v is string => Boolean(v)).map((v) => v.replace(/[\s-]+/g, '')))];
  return read.length === 1 ? (/^\d{9}(0{3}|0{5})$/.exec(read[0]!)?.[1] ?? null) : null;
}

/** The one line for it: the shop also reads that it may send the paper as it is. */
export function mainShopTinLine(docUploads: unknown, reader: 'shop' | 'team'): string | null {
  const end = mainShopTinEnding(docUploads);
  if (!end) return null;
  const fact = `This TIN ends in ${end}, the main shop’s number. A branch’s own ends in its branch code.`;
  return reader === 'shop' ? `${fact} You can still send it.` : fact;
}

/** Every file a branch's papers name — what Delete request removes from storage. */
export function branchPaperKeys(docUploads: unknown): string[] {
  // …and the files kept while the reader was away: they go with the request too.
  const waiting = waitingPapers((docUploads as Record<string, unknown> | null | undefined)?.[WAITING_KEY]).map((w) => w.r2_key);
  return [...new Set([...BRANCH_PAPER_SLOTS.map((slot) => branchPaperKey(docUploads, slot)).filter((k): k is string => k !== null), ...waiting])];
}

/**
 * Where a branch's paper files go: inside the shop's own private verification folder (so the folder pin that guards
 * the shop's papers, `vendorVerificationDocPolicy`, guards these too), one folder per branch.
 */
export function branchPaperFolder(vendorProfileId: string, branchId: string): string {
  return `vendors/${vendorProfileId}/verification/branches/${branchId}`;
}
