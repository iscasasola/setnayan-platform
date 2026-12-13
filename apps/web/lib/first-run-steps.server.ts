import 'server-only';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { inFirstRunWindow, parseFirstRunStep, type FirstRunStep } from '@/lib/first-run-steps';

/**
 * 👣 THE ONE WRITER of `first_run_steps` (the list and the rules: `lib/first-run-steps.ts`).
 *
 *   · NEVER THROWS and never answers with an error: a step that could not be written is logged
 *     (`[supabase-error] …`) and dropped. Nothing a person sees waits on it or can fail because of it.
 *   · FIRST REACH WINS: insert with ON CONFLICT DO NOTHING (`ignoreDuplicates`), so a repeat is a no-op and the
 *     first time is the one kept.
 *   · ONLY A FIRST RUN: an account older than `FIRST_RUN_WINDOW_DAYS` writes nothing. An anonymous draft (the
 *     no-account wedding) IS recorded: signing up keeps its uid, so its earlier steps join the account it becomes.
 *     A draft that never signs up has no `signed_up` row, so the funnel (whose cohort is `signed_up`) never counts it.
 *
 * Two doors call it, never a third:
 *   · the beacon route (`app/api/first-run/step/route.ts`) with the person's OWN session client — RLS lets an
 *     account insert only its own rows;
 *   · server code that already knows the step happened (sign-up, Done on the You card, the Terms agreement, the first
 *     Love Story save) through `recordFirstRunStepAfter`, on the service role, after the response;
 *   · the EVENT COMMIT through `recordFirstRunStepNow`, awaited before the commit answers: Home reads `event_created`
 *     to know the event was made through the guided run (`lib/first-run-home.server.ts`), and the wizard sends the
 *     person to Home the moment the commit answers. Written after the response, Home could read before the row
 *     landed — no setup rows, so the spotlight dropped steps 6–9 and marked the tour seen (controller review, 8 Dec).
 */

type Inserter = {
  from: (table: 'first_run_steps') => {
    upsert: (
      row: Record<string, unknown>,
      opts: { onConflict: string; ignoreDuplicates: boolean },
    ) => PromiseLike<{ error: { message: string; code?: string } | null }>;
  };
};

/** The account a step belongs to: its id and when it was made. */
export type FirstRunAccount = {
  id: string;
  created_at?: string | null;
};

export type FirstRunStepInput = {
  step: FirstRunStep;
  detail?: string | number | null;
  eventId?: string | null;
  eventType?: string | null;
};

/**
 * Writes one step now. Resolves `true` when the row is there (written, or already there), `false` when it was not
 * written for any reason. Never rejects.
 */
export async function writeFirstRunStep(
  client: Inserter,
  account: FirstRunAccount,
  input: FirstRunStepInput,
  now: number = Date.now(),
): Promise<boolean> {
  try {
    if (!account?.id) return false;
    if (!inFirstRunWindow(account.created_at ?? null, now)) return false;
    const row = parseFirstRunStep(input);
    if (!row) return false;
    const { error } = await client.from('first_run_steps').upsert(
      {
        user_id: account.id,
        step: row.step,
        detail: row.detail,
        event_id: row.eventId,
        event_type: row.eventType,
      },
      { onConflict: 'user_id,step,detail', ignoreDuplicates: true },
    );
    if (error) {
      console.error('[supabase-error] lib/first-run-steps.server.ts · from:first_run_steps.upsert', error);
      return false;
    }
    return true;
  } catch (caught) {
    console.error('[supabase-error] lib/first-run-steps.server.ts · threw', caught);
    return false;
  }
}

/** The service-role writer both server doors share. Never throws: a client that cannot be made is logged, false. */
async function writeOnServiceRole(account: FirstRunAccount, input: FirstRunStepInput): Promise<boolean> {
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (caught) {
    console.error('[supabase-error] lib/first-run-steps.server.ts · createAdminClient threw', caught);
    return false;
  }
  return writeFirstRunStep(admin as unknown as Inserter, account, input);
}

/**
 * For a step something READS on the very next page (`event_created`): written NOW, on the service role, and awaited by
 * the caller, so the row is there before the response leaves. Still never throws and never fails the caller — a step
 * that could not be written is logged and the commit goes on (`true` = the row is there).
 */
export async function recordFirstRunStepNow(account: FirstRunAccount | null | undefined, input: FirstRunStepInput): Promise<boolean> {
  if (!account?.id) return false;
  return writeOnServiceRole(account, input);
}

/**
 * For server code: records the step AFTER the response has gone (`after()`), on the service role. The caller's own
 * work never waits for it. Outside a request (a script, a test) it simply runs unawaited.
 */
export function recordFirstRunStepAfter(account: FirstRunAccount | null | undefined, input: FirstRunStepInput): void {
  if (!account?.id) return;
  const run = async () => {
    await writeOnServiceRole(account, input);
  };
  try {
    after(run);
  } catch {
    void run();
  }
}
