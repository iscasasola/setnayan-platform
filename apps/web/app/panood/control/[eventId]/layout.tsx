import type { ReactNode } from 'react';
import { gateControlRoom } from './gate';

/** Decides the flag / sign-in / "not your event" / host / app-ownership answers before `loading.tsx` streams — see `./gate.tsx`. */
export default async function ControlRoomLayout({ children, params }: { children: ReactNode; params: Promise<{ eventId: string }> }) {
  // "Not checked" is the page's to answer: here it would take a running show's room away (`KeepRoom`).
  await gateControlRoom((await params).eventId);
  return children;
}
