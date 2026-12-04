/**
 * /dev/facebook-ad-group-lab — Admin › Facebook ads › New ad group on fixtures: no sign-in, no database, no Meta.
 * DEV-ONLY: production builds 404 it, the same kill-switch as every `/dev/*` lab.
 *
 * Draws the REAL form (`app/admin/studio/_surfaces/facebook-ads-group.tsx`, owner 2026-12-01: several ads in one
 * ad set). `?cap=over` puts the month ₱29,000 into a ₱30,000 cap so the refusal shows. Create posts to the real
 * server action, which refuses without an admin session — a lab press changes nothing, and nothing reaches Meta.
 */
import { notFound } from 'next/navigation';
import { PageMasthead } from '@/app/_components/page-masthead';
import { CreateAdGroupSheet } from '@/app/admin/studio/_surfaces/facebook-ads-group';

const SUPPLIERS = {
  locations: [{ key: 'PH-MM', name: 'Metro Manila', type: 'region' as const }],
  age_min: 24,
  age_max: 55,
  interests: [{ id: '0', name: 'Wedding planning' }],
};

export default async function FacebookAdGroupLab({ searchParams }: { searchParams: Promise<{ cap?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { cap } = await searchParams;
  return (
    <main className="mx-auto max-w-5xl p-4">
      <PageMasthead title="Facebook ads" />
      <CreateAdGroupSheet
        presets={{ supplier: SUPPLIERS, host: null }}
        money={{ cap: 30000, committed: cap === 'over' ? 29000 : 8400, vatRate: 0.12 }}
        onHold={false}
      />
    </main>
  );
}
