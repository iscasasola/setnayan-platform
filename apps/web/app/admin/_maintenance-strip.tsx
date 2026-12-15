import Link from 'next/link';
import { Notice } from '@/app/_components/notices/notices';
import { NOTICE_ACTION } from '@/app/_components/notices/notice-styles';
import { readMaintenanceAlert } from '@/lib/secrets/maintenance.server';
import { routes } from '@/lib/routes';

/**
 * 🔧 ONE LINE ON THE ADMIN HOME WHEN MAINTENANCE NEEDS YOU (owner 13 Dec 2026; replaces the one-off, hard-dated
 * Apple-secret reminder). Driven by the Maintenance registry and the page's own status computation
 * (lib/secrets/maintenance.server.ts › readMaintenanceAlert): red when anything is overdue, never recorded or its last
 * run failed; amber when something is due within 14 days; a warning when the list can't be read. A calm day draws
 * nothing. No date is written here — every date comes from the registry and the rotation log.
 */
export async function MaintenanceStrip() {
  const alert = await readMaintenanceAlert();
  if (!alert) return null;
  const red = alert.tone === 'problem';
  return (
    <Notice
      kind={red ? 'live' : 'todo'}
      tone={alert.tone}
      closable={red ? false : undefined}
      noticeKey={`maintenance:${alert.tone}:${alert.title}`}
      title={alert.title}
      detail="Secrets and renewals, each with its due date and how to do it."
      actions={
        <Link href={routes.admin.maintenance()} data-maintenance-strip={alert.tone} className={NOTICE_ACTION}>
          Open Maintenance
        </Link>
      }
    />
  );
}
