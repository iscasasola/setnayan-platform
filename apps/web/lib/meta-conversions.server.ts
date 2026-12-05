import 'server-only';
import { after } from 'next/server';
import { cookies, headers } from 'next/headers';
import { FIRST_TOUCH_COOKIE, decodeFirstTouch } from '@/lib/signup-source';
import { classifyShell } from '@/lib/oauth-shell-gate';
import { clientIp } from '@/lib/client-ip';
import { siteOrigin } from '@/lib/site-origin';
import { META_GRAPH_BASE, buildMetaEvent, shouldReportToMeta, type MetaMoment } from '@/lib/meta-conversions';

/**
 * THE ONE SENDER of Meta conversion notes (rules and promise: `lib/meta-conversions.ts`).
 *
 * Called once at each door that makes an account, starts an event or opens a shop. Best-effort by design:
 * it never throws, never blocks, and never changes what the person sees. The request data is read now, the
 * POST runs after the response (`after`). Off unless both `META_DATASET_ID` and `META_CONVERSIONS_TOKEN`
 * are set; `META_TEST_EVENT_CODE` (optional) routes the notes to Events Manager › Test events.
 */
export async function reportToMeta(
  moment: MetaMoment,
  who: { userId: string; email?: string | null; key?: string },
): Promise<void> {
  try {
    const datasetId = process.env.META_DATASET_ID?.trim() ?? '';
    const token = process.env.META_CONVERSIONS_TOKEN?.trim() ?? '';
    const configured = /^\d{6,20}$/.test(datasetId) && token !== '';
    if (!configured) return;

    const jar = await cookies();
    const h = await headers();
    const userAgent = h.get('user-agent') ?? '';
    const touch = decodeFirstTouch(jar.get(FIRST_TOUCH_COOKIE)?.value);
    const shell = classifyShell(userAgent, jar.get('setnayan-client-type')?.value);
    if (!shouldReportToMeta({ configured, shell, touch })) return;

    const event = buildMetaEvent({
      moment,
      key: who.key ?? who.userId,
      userId: who.userId,
      email: who.email,
      ip: clientIp(h),
      userAgent,
      sourceUrl: siteOrigin(),
      nowSeconds: Date.now() / 1000,
    });
    const testCode = process.env.META_TEST_EVENT_CODE?.trim();
    const body = JSON.stringify({
      data: [event],
      access_token: token,
      ...(testCode ? { test_event_code: testCode } : {}),
    });

    after(async () => {
      try {
        const res = await fetch(`${META_GRAPH_BASE}/${datasetId}/events`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body,
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) console.warn(`[meta-conversions] ${moment} refused: HTTP ${res.status}`);
      } catch (err) {
        console.warn(`[meta-conversions] ${moment} failed:`, err instanceof Error ? err.message : err);
      }
    });
  } catch (err) {
    console.warn('[meta-conversions] skipped:', err instanceof Error ? err.message : err);
  }
}
