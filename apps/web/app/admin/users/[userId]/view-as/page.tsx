import { after } from 'next/server';
import { Eye } from 'lucide-react';

import { PageMasthead } from '@/app/_components/page-masthead';
import { ActionButton } from '@/components/action-button';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import { RecordBack, RecordEmpty, RecordFacts, RecordHead, RecordNote, RecordRow, RecordRows, RecordSection } from '@/app/admin/_components/record-kit';
import { requireAdmin } from '@/lib/admin/require-admin';
import { logAdminDataAccess } from '@/lib/admin-data-access';
import { readViewAsGate } from '@/lib/admin-help/view-as.server';
import { UUID_RE } from '@/lib/admin-help/ops';
import { VIEW_AS_ANCHOR, endsAtWords, viewAsRecordPath } from '@/lib/admin-help/view-as';
import { fetchUserEvents, formatEventDate, userEventsReadRefused, type EventWithRole } from '@/lib/events';
import { readOwnNotifications, readUnreadNotificationCount } from '@/lib/notifications';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { manilaDayLabel } from '@/lib/admin/manila-stamp';

export const metadata = { title: 'View as · Admin' };

/**
 * 👁 VIEW AS A PERSON (owner 11 Dec 2026, ruling 8; drawing PR #8983 board "person", "View as · running"). Never a
 * sign-in as them: this admin page shows what their home shows — their events (name, date, their role), their open
 * notices, their account basics — read through the service role and scoped to this one account.
 *
 * Gated on a LIVE `admin_view_as_sessions` row of THIS admin for THIS person (`readViewAsGate`); once the time ran out
 * (or End was pressed) it says so and offers to start again on the record. Read-only: no form, no server action, and
 * the only things to press are the way back and the bar's End (admin layout). Every opening is logged as who-viewed-whom.
 */
export default async function ViewAsPersonPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!UUID_RE.test(userId)) return <NoSuchRecord />;
  const { userId: adminUserId } = await requireAdmin();
  const record = viewAsRecordPath('person', userId);
  const gate = await readViewAsGate(adminUserId, 'person', userId);

  if (gate.state !== 'live') {
    return (
      <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="person" data-view-as-state={gate.state}>
        <PageMasthead title="View as" />
        <RecordBack href={record} label="Back to the account" />
        {gate.state === 'unread' ? (
          <ReadFailed what="the viewing session" />
        ) : (
          <>
            <RecordNote>
              {gate.session ? 'The viewing time ran out, or it was ended.' : 'There is no viewing open for this account.'} To look
              again, start a new one on the account.
            </RecordNote>
            <div className="mt-3">
              <ActionButton tone="neutral" icon={<Eye aria-hidden="true" strokeWidth={1.9} />} label="Start again" href={`${record}#${VIEW_AS_ANCHOR}`} />
            </div>
          </>
        )}
      </div>
    );
  }

  const admin = createAdminClient();
  const [userRes, events, eventsRefused, notices, unread] = await Promise.all([
    admin.from('users').select('user_id, display_name, slug, created_at').eq('user_id', userId).maybeSingle(),
    fetchUserEvents(admin, userId),
    userEventsReadRefused(admin, userId),
    readOwnNotifications(admin, userId, 8),
    readUnreadNotificationCount(admin, userId),
  ]);
  if (userRes.error) logQueryError('admin/view-as person: user', userRes.error);
  const u = (userRes.data ?? null) as { display_name: string | null; slug: string | null; created_at: string | null } | null;
  if (!userRes.error && !u) return <NoSuchRecord />;
  const name = u?.display_name?.trim() || 'This person';

  after(() =>
    logAdminDataAccess(admin, {
      adminUserId,
      accessedUserId: userId,
      surface: 'admin_view_as_person',
      context: { session_id: gate.session.session_id },
    }),
  );

  const mine = events.filter((e) => e.member_type !== 'vendor');
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="person" data-view-as-state="live">
      <PageMasthead title={`View as ${name}`} />
      <RecordBack href={record} label="Back to the account" />
      <RecordHead
        small={`What ${name} sees · read-only`}
        name={userRes.error ? 'Couldn’t read the name' : name}
        line={`Viewing ${endsAtWords(gate.session.ends_at)}`}
      />

      <RecordSection label="Their events">
        {eventsRefused ? (
          <ReadFailed what="their events" />
        ) : mine.length === 0 ? (
          <RecordEmpty>No events on their home.</RecordEmpty>
        ) : (
          <RecordRows label="Their events">
            {mine.map((e) => (
              <RecordRow key={`${e.event_id}:${e.member_type}`} title={e.display_name || 'An event without a name'} line={eventLine(e)} />
            ))}
          </RecordRows>
        )}
      </RecordSection>

      <RecordSection label="Their notices" right={unread === null ? 'Couldn’t read the count' : `${unread} unread`}>
        {notices.unread ? (
          <ReadFailed what="their notices" />
        ) : notices.items.length === 0 ? (
          <RecordEmpty>No notices.</RecordEmpty>
        ) : (
          <RecordRows label="Their notices">
            {notices.items.map((n) => (
              <RecordRow key={n.notification_id} title={n.title} line={n.read_at ? 'Read' : 'Not read yet'} muted={Boolean(n.read_at)} />
            ))}
          </RecordRows>
        )}
      </RecordSection>

      <RecordSection label="Their account">
        {userRes.error ? (
          <ReadFailed what="their account" />
        ) : (
          <RecordFacts
            label="Their account"
            items={[
              ['Name', name],
              ['Username', u?.slug ? `@${u.slug}` : 'None yet'],
              ['Joined', u?.created_at ? manilaDayLabel(u.created_at) : 'Not recorded'],
            ]}
          />
        )}
      </RecordSection>
      <RecordNote>You can only look. Nothing here changes, sends or pays anything.</RecordNote>
    </div>
  );
}

const ROLE_WORD: Readonly<Record<EventWithRole['member_type'], string>> = {
  couple: 'Host',
  coordinator: 'Helper',
  guest: 'Guest',
  vendor: 'Supplier',
};

function eventLine(e: EventWithRole): string {
  const when = e.event_date ? formatEventDate(e.event_date) : 'No date yet';
  return `${ROLE_WORD[e.member_type]} · ${when}${e.archived ? ' · Archived' : ''}`;
}

/**
 * A wrong or gone address says so in a sentence instead of `notFound()`: this page streams under its section's
 * loading boundary, so a 404 decided here would arrive after an HTTP 200 and a skeleton
 * (`a-route-decides-before-it-streams.test.ts`).
 */
function NoSuchRecord() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6" data-view-as-page="person" data-view-as-state="missing">
      <PageMasthead title="View as" />
      <RecordBack href={'/admin/accounts'} label="Back to People" />
      <RecordNote>There is no such account.</RecordNote>
    </div>
  );
}
