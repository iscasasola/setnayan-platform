import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { WEDDING_SCREENS_BEFORE_THE_RUN } from '@/lib/onboarding/wedding-cards';
import {
  FIRST_RUN_STEPS,
  FIRST_RUN_STEPS_WITH_DETAIL,
  compareFirstRunRows,
  firstRunScreen,
  firstRunStepLabel,
  isFirstRunStep,
  type FirstRunStep,
} from '@/lib/first-run-steps';

/**
 * 👣 THE ONE admin reader of `first_run_steps` (the list: `lib/first-run-steps.ts`). Service role, admin screens only.
 * A failed read is `{ ok: false }` — the screen says "Couldn't read", never "nothing reached" and never a zero.
 */

type AdminClient = ReturnType<typeof createAdminClient>;

/** The furthest step an account reached: the one it reached LAST. */
export type LastFirstRunStep = { step: FirstRunStep; detail: string; label: string; reachedAt: string };

export async function readLastFirstRunStep(
  admin: AdminClient,
  userId: string,
): Promise<{ ok: true; last: LastFirstRunStep | null } | { ok: false; error: { message: string } }> {
  try {
    const { data, error } = await admin
      .from('first_run_steps')
      .select('step, detail, reached_at')
      .eq('user_id', userId)
      .order('reached_at', { ascending: false })
      .limit(1);
    if (error) {
      console.error('[supabase-error] lib/admin/first-run.ts · from:first_run_steps (last)', error);
      return { ok: false, error: { message: error.message } };
    }
    if (!Array.isArray(data)) return { ok: false, error: { message: 'unexpected shape' } };
    const row = data[0] as { step?: unknown; detail?: unknown; reached_at?: unknown } | undefined;
    if (!row) return { ok: true, last: null };
    if (!isFirstRunStep(row.step) || typeof row.reached_at !== 'string') {
      return { ok: false, error: { message: 'unexpected step' } };
    }
    const detail = typeof row.detail === 'string' ? row.detail : '';
    return {
      ok: true,
      last: { step: row.step, detail, label: firstRunStepLabel(row.step, detail), reachedAt: row.reached_at },
    };
  } catch (err) {
    return { ok: false, error: { message: err instanceof Error ? err.message : 'read threw' } };
  }
}

/** One row of the first-run funnel: a step (and its screen, type or tour step), and how many new accounts reached it. */
export type FirstRunFunnelRow = { step: FirstRunStep; detail: string; label: string; accounts: number };

/** The wedding's screens in their own order, so the funnel reads them top to bottom as a couple meets them. */
const WEDDING_SCREEN_ORDER: readonly string[] = WEDDING_SCREENS_BEFORE_THE_RUN.map((id) => firstRunScreen('wedding', id));

/**
 * The funnel for the host accounts that signed up in the last `days` (RPC `admin_first_run_funnel`; test and internal
 * accounts left out). Rows come back in the first run's own order (`compareFirstRunRows`).
 */
export async function readFirstRunFunnel(
  admin: AdminClient,
  days: number,
): Promise<{ ok: true; rows: FirstRunFunnelRow[] } | { ok: false; error: { message: string } }> {
  try {
    const { data, error } = await admin.rpc('admin_first_run_funnel', { p_days: days });
    if (error) {
      console.error('[supabase-error] lib/admin/first-run.ts · rpc:admin_first_run_funnel', error);
      return { ok: false, error: { message: error.message } };
    }
    if (!Array.isArray(data)) return { ok: false, error: { message: 'unexpected shape' } };
    const rows: FirstRunFunnelRow[] = [];
    for (const r of data as { step: unknown; detail: unknown; accounts: unknown }[]) {
      if (!isFirstRunStep(r.step)) continue; // a step this build does not know yet: left out, never mislabelled
      const detail = typeof r.detail === 'string' ? r.detail : '';
      const accounts = Number(r.accounts);
      if (!Number.isFinite(accounts)) return { ok: false, error: { message: 'unexpected count' } };
      rows.push({ step: r.step, detail, label: firstRunStepLabel(r.step, detail), accounts });
    }
    // A step with no screen that nobody reached is a MEASURED zero (the read answered), so it is drawn as 0 — the
    // funnel shows where people stopped, not only where they went.
    for (const step of FIRST_RUN_STEPS) {
      if (FIRST_RUN_STEPS_WITH_DETAIL.has(step) || rows.some((r) => r.step === step)) continue;
      rows.push({ step, detail: '', label: firstRunStepLabel(step, ''), accounts: 0 });
    }
    rows.sort((a, b) => compareFirstRunRows(a, b, WEDDING_SCREEN_ORDER));
    return { ok: true, rows };
  } catch (err) {
    return { ok: false, error: { message: err instanceof Error ? err.message : 'read threw' } };
  }
}
