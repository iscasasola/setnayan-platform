import { redirect } from 'next/navigation';
import { Plus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readInChunks } from '@/lib/read-all-pages';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { ReadFailedNote } from '../_components/set-two/read-failed';
import { readVendorContracts } from '@/lib/contracts';
import { ContractCard, ContractsEmptyState } from '@/app/_components/contracts/contract-card';

export const metadata = { title: 'Contracts · Supplier' };

export default async function VendorContractsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // null = refused: said below, never "No contracts yet".
  const read = await readVendorContracts(supabase, profile.vendor_profile_id);
  const contracts = read ?? [];

  // Pull joined event display names for the list.
  const eventIds = Array.from(new Set(contracts.map((c) => c.event_id)));
  const eventMap = new Map<string, { display_name: string }>();
  let namesFailed = false;
  if (eventIds.length > 0) {
    // 🔑 A supplier holds no `events` RLS: read with their own session this is always no rows, and every contract said
    // "For Unknown event". The ids come from this shop's own contracts (read above), so the names use the service role.
    const { rows: eventRows, error: eventRowsError } = await readInChunks<{ event_id: string; display_name: string }>(eventIds, (part) =>
      createAdminClient().from('events').select('event_id, display_name').in('event_id', part),
    );
    // ⚠ the CLIENT NAME on each contract. A refused read is said as that — never "Unknown event", which is what a
    // ⚠ genuinely missing event shows, on a page about signed agreements.
    if (eventRowsError) {
      namesFailed = true;
      logQueryError(
        'VendorContractsSurface.eventRows',
        eventRowsError,
        { vendorProfileId: profile.vendor_profile_id },
        'graceful_degrade',
      );
    }
    for (const e of eventRows ?? []) {
      eventMap.set(e.event_id, { display_name: e.display_name });
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Contracts</h1>
          <InfoTip
            label="Upload a contract PDF and make it visible to the hosts for reference."
            labelAs="p"
            className="mt-1"
            labelClassName="text-sm text-[color:var(--m-slate-2)]"
            align="start"
          >
            Signing happens between you and the hosts externally — Setnayan hosts the file but does not facilitate
            signatures.
          </InfoTip>
        </div>
        <ActionButton
          href="/vendor-dashboard/contracts/new"
          tone="brand"
          main
          icon={<Plus aria-hidden />}
          label="Upload new contract"
        />
      </header>

      {read === null ? (
        <ReadFailedNote mark="contracts">We couldn&rsquo;t load your contracts right now.</ReadFailedNote>
      ) : contracts.length === 0 ? (
        <ContractsEmptyState
          message="No contracts yet. Upload one when a client is ready to commit."
        />
      ) : (
        <ul className="space-y-3">
          {contracts.map((c) => {
            const event = eventMap.get(c.event_id);
            return (
              <ContractCard
                key={c.contract_id}
                title={c.title}
                status={c.status}
                createdAt={c.created_at}
                href={`/vendor-dashboard/contracts/${c.contract_id}`}
                subtitlePrefix="For"
                subtitleName={event?.display_name ?? (namesFailed ? 'an event we couldn’t load just now' : 'Unknown event')}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
