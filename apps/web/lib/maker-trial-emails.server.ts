import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatPhp } from '@/lib/php';
import { routes } from '@/lib/routes';
import { MAKERS } from '@/lib/makers';
import { isMakerStoreTool, makerSku, perPeriodWords, toolOfSku, type MakerStoreTool } from '@/lib/supplier-store';
import { renewalUnsubscribeHeaders } from '@/lib/subscription-renewal-emails';
import { MAKER_TRIAL_EMAIL_KINDS, buildMakerTrialEmail, type MakerTrialEmailKind } from '@/lib/maker-trial-emails';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');

type TrialCandidate = {
  order_id: string;
  service_key: string;
  vendor_profile_id: string;
  expires_at: string;
  buyer_email: string;
  buyer_name: string | null;
};

/** The makers' month and year prices, formatted, from the admin-managed catalog. A failed read → no prices (never ₱0). */
async function readMakerPrices(admin: ReturnType<typeof createAdminClient>): Promise<Map<string, string>> {
  const { data, error } = await admin.from('vendor_billing_catalog').select('sku_code, price_php, is_active').like('sku_code', 'vendor_tool_%');
  const out = new Map<string, string>();
  if (error) {
    logQueryError('maker-trial-emails: catalog read', error, {}, 'graceful_degrade');
    return out;
  }
  for (const r of (data ?? []) as { sku_code: string; price_php: number | string | null; is_active: boolean | null }[]) {
    const price = Number(r.price_php);
    if (r.is_active !== true || !Number.isFinite(price) || price <= 0) continue;
    out.set(r.sku_code, perPeriodWords(price, r.sku_code.endsWith('_year') ? 'year' : 'month', formatPhp));
  }
  return out;
}

function makerTitle(tool: MakerStoreTool): string {
  const m = MAKERS.find((x) => x.tool === tool);
  return m ? (m.toolkitTitle ?? m.title) : 'maker';
}

/**
 * 🆓 Sends the maker trial's day-4 and last-day emails (owner 2026-12-01, DECISION_LOG 723109bc). Reads the trials due
 * (`maker_trials_due_for_email`, service role), locks each send in `renewal_reminder_log` (order_id, reminder_window =
 * the kind) BEFORE sending, and releases the lock when the send fails so a later run retries. Rides
 * `runDailyEmailJobs` (no cron), every ~6 h so the last-day window is never skipped.
 */
export async function runMakerTrialEmails(): Promise<{ scanned: number; sent: number }> {
  const admin = createAdminClient();
  let scanned = 0;
  let sent = 0;
  let prices: Map<string, string> | null = null;
  for (const kind of MAKER_TRIAL_EMAIL_KINDS) {
    const { data, error } = await admin.rpc('maker_trials_due_for_email', { p_kind: kind });
    if (error) {
      logQueryError('maker-trial-emails: rpc', error, { kind });
      continue;
    }
    const due = (data ?? []) as TrialCandidate[];
    scanned += due.length;
    if (due.length && !prices) prices = await readMakerPrices(admin);
    for (const c of due) if (await sendOne(admin, kind, c, prices ?? new Map())) sent += 1;
  }
  return { scanned, sent };
}

async function sendOne(admin: ReturnType<typeof createAdminClient>, kind: MakerTrialEmailKind, c: TrialCandidate, prices: Map<string, string>): Promise<boolean> {
  const tool = toolOfSku(c.service_key);
  if (!tool || !isMakerStoreTool(tool)) return false;
  const release = () => admin.from('renewal_reminder_log').delete().eq('order_id', c.order_id).eq('reminder_window', kind);
  const { error: lockErr } = await admin.from('renewal_reminder_log').insert({ order_id: c.order_id, reminder_window: kind });
  if (lockErr) {
    if (lockErr.code !== '23505') logQueryError('maker-trial-emails: lock insert', lockErr, { order_id: c.order_id, kind });
    return false;
  }
  try {
    const email = buildMakerTrialEmail({
      kind,
      name: c.buyer_name,
      maker: makerTitle(tool),
      endsAt: c.expires_at,
      monthPrice: prices.get(makerSku(tool, 'month')) ?? null,
      yearPrice: prices.get(makerSku(tool, 'year')) ?? null,
      keepUrl: `${APP_URL}${routes.vendorDashboard.shop.store.item('tools', tool)}`,
    });
    const result = await sendEmail({ to: c.buyer_email, subject: email.subject, text: email.text, html: email.html, headers: renewalUnsubscribeHeaders() });
    if (result.ok) return true;
    await release();
    return false;
  } catch {
    await release();
    return false;
  }
}
