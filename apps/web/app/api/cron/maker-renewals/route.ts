import { NextResponse, type NextRequest } from 'next/server';
import { runMakerRenewalsNow } from '@/app/admin/payments/maker-renewals';

/**
 * 🔁 POST /api/cron/maker-renewals — the maker card renewals (owner 2026-12-01, DECISION_LOG f22db349; scope specs
 * MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md §4). Called by `.github/workflows/maker-renewals.yml` at 00:05
 * Manila (a term ends at 00:00) and every hour after; public traffic is the backstop. The run is claimed
 * (`claim_periodic_job`), so a double fire charges nothing twice — and every charge is claimed per attempt as well.
 * Inert while `maya_vault_enabled` is off.
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>` or `x-cron-secret: <CRON_SECRET>`. Timing-safe, fail-closed. The answer
 * says nothing about what was charged.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function POST(req: NextRequest) {
  const expected = process.env.CRON_SECRET ?? '';
  if (!expected) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const authz = req.headers.get('authorization') ?? '';
  const bearer = authz.startsWith('Bearer ') ? authz.slice('Bearer '.length) : '';
  const headerSecret = req.headers.get('x-cron-secret') ?? '';
  const ok = (bearer.length > 0 && timingSafeEqual(bearer, expected)) || (headerSecret.length > 0 && timingSafeEqual(headerSecret, expected));
  if (!ok) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  await runMakerRenewalsNow();
  return NextResponse.json({ ok: true });
}
