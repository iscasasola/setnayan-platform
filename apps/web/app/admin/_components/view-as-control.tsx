import { Eye } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { getMyAdminPowers } from '@/lib/admin/can.server';
import { canWith } from '@/lib/admin/can';
import { fetchAdminViewAsMinutes } from '@/lib/platform-settings';
import { createAdminClient } from '@/lib/supabase/admin';
import { readOpenViewAs, sessionTargetId } from '@/lib/admin-help/view-as.server';
import { VIEW_AS_OTHER_REASON, VIEW_AS_REASONS, viewAsLandingPath, viewAsSheetWords, type ViewAsKind } from '@/lib/admin-help/view-as';

import { ViewAsSheet } from './view-as-sheet';

export type { ViewAsKind } from '@/lib/admin-help/view-as';

/**
 * 👁 "View as" on a record (owner 11 Dec 2026, rulings 8 · 14 · 26; drawing PR #8983): read-only, timed (the
 * `platform_settings.admin_view_as_minutes` setting, 30 by the owner's word), logged, a reason required, and the
 * person (or both hosts) told by email. Mounted by the three record pages, in the head (drawing: "In the head, above
 * Suspend").
 *
 * A server component: it reads the time limit from settings (never typed), whether this admin may (Help & messages ·
 * basic — without it nothing is drawn, so there is no dead button), and whether this admin is already viewing THIS
 * record (then it offers to go back into the view instead). The button and its one sheet are `ViewAsSheet`.
 */
export async function ViewAsControl(props: {
  kind: ViewAsKind;
  /** person: user_id · supplier: vendor_profile_id · host: event_id */
  targetId: string;
  /** The name the sheet asks about: "View as Maria Santos?" */
  name: string;
}) {
  const { kind, targetId, name } = props;
  const powers = await getMyAdminPowers();
  if (!canWith(powers, 'help', 'basic')) return null;

  const [minutes, open] = await Promise.all([fetchAdminViewAsMinutes(createAdminClient()), readOpenViewAs(powers.userId)]);
  const viewingThis = open && open.session.kind === kind && sessionTargetId(open.session) === targetId;
  return (
    <div id="view-as" className="flex flex-wrap items-center gap-2" data-view-as-control={kind}>
      {viewingThis ? (
        <ActionButton tone="neutral" icon={<Eye aria-hidden="true" strokeWidth={1.9} />} label="Back to the view" href={viewAsLandingPath(kind, targetId)} />
      ) : (
        <ViewAsSheet
          kind={kind}
          targetId={targetId}
          name={name}
          words={viewAsSheetWords(kind, name, minutes.read ? minutes.minutes : null)}
          reasons={VIEW_AS_REASONS[kind]}
          other={VIEW_AS_OTHER_REASON}
          minutesRead={minutes.read}
        />
      )}
    </div>
  );
}
