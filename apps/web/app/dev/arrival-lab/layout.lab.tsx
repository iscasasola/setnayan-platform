import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { ArrivalShell } from './shell';

/** The arrival lab's shell: the event layout's one `<main class="sn-vt-page">` and its bottom bar (see shell.tsx). */
export default function ArrivalLabLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();
  return <ArrivalShell>{children}</ArrivalShell>;
}
