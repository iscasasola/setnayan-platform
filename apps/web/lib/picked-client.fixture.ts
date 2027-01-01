/**
 * The picked client a test or a lab page hands to a page body: one sample, typed as the page's own context. A new field
 * of `PickedPageContext` is added here once, and every sample has it.
 */
import type { PickedPageContext } from '@/app/vendor-dashboard/clients/[eventId]/_pages/context';

export function pickedClient(over: Partial<PickedPageContext> = {}): PickedPageContext {
  return {
    eventId: 'e1',
    vendorProfileId: 'v1',
    viewerUserId: 'u1',
    threadId: 't1',
    eventName: 'Reyes & Santos wedding',
    stage: 'booked',
    isBooked: true,
    money: true,
    mayChange: true,
    feeUnlocked: true,
    eventVendorId: 'ev1',
    eventDate: '2026-11-08',
    ...over,
  };
}
