/**
 * 🗂 DETAILS — a picked-client page (THE ONE BUILD, 8 Nov 2026 · v113). OWNER: **L2** (B1 step 6).
 *
 * Hour-0 stub: draws the shipped Details node unchanged. Step 6 composes it in the ruled order — stage strip ·
 * 3 numbers · Hosts · Details · Access request · Suppliers · Decisions · Forms sent — with the date-change and
 * delete-request answers (C1's `DateChangeBody` / `DeleteRequestBody`) mounted here.
 *
 * 🧾 Build 3 · lane B adds ONE section on top — **Agreed now** (won / lost, the quote, the date, the guest count, the
 * meetings, each with "Changed N×") — and leaves the shipped node below it unchanged.
 *
 * 🔒 Round 2 adds **Your locks** under it — the quotation, payment-plan and form switches (`SupplierLocksSection`).
 */
import { ChevronDown } from 'lucide-react';
import { AgreedNow } from '@/app/_components/chat/agreed-now';
import { SupplierLocksSection } from '@/app/vendor-dashboard/clients/[eventId]/_components/supplier-locks-section';
import { CakeDesignOnOrder } from '@/app/vendor-dashboard/clients/[eventId]/_components/cake-design-on-order';
import { GownDesignOnOrder } from '@/app/vendor-dashboard/clients/[eventId]/_components/gown-design-on-order';
import type { PickedPageProps } from './context';

export function DetailsPage({ ctx, shipped }: PickedPageProps) {
  // A Fragment, not a wrapper: the shipped node stays a direct child of this page, so the one-draw guard
  // (`a-client-open-draws-the-thread-once.test.ts`) still walks into it and still counts its reads.
  return (
    <>
      {/* From lg up the chat stands beside this page and says it already. */}
      {ctx.notOpenYet ? <div className="lg:hidden">{ctx.notOpenYet}</div> : null}
      {ctx.answerSaid ?? null}
      {ctx.waitsOnYou ?? null}
      <div className="mb-5">
        <AgreedNow
          eventId={ctx.eventId}
          vendorProfileId={ctx.vendorProfileId}
          viewerUserId={ctx.viewerUserId}
          threadId={ctx.threadId}
          isBooked={ctx.isBooked}
          ended={ctx.bookingEnded}
          facts={ctx.agreedFacts}
          money={ctx.money}
        />
        {ctx.happened ? (
          <details className="group mt-3 border-t border-ink/10" data-client-happened="">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sn-md font-medium text-ink [&::-webkit-details-marker]:hidden">
              What happened so far
              <ChevronDown aria-hidden className="h-4 w-4 flex-none text-ink/40 transition-transform duration-sn-control ease-sn group-open:rotate-180" />
            </summary>
            <div className="pb-3 pt-1">{ctx.happened}</div>
          </details>
        ) : null}
      </div>
      {/* 🎂 The couple's cake design from the chat, and the order's making time (Cake Maker §03). Nothing when none. */}
      {ctx.money ? <CakeDesignOnOrder ctx={ctx} /> : null}
      {/* 👗 Her gown design from the chat: her numbers, your tape, the cutting blocks (gown maker B7). Nothing when none. */}
      {ctx.money ? <GownDesignOnOrder ctx={ctx} /> : null}
      {/* The locks are on the quote and the payment plan. */}
      {ctx.money ? <SupplierLocksSection eventId={ctx.eventId} vendorProfileId={ctx.vendorProfileId} /> : null}
      {shipped ?? null}
    </>
  );
}
