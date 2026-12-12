import Link from 'next/link';
import { Eye, X } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { adminFindAndHelp } from '@/app/admin/find-and-help-actions';
import { readOpenViewAs, sessionTargetId } from '@/lib/admin-help/view-as.server';
import { VIEW_AS_OPS, endsAtWords, viewAsBarWho, viewAsLandingPath } from '@/lib/admin-help/view-as';

/**
 * 👁 THE RUNNING BAR (drawing PR #8983, "View as · running": *"The dark bar stays on top of every page until End or
 * the time runs out."*): "Viewing as <name> · read-only · ends <time>" and End. Mounted by the admin layout (every
 * admin page) and by the event layout when the viewer sits in a support seat.
 *
 * One read (this admin's open session, `readOpenViewAs`) and, only when one is open, one more for its name. Nothing
 * open → nothing drawn. A session whose time ran out is stamped 'timeout' by that reader and not drawn.
 *
 * It sits IN the flow at the very top of the page, so it pushes the page down and never covers its own masthead or the
 * shared top bar. Dark and monochrome in both themes: the house ink pill (`bg-ink text-cream`), which in dark mode is
 * kept dark on the raised surface. End posts `viewas.end` to the one action.
 */
export async function ViewAsBar({ adminUserId, onlyEventId }: { adminUserId: string; onlyEventId?: string }) {
  const open = await readOpenViewAs(adminUserId);
  if (!open) return null;
  const { session, name } = open;
  if (onlyEventId && !(session.kind === 'host' && session.target_event_id === onlyEventId)) return null;
  const targetId = sessionTargetId(session);
  return (
    <div
      role="status"
      data-view-as-bar={session.kind}
      className="relative flex min-h-12 w-full items-center gap-2 bg-ink py-1 pl-4 pr-2 text-sn-md text-cream dark:bg-raised dark:text-ink dark:ring-1 dark:ring-inset dark:ring-ink/15"
    >
      <Eye aria-hidden="true" size={18} className="flex-none" strokeWidth={1.9} />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {targetId ? (
          <Link href={viewAsLandingPath(session.kind, targetId)} className="font-bold underline-offset-2 hover:underline">
            {viewAsBarWho(session.kind, name)}
          </Link>
        ) : (
          <b>{viewAsBarWho(session.kind, name)}</b>
        )}
        {' · read-only · '}
        <span className="tabular-nums">{endsAtWords(session.ends_at)}</span>
      </span>
      <form action={adminFindAndHelp} className="flex-none">
        <input type="hidden" name="op" value={VIEW_AS_OPS.end} />
        <input type="hidden" name="session_id" value={session.session_id} />
        <ActionButton
          tone="neutral"
          icon={<X aria-hidden="true" strokeWidth={1.9} />}
          label="End"
          name="End viewing"
          type="submit"
          className="home-cover-ab"
          data-view-as-end=""
        />
      </form>
    </div>
  );
}
