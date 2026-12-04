/**
 * /dev/book-both-lab — S10 of the owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/` (3 Dec 2026):
 * the chat's Lock when the category already holds a booking. The REAL `ChatAmendmentCard` over a fixture; press
 * "Book this deal" to ask. `?booked=0` — nothing booked in the category: the press locks as it shipped (no question).
 * `?two=1` — two already booked. DEV-ONLY: production builds 404 this route first thing.
 */
import { notFound } from 'next/navigation';
import { ChatAmendmentCard } from '@/app/_components/chat-amendment-card';
import type { ThreadLockHandshake } from '@/lib/lock-freeze-copy';

export default async function BookBothLabPage({ searchParams }: { searchParams: Promise<{ booked?: string; two?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  const handshake: ThreadLockHandshake = {
    state: 'none',
    expiresAt: null,
    eventVendorId: 'lab-ev-habi',
    ...(sp.booked === '0'
      ? {}
      : {
          categoryBooked: {
            categoryLabel: 'Photo & Video',
            bookedNames: sp.two === '1' ? ['Alon Films', 'Liwanag Studio'] : ['Alon Films'],
            dateLabel: 'Jun 12',
          },
        }),
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-3 bg-page px-4 py-6" data-lab-book-both="">
      <p className="text-sn-sm text-ink/70">Habi Photo Co. · Photo &amp; Video · Jun 12</p>
      <p className="self-end rounded-[var(--m-r-14)] bg-mulberry px-3 py-2 text-sn-base text-cream">Hi! Are you free on Jun 12 in Tagaytay? We’d like a quote.</p>
      <p className="self-start rounded-[var(--m-r-14)] bg-frame px-3 py-2 text-sn-base text-ink">Yes, we’re free! Here’s our quote for your wedding.</p>
      <div className="flex justify-center">
        <ChatAmendmentCard
          data={{ amendment_id: 'lab-am-1', status: 'accepted', raised_by: 'vendor', note: null, baseTotalCentavos: 8_500_000, lockedAt: null }}
          items={[]}
          viewerRole="couple"
          threadId="lab-thread-habi"
          returnPath="/dev/book-both-lab"
          counterpartyLabel="Habi Photo Co."
          lockHandshake={handshake}
        />
      </div>
    </main>
  );
}
