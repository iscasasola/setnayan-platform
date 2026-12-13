import type { ReactNode } from 'react';
import { PageEnter } from '@/components/page-enter';

/** The event shell template's own entrance — the one `PageEnter` (app/dashboard/[eventId]/template.tsx). */
export default function ArrivalLabTemplate({ children }: { children: ReactNode }) {
  return <PageEnter>{children}</PageEnter>;
}
