/**
 * SIGN-UPS BY SOURCE — which ad brought each new account, last 30 days (owner 1 Dec 2026, drawing
 * `signups-by-source-drawing.html`). One card under the month's cap on the Ads view: a row per campaign, split
 * Suppliers · Couples, with an "All ads" total. Read by the ONE reader `readSignupSources` (lib/admin/signup-sources.ts);
 * a failed read prints ReadFailed, never a zero.
 */
import { formatCount } from '@/lib/format-number';
import { readSignupSources } from '@/lib/admin/signup-sources';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';

const LABEL = 'text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70';
const NUM = 'py-3 text-right tabular-nums';

export async function FacebookAdsSignups() {
  const res = await readSignupSources(30);
  const heading = <p className={LABEL}>Sign-ups by source · last 30 days</p>;
  if (!res.ok) {
    return (
      <section className={`${ADMIN_FRAME} mt-5 grid gap-3 p-4`}>
        {heading}
        <ReadFailed what="the sign-ups" />
      </section>
    );
  }
  if (res.rows.length === 0) {
    return (
      <section className={`${ADMIN_FRAME} mt-5 grid gap-2 p-4`}>
        {heading}
        <p className="text-sm text-ink/70">No sign-ups from an ad yet. They appear here once someone makes an account from an ad link.</p>
      </section>
    );
  }
  const byCampaign = new Map<string, { source: string | null; vendor: number; customer: number }>();
  for (const r of res.rows) {
    const key = r.utmCampaign ?? '(no campaign)';
    const row = byCampaign.get(key) ?? { source: r.utmSource, vendor: 0, customer: 0 };
    if (r.accountType === 'vendor') row.vendor += r.signups;
    else row.customer += r.signups;
    byCampaign.set(key, row);
  }
  const lines = [...byCampaign.entries()]
    .map(([campaign, v]) => ({ campaign, ...v, total: v.vendor + v.customer }))
    .sort((a, b) => b.total - a.total);
  const top = Math.max(1, ...lines.map((l) => l.total));
  const all = lines.reduce((n, l) => n + l.total, 0);
  const suppliers = lines.reduce((n, l) => n + l.vendor, 0);
  const couples = lines.reduce((n, l) => n + l.customer, 0);
  return (
    <section className={`${ADMIN_FRAME} mt-5 grid gap-3 p-4`}>
      <div className="flex items-baseline justify-between gap-3">
        {heading}
        <span className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums">
          {formatCount(all)} {all === 1 ? 'account' : 'accounts'}
        </span>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink/10 text-[12px] font-semibold text-ink/70">
            <th className="py-2 text-left">Ad campaign</th>
            <th className="py-2 text-right">Suppliers</th>
            <th className="py-2 text-right">Couples</th>
            <th className="py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.campaign} className="border-b border-ink/10">
              <td className="break-words py-3 pr-3 font-semibold">
                {l.campaign}
                {l.source ? <span className="block text-[12px] font-normal text-ink/70">{l.source}</span> : null}
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
                  <div className="h-full bg-ink" style={{ width: `${Math.round((l.total / top) * 100)}%` }} />
                </div>
              </td>
              <td className={NUM}>{formatCount(l.vendor)}</td>
              <td className={NUM}>{formatCount(l.customer)}</td>
              <td className={NUM}>{formatCount(l.total)}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="py-3">All ads</td>
            <td className={NUM}>{formatCount(suppliers)}</td>
            <td className={NUM}>{formatCount(couples)}</td>
            <td className={NUM}>{formatCount(all)}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
