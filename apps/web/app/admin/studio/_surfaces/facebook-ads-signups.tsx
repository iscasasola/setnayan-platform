/**
 * SIGN-UPS BY SOURCE — which ad brought each new account, last 30 days (owner 1 Dec 2026, drawing
 * `signups-by-source-drawing.html`). One card under the month's cap on the Ads view: a row per campaign, split
 * Suppliers · Couples, with an "All ads" total. Read by the ONE reader `readSignupSources` (lib/admin/signup-sources.ts);
 * drawn by the admin console's ONE table (`ConsoleTable`), which prints the empty and the couldn't-read states itself —
 * a failed read is "not measured", never a zero.
 */
import { UserPlus } from 'lucide-react';
import { formatCount } from '@/lib/format-number';
import { readSignupSources } from '@/lib/admin/signup-sources';
import { ConsoleTable, type ConsoleColumn } from '@/app/admin/_components/console-table';

const LABEL = 'text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70';

type Line = { campaign: string; source: string | null; vendor: number; customer: number; total: number; isTotal?: true };

const COLUMNS: ConsoleColumn<Line>[] = [
  {
    header: 'Ad campaign',
    cell: (l) => (
      <span className={l.isTotal ? 'font-semibold' : 'break-words font-semibold'}>
        {l.campaign}
        {l.source ? <span className="block text-[12px] font-normal text-ink/70">{l.source}</span> : null}
      </span>
    ),
  },
  { header: 'Suppliers', align: 'right', cell: (l) => formatCount(l.vendor) },
  { header: 'Couples', align: 'right', cell: (l) => formatCount(l.customer) },
  { header: 'Total', align: 'right', cell: (l) => <span className="font-semibold">{formatCount(l.total)}</span> },
];

export async function FacebookAdsSignups() {
  const res = await readSignupSources(30);
  let rows: Line[] | null = null;
  if (res.ok) {
    const byCampaign = new Map<string, Line>();
    for (const r of res.rows) {
      const key = r.utmCampaign ?? '(no campaign)';
      const line = byCampaign.get(key) ?? { campaign: key, source: r.utmSource, vendor: 0, customer: 0, total: 0 };
      if (r.accountType === 'vendor') line.vendor += r.signups;
      else line.customer += r.signups;
      line.total += r.signups;
      byCampaign.set(key, line);
    }
    rows = [...byCampaign.values()].sort((a, b) => b.total - a.total);
    if (rows.length > 0) {
      const sum = (pick: (l: Line) => number) => rows!.reduce((n, l) => n + pick(l), 0);
      rows.push({
        campaign: 'All ads',
        source: null,
        vendor: sum((l) => l.vendor),
        customer: sum((l) => l.customer),
        total: sum((l) => l.total),
        isTotal: true,
      });
    }
  }
  return (
    <section className="mt-5 grid gap-3">
      <p className={LABEL}>Sign-ups by source · last 30 days</p>
      <ConsoleTable
        rows={rows}
        columns={COLUMNS}
        rowKey={(l) => l.campaign}
        label="Sign-ups by source"
        reads="the sign-ups"
        readPermitted
        readError={res.ok ? null : res.error}
        minWidth="20rem"
        empty={{
          Icon: UserPlus,
          title: 'No sign-ups from an ad yet',
          blurb: 'They appear here once someone makes an account from an ad link.',
        }}
      />
    </section>
  );
}
