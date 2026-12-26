import { BookmarkCheck } from 'lucide-react';
import type { EventVendorPackageRow } from '@/lib/vendor-packages';

/** Where a package booking stands: booked, let go, or still being asked for. */
export function PackageBookingPill({ status }: { status: EventVendorPackageRow['status'] }) {
  return status === 'locked' ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-success-100 px-3 py-1 font-mono text-sn-2xs uppercase tracking-[0.1em] text-success-800">
        <BookmarkCheck aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Booked
      </span>
    ) : status === 'released' ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/10 px-3 py-1 font-mono text-sn-2xs uppercase tracking-[0.1em] text-ink/60">
        Released
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-100 px-3 py-1 font-mono text-sn-2xs uppercase tracking-[0.1em] text-warn-900">
        Considering
      </span>
  );
}
