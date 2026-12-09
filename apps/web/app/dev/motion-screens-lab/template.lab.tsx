import type { ReactNode } from 'react';
import { PageEnter } from '@/app/_components/nav/page-enter';

/** The lab's shell template — the same `.sn-page-enter` wrapper the four real shells use, so Enter and Push play here. */
export default function MotionScreensLabTemplate({ children }: { children: ReactNode }) {
  return <PageEnter>{children}</PageEnter>;
}
