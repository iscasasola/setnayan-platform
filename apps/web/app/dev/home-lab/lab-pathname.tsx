'use client';

import type { ReactNode } from 'react';
import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';

/**
 * Lab only: answers `usePathname()` with `path` for what it wraps (the lab's own address is not the page's). `child`
 * answers with a path one level under it, as a child route that inherits the event's loading file would.
 */
export function LabPathname({ path, child = false, children }: { path: string; child?: boolean; children: ReactNode }) {
  return <PathnameContext.Provider value={child ? [path, 'child'].join('/') : path}>{children}</PathnameContext.Provider>;
}
