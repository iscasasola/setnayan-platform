import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { ArrivalShell } from '../arrival-lab/shell';

/**
 * The account home's lab shell: the hub's one `<main class="sn-vt-page">` and the account bar, with NO template —
 * `app/(hub)` has none, as Home has none (see `HOME_BASE` in ../arrival-lab/shell.tsx).
 */
export default function HomeArrivalLabLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();
  return <ArrivalShell bar="home">{children}</ArrivalShell>;
}
