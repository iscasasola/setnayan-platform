'use client';

/**
 * WHERE THE OPEN CARD IS DRAWN (drawing 8 Dec 2026): from 1024 beside the list, on a phone as a sheet over it. One card,
 * never two copies on screen: the server draws it in the right column, and a phone moves the same card into the shared
 * `Sheet` once it knows it is a phone. The open card is the address (`?item=`), so Back and ✕ close it onto the list.
 */
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Sheet } from '@/app/_components/sheet';
import { useIsMobile } from '@/lib/use-responsive';

export function DeskCardPlace({ chosen, closeHref, children }: { chosen: boolean; closeHref: string; children: ReactNode }) {
  const phone = useIsMobile();
  const router = useRouter();
  if (phone) {
    return (
      <Sheet open={chosen} onClose={() => router.replace(closeHref, { scroll: false })} labelledById="desk-card-title">
        <div className="px-4 pb-4 pt-2">{chosen ? children : null}</div>
      </Sheet>
    );
  }
  return (
    <section aria-labelledby="desk-card-title" className="sn-frame sticky top-20 hidden p-5 lg:block" data-desk-pane="">
      {children}
    </section>
  );
}
