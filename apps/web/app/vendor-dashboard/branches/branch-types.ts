/**
 * Branch action result types — kept OUT of actions.ts because a `'use server'`
 * module may only export async functions (a value export like BRANCH_IDLE or a
 * plain type would break the build). The client (branch-manager) imports these;
 * the server actions import the type and return it.
 */

// A type-only import: erased, so the client that imports this file never loads paper-intake (node:crypto).
import type { IntakeReport } from '@/lib/paper-intake';

export type BranchActionState =
  | { status: 'idle' }
  | {
      status: 'success';
      kind: 'created' | 'renewed' | 'cancelled';
      message: string;
      referenceCode?: string;
    }
  | { status: 'error'; message: string };

export const BRANCH_IDLE: BranchActionState = { status: 'idle' };

/**
 * 🏬 What `branchRequest` answers (owner 8 Dec 2026, a branch's own papers). The SAME shape the shop's upload place
 * reads from its own action (`DocSlotSaveResult`'s ok / error / reports), so the one upload place reads either.
 */
export type BranchRequestResult =
  | { ok: true; reports?: IntakeReport[] }
  | { ok: false; error: string };
