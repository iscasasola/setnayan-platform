import { getCurrentUser } from '@/lib/auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Share } from 'lucide-react';
import { BackButton } from '@/app/_components/back-button';
import { createClient } from '@/lib/supabase/server';
import { OpenFileLink } from '@/app/_components/open-file-link';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ReadRefusedNotice } from '../../_components/read-refused-notice';
import {
  CONTRACT_FILE_UNOPENED,
  readContract,
  formatFileSize,
  statusLabel,
} from '@/lib/contracts';
import { contractFileHref } from '@/lib/contract-file';

export const metadata = { title: 'Contract · View' };

type Props = { params: Promise<{ eventId: string; contractId: string }> };

export default async function CustomerContractDetailPage({ params }: Props) {
  const { eventId, contractId } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // RLS gives this row to event members only when contract.status <> 'draft'.
  // A2-G14: a refused read says it could not load; only a read that answered with no row is "not found".
  const read = await readContract(supabase, contractId);
  if (read.failed) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <BackButton route="/dashboard/[eventId]/contracts/[contractId]" params={{ eventId, contractId }} />
        <ReadRefusedNotice what="this contract" />
      </div>
    );
  }
  const contract = read.contract;
  if (!contract || contract.event_id !== eventId) notFound();

  const vendorRes = await supabase
    .from('vendor_profiles')
    .select('business_name')
    .eq('vendor_profile_id', contract.vendor_profile_id)
    .maybeSingle();
  const vendorName = (vendorRes.data?.business_name as string | undefined) ?? 'Supplier';

  const fileHref = await contractFileHref(contract);
  const isCancelled = contract.status === 'cancelled';

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Link
        href={`/dashboard/${eventId}/contracts`}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink/65 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to contracts
      </Link>

      <PageMasthead
        titleNode={<>{contract.title}</>}
      />
      <div className="mt-3 space-y-3">
        {contract.description ? (
          <p className="sn-row p-3 text-sm text-ink/75">
            {contract.description}
          </p>
        ) : null}
      </div>

      {/* PDF download */}
      <section className="py-2">
        <p className="sn-eye">
          Contract file
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ink">{contract.file_name}</p>
            <p className="text-xs text-ink/70">{formatFileSize(contract.file_size_bytes)} · PDF</p>
          </div>
          {fileHref ? (
            <OpenFileLink
              href={fileHref}
              target="_blank"
              rel="noreferrer"
              className="button-secondary inline-flex items-center justify-center gap-2 text-sm"
            >
              <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              View / download
            </OpenFileLink>
          ) : (
            <p role="status" className="text-xs text-warn-800">{CONTRACT_FILE_UNOPENED}</p>
          )}
        </div>
      </section>

      {/* Hosting-only disclosure */}
      <p className="sn-row px-3 py-2 text-xs text-ink/65">
        This contract was uploaded by <strong>{vendorName}</strong> for your
        reference. Setnayan hosts the PDF so both sides have a copy on hand —
        signing happens between you and the supplier outside the app (email,
        in-person, or your own e-sig tool). Keep a signed copy with your
        records.
      </p>

      {isCancelled && contract.cancelled_at ? (
        <p className="rounded-md border border-danger-300/60 bg-danger-50 px-3 py-2 text-xs text-danger-900">
          This contract was cancelled by the supplier on{' '}
          {new Date(contract.cancelled_at).toLocaleString('en-PH', {
            timeZone: 'Asia/Manila',
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
          .
        </p>
      ) : null}
    </div>
  );
}
