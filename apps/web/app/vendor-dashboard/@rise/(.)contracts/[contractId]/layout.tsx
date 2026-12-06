import type { ReactNode } from 'react';
import { SupplierPanel } from '@/app/vendor-dashboard/_components/supplier-panel';

/** ⤴ contracts/[contractId] — opened ON TOP of the tab it was tapped from (`lib/supplier-panels.ts`). A hard load of the address draws the whole page. */
export default function Panel({ children }: { children: ReactNode }) {
  return <SupplierPanel at="contracts/[contractId]">{children}</SupplierPanel>;
}
