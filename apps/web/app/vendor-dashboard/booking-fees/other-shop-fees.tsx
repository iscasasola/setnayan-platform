import { ArrowRight, Store } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PartNote } from '../_components/set-two/parts';

/** A fee to pay in another shop of the same person, with the way there: the account sheet's own shop switch. */
export function OtherShopFees({ shops }: { shops: ReadonlyArray<{ id: string; name: string }> }) {
  return shops.map((s) => (
    <form key={s.id} action="/vendor-dashboard/switch-shop" method="post" data-other-shop-fee={s.id}>
      <input type="hidden" name="shop" value={s.id} />
      <input type="hidden" name="to" value="booking-fees" />
      <PartNote tone="warn" icon={Store}>
        <p className="mb-2">Your other shop <strong>{s.name}</strong> has a fee to pay.</p>
        <ActionButton type="submit" main tone="neutral" icon={<ArrowRight aria-hidden />} label="Open that shop" />
      </PartNote>
    </form>
  ));
}
