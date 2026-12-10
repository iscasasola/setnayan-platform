import type { ReactNode } from 'react';
import { gateCountdownVideo } from './gate';

/** Decides sign-in and "not a host" before `loading.tsx` streams — see `./gate.ts`. */
export default async function CountdownVideoLayout({ children, params }: { children: ReactNode; params: Promise<{ eventId: string }> }) {
  await gateCountdownVideo((await params).eventId);
  return children;
}
