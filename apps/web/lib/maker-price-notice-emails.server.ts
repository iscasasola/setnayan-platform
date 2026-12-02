import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatPhp } from '@/lib/php';
import { routes } from '@/lib/routes';
import { MAKERS } from '@/lib/makers';
import { isMakerStoreTool, makerSku, periodOfSku, perPeriodWords, toolOfSku, type MakerStoreTool } from '@/lib/supplier-store';
import { renewalUnsubscribeHeaders } from '@/lib/subscription-renewal-emails';
import { buildMakerPriceNoticeEmail } from '@/lib/maker-price-notice-emails';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');

type Notice = { notice_id: string; sku_code: string; old_price_php: number | string; new_price_php: number | string; effective_at: string };

function makerTitle(tool: MakerStoreTool): string {
  const m = MAKERS.find((x) => x.tool === tool);
  return m ? (m.toolkitTitle ?? m.title) : 'maker';
}

/**
 * 💳 Sends each maker price notice once (owner 2026-12-01, f22db349): CLAIMS the notice first (`emailed_at`, a
 * conditional UPDATE — two runs never both send), then emails every shop whose maker renews by card on that SKU's
 * period. A by-hand payer is not emailed: they see the price each time they pay (scope §4 assumption). Rides
 * `runDailyEmailJobs`.
 */
export async function runMakerPriceNoticeEmails(): Promise<{ scanned: number; sent: number }> {
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const { data, error } = await admin
    .from('vendor_maker_price_notices')
    .select('notice_id, sku_code, old_price_php, new_price_php, effective_at')
    .is('emailed_at', null)
    .gt('effective_at', nowIso)
    .limit(50);
  if (error) {
    logQueryError('maker-price-notice-emails: read', error, {});
    return { scanned: 0, sent: 0 };
  }
  let sent = 0;
  const notices = (data ?? []) as Notice[];
  for (const n of notices) {
    const { data: claimed, error: claimErr } = await admin
      .from('vendor_maker_price_notices')
      .update({ emailed_at: nowIso })
      .eq('notice_id', n.notice_id)
      .is('emailed_at', null)
      .select('notice_id');
    if (claimErr) {
      console.error('[maker-price-notice-emails] notice claim refused', n.notice_id, claimErr.message);
      continue;
    }
    if ((claimed ?? []).length === 0) continue; // another run claimed it
    sent += await sendNotice(admin, n);
  }
  return { scanned: notices.length, sent };
}

async function sendNotice(admin: ReturnType<typeof createAdminClient>, n: Notice): Promise<number> {
  const tool = toolOfSku(n.sku_code);
  const period = periodOfSku(n.sku_code);
  if (!tool || !isMakerStoreTool(tool) || !period) return 0;
  const { data, error } = await admin
    .from('vendor_maker_subscriptions')
    .select('vendor_profile_id, agreed_price_php, vendor_profiles(user_id, users(email, display_name))')
    .eq('tool_sku', makerSku(tool, 'month'))
    .eq('period', period)
    .eq('auto_renew', true);
  if (error) {
    logQueryError('maker-price-notice-emails: subscribers', error, { notice: n.notice_id });
    return 0;
  }
  const subs = (data ?? []) as unknown as {
    vendor_profile_id: string;
    agreed_price_php: number | string;
    vendor_profiles: { user_id: string; users: { email: string | null; display_name: string | null } | null } | null;
  }[];
  // Each shop's next renewal: the end of its latest maker term (never copied — read from the orders).
  const { data: terms } = await admin
    .from('orders')
    .select('vendor_profile_id, expires_at')
    .in('vendor_profile_id', subs.map((s) => s.vendor_profile_id))
    .in('service_key', [makerSku(tool, 'month'), makerSku(tool, 'year')])
    .in('status', ['paid', 'fulfilled'])
    .gt('expires_at', new Date().toISOString());
  const nextOf = new Map<string, string>();
  for (const t of (terms ?? []) as { vendor_profile_id: string; expires_at: string }[]) {
    const prev = nextOf.get(t.vendor_profile_id);
    if (!prev || Date.parse(t.expires_at) > Date.parse(prev)) nextOf.set(t.vendor_profile_id, t.expires_at);
  }
  let sent = 0;
  for (const s of subs) {
    const to = s.vendor_profiles?.users?.email;
    if (!to) continue;
    const email = buildMakerPriceNoticeEmail({
      name: s.vendor_profiles?.users?.display_name ?? null,
      maker: makerTitle(tool),
      newPrice: perPeriodWords(Number(n.new_price_php), period, formatPhp),
      oldPrice: formatPhp(Math.min(Number(s.agreed_price_php), Number(n.old_price_php))),
      effectiveAt: n.effective_at,
      nextRenewalAt: nextOf.get(s.vendor_profile_id) ?? null,
      pageUrl: `${APP_URL}${routes.vendorDashboard.shop.store.item('tools', tool)}`,
    });
    const res = await sendEmail({ to, subject: email.subject, text: email.text, html: email.html, headers: renewalUnsubscribeHeaders() }).catch(() => ({ ok: false }));
    if ((res as { ok: boolean }).ok) sent += 1;
  }
  return sent;
}
