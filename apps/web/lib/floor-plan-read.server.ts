import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { floorPlanPolicy, parseClientRef } from '@/lib/r2-client-ref';
import { r2GetBytes } from '@/lib/r2';
import { RECEIPT_READ_MODEL, receiptReaderConfigured } from '@/lib/payment-receipt-read.server';
import { PAPER_MAX_BYTES, checkPaperFile, paperToModelBlock, type ModelBlock } from '@/lib/verification-paper-file';
import { FLOOR_PLAN_PROMPT, parseFloorPlanJson, sniffCad, type PlanReadOutcome } from '@/lib/floor-plan-read';

/**
 * lib/floor-plan-read.server.ts — the ONE seam that shows a venue's floor plan to a model (owner 5 Dec 2026, "Approve as
 * drawn"; DECISION_LOG 2026-12-05 "VENUES READ A FLOOR PLAN INTO SPACES").
 *
 * Copied from `verification-paper-read.server.ts` on purpose: the same client, the same model constant
 * (`RECEIPT_READ_MODEL`), the same file check (`checkPaperFile`, decided from the BYTES, never the name), the same
 * downscale (`paperToModelBlock`) and the same timeout shape, so the app reads a picture one way.
 *
 * ⛔ IT WRITES NOTHING. The read lives on the review screen only; nothing is saved until the venue presses
 * "Add these halls" (`op: 'addFromPlan'`). The file was saved BEFORE this runs, so a failed read costs only the read.
 *
 * 🔒 The file is fetched ONLY from this shop's own `supplier-files/<shop>/floor-plans/` folder (`floorPlanPolicy`):
 * the shop id comes from the signed-in shop, never from the ref the phone sent.
 *
 * ⚠ NEVER THROWS. No key, a model error, a timeout, an answer that is not the JSON asked for: `{ status: 'failed' }`,
 * which the sheet draws as "We couldn't read this plan just now." with Try again and Add halls by hand.
 */

/** The venue waits on this one (the reading skeleton), so it ends well inside a server action's lifetime. */
const READ_TIMEOUT_MS = 50_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`floor plan read timed out after ${ms}ms`)), ms)),
  ]);
}

/** Ask the model for the plan as JSON. Null on ANY failure (logged, never thrown). */
async function transcribe(bytes: Uint8Array, timeoutMs: number = READ_TIMEOUT_MS): Promise<string | null> {
  let block: ModelBlock;
  try {
    block = await paperToModelBlock(bytes);
  } catch (e) {
    console.error('[readFloorPlan] file', e instanceof Error ? e.message : String(e));
    return null;
  }
  try {
    const client = new Anthropic();
    const res = await withTimeout(
      client.messages.create({
        model: RECEIPT_READ_MODEL,
        max_tokens: 4096,
        messages: [{ role: 'user', content: [block, { type: 'text', text: FLOOR_PLAN_PROMPT }] }],
      }),
      timeoutMs,
    );
    return res.content
      .filter((b): b is { type: 'text'; text: string } & typeof b => b.type === 'text')
      .map((b) => b.text)
      .join('\n');
  } catch (e) {
    console.error('[readFloorPlan] model', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** The plain file name from the stored key (`<uuid>-<name>`), for "Quezon_Ballroom_plan.pdf · saved". */
export function fileNameOfKey(key: string): string {
  const last = key.split('/').pop() ?? '';
  return last.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '') || 'Your plan';
}

/**
 * Read one saved floor plan. `vendorProfileId` is the SIGNED-IN shop's (the dispatcher's `shop()`), never the caller's
 * word. NEVER THROWS.
 */
export async function readFloorPlan(args: { vendorProfileId: string; ref: string }): Promise<PlanReadOutcome> {
  try {
    const asset = parseClientRef(args.ref, floorPlanPolicy(args.vendorProfileId));
    if (!asset) return { status: 'failed', fileName: 'Your plan' };
    const fileName = fileNameOfKey(asset.key);

    let bytes: Uint8Array;
    try {
      ({ bytes } = await withTimeout(r2GetBytes({ bucket: asset.bucket, key: asset.key }), READ_TIMEOUT_MS));
    } catch (e) {
      console.error('[readFloorPlan] fetch', e instanceof Error ? e.message : String(e));
      return { status: 'failed', fileName };
    }

    // Refused before any model sees it: CAD (answer 1), too big, not a PDF or a picture.
    if (sniffCad(bytes)) return { status: 'refused', reason: 'cad' };
    if (bytes.byteLength > PAPER_MAX_BYTES) return { status: 'refused', reason: 'too_big' };
    const check = await checkPaperFile(bytes);
    if (!check.ok) return { status: 'refused', reason: 'not_plan' };

    if (!receiptReaderConfigured()) return { status: 'failed', fileName };
    const answer = await transcribe(bytes);
    const read = answer ? parseFloorPlanJson(answer) : null;
    if (!read) return { status: 'failed', fileName };
    if (read.halls.filter((h) => !h.area).length === 0) return { status: 'empty', fileName };
    return { status: 'read', read, fileName };
  } catch (e) {
    console.error('[readFloorPlan] unexpected', e instanceof Error ? e.message : String(e));
    return { status: 'failed', fileName: 'Your plan' };
  }
}
