import { LoadWhole } from '@/app/_components/load-whole';

/**
 * A new order is a page of its own, not a panel: `(.)orders/[orderId]` beside it would otherwise swallow the address.
 * It loads whole, exactly as a typed address does (the supplier console's `@rise/(.)services/[serviceId]` pattern).
 */
export default function NewOrderLoadsWhole() {
  return <LoadWhole />;
}
