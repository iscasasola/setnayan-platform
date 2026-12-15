import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { envUpdatedAtMap, listProjectEnvMeta, vercelEnvConfigured } from '@/lib/vercel-env';
import { SECRET_REGISTRY } from './rotation-registry';
import { buildMaintenanceRows, maintenanceAlert, type MaintenanceAlert } from './status';

/**
 * 🔧 ADMIN › MAINTENANCE — the two reads every status needs, in one place (owner 13 Dec 2026, "one place for all
 * maintenance"). The page (app/admin/secrets/page.tsx) and the admin-home line (app/admin/_maintenance-strip.tsx)
 * both read through here and compute through `buildMaintenanceRows`, so the two can never disagree about a row.
 *
 * Metadata only: the rotation log holds dates and notes, and the Vercel listing strips every value.
 */
export async function readMaintenanceInputs() {
  const vercelWritable = vercelEnvConfigured();
  const admin = createAdminClient();
  const [rotationRes, envRes] = await Promise.all([
    admin.from('platform_secret_rotations').select('secret_id, last_rotated_at, note'),
    // Metadata only — listProjectEnvMeta() strips every value before returning.
    vercelWritable
      ? listProjectEnvMeta()
      : Promise.resolve({ ok: false as const, status: 0, error: 'vercel_not_configured' }),
  ]);
  return { rotationRes, envRes, vercelWritable };
}

/** The admin-home verdict: one line for anything red or amber, a warning when the log can't be read, else null. */
export async function readMaintenanceAlert(now: Date = new Date()): Promise<MaintenanceAlert> {
  const { rotationRes, envRes } = await readMaintenanceInputs();
  if (rotationRes.error) return maintenanceAlert([], true);
  const rows = buildMaintenanceRows(
    SECRET_REGISTRY,
    (rotationRes.data ?? []) as { secret_id: string; last_rotated_at: string | null; note: string | null }[],
    envRes.ok ? envUpdatedAtMap(envRes.data) : {},
    now,
  );
  return maintenanceAlert(
    rows.map((r) => r.status),
    false,
  );
}
