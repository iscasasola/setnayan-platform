/**
 * 👗 THE GOWN SHARE ON A SCAN LANDING (drawing `prototypes/gown_maker_way_in_2026-12-03/`, frames C1–C2): the shop's
 * shared look, named above the shipped Shortlist landing (`/{shop}/invite`) and Booked landing (`/vendor/lock/<token>`).
 * The look is read on the server as THAT shop's own, still shown (`readShopGownLook`); a refused read says so, and a
 * look that is gone says so — neither stops the couple adding the shop. Never a price.
 */
import { Shirt } from 'lucide-react';
import type { Read, ShopGownLook } from '@/lib/gown-maker.server';

export type GownShareLandingRead = Read<ShopGownLook & { by: string | null }> | null;

export function GownShareLanding({ read, shopName, eventLabel }: { read: GownShareLandingRead; shopName: string; eventLabel: string | null }) {
  if (!read) return null;
  if (read.status === 'unread') {
    return (
      <p role="alert" className="mt-4 py-2 text-sn-base" data-gown-share-landing="unread">
        We couldn’t load the gown design just now. You can still add {shopName}; the design comes with a reload.
      </p>
    );
  }
  if (read.status === 'none') {
    return (
      <p role="status" className="mt-4 py-2 text-sn-base text-ink/70" data-gown-share-landing="gone">
        This gown design is no longer shared. You can still add {shopName} to your plan.
      </p>
    );
  }
  return (
    <div className="sn-frame mt-4 flex gap-3 p-4" data-gown-share-landing="ready">
      <Shirt aria-hidden className="mt-0.5 h-5 w-5 flex-none text-sn-accent" strokeWidth={1.75} />
      <div className="min-w-0">
        <h2 className="text-sn-xl font-semibold text-ink">{`A gown design for your ${eventLabel ? eventLabel.toLowerCase() : 'event'}`}</h2>
        <p className="mt-1 text-sn-base text-ink/75">{`${read.data.name}. Open it in a chat with the shop and make it yours.`}</p>
      </div>
    </div>
  );
}
