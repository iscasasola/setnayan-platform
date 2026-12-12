'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Sheet } from '@/app/_components/sheet';

/**
 * 👤 A GUEST, INSIDE THE EVENT (ruling 20; drawing board 4, "A guest, inside the event"): a guest has no page of
 * their own, so tapping a Door row — or arriving with `?guest=<id>` — opens them as a sheet over the event record.
 * The page reads and draws everything inside it (and logs the opening); this only holds the sheet open and, on
 * close, takes the address back to the record without `?guest=`.
 */
export function GuestSheet({ name, closeHref, children }: { name: string; closeHref: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <Sheet open onClose={() => router.replace(closeHref, { scroll: false })} labelledById="admin-guest-sheet-title" title="Guest">
      <div className="flex flex-col gap-3 p-4">
        <h2 id="admin-guest-sheet-title" className="text-sn-xl font-semibold text-ink [overflow-wrap:anywhere]">
          {name}
        </h2>
        {children}
      </div>
    </Sheet>
  );
}
