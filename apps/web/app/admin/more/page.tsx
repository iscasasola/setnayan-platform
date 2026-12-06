import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/require-admin';
import { adminViewHref } from '@/lib/admin/admin-pages';

/**
 * /admin/more — retired (consolidation audit 6 Dec 2026: "the dead /admin/more grid"). It drew the legacy shadow menu
 * (`admin-nav-groups.tsx`, retired the same day) as cards. The middleware already forwards this address to Work · All
 * (`olds` in lib/admin/admin-pages.ts); this file stays only so a request that reaches the app lands there too.
 */
export default async function AdminMoreLanding() {
  // 🔒 A8·L-2: every /admin page checks for an admin itself, not only through the layout.
  await requireAdmin();
  redirect(adminViewHref('queue:all'));
}
