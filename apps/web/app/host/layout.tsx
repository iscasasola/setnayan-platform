import '@/app/_base-styles/full';
import type { ReactNode } from 'react';

/** Loads this area's main stylesheet, before any sheet of its own (`app/_base-styles/full`). */
export default function AreaLayout({ children }: { children: ReactNode }) {
  return children;
}
