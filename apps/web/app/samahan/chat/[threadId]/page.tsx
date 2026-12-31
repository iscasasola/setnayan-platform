/**
 * 💬 /samahan/chat/[threadId] — ONE EVENT GROUP CHAT, for everyone in it (specs DECISION_LOG 2026-11-12 "EVENT GROUP
 * CHATS APPROVED AS DRAWN"). A host, the coordinator, a guest and a supplier all open the same address (the group's
 * tray notices link here, migration 20271340374819), because a guest and a supplier cannot open a host's dashboard.
 *
 * WHO may read it is the database's answer only: `chat_group_head` returns nothing to a stranger (→ 404), and the
 * stream reads the messages through the reader's own session, so a private line between other people never arrives.
 * A host who LEFT sees "Join this chat again?" with their note — never the words written since.
 *
 * ‹ goes where this person came from: a host or the coordinator → the event's Chats; a supplier → their Chats; a guest
 * → their events (`groupChatBack`, lib/chat-groups.ts — computed per visit, lib/page-home.ts).
 */
import { manilaDayKey } from '@/lib/manila-clock';
import { formatCount } from '@/lib/format-number';
import { fetchMessages } from '@/lib/chat';
import { markThreadRead } from '@/lib/chat-actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { BackButton } from '@/app/_components/back-button';
import { formatLongDate } from '@/lib/format-date';
import {
  canAddToGroup,
  canLeaveGroup,
  groupChatBack,
  groupChatHref,
  groupListLine,
  mayJoinGroup,
  readEventGroups,
  readGroupFormerMembers,
  readGroupMembers,
  readGroupPeople,
} from '@/lib/chat-groups';
import { GroupChatView } from './_components/group-chat-view';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { groupChat } from '../actions';
import { gateGroupChat } from './gate';

export const metadata = { title: 'Group chat', robots: { index: false, follow: false } };

export default async function GroupChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ threadId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { threadId } = await params;
  const rejoinFailed = (await searchParams).error === 'rejoin';
  // Sign-in and "no such group" were decided by ./layout.tsx before streaming; same request, same answer.
  const { user, supabase, head } = await gateGroupChat(threadId);
  const back = groupChatBack(head.my_kind, head.event_id);

  // 🚪 You left: the row stays, greyed; a tap asks "Join this chat again?" with your own note (9 Nov 🚪).
  if (!head.is_member) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-6" data-group-left="">
        <BackButton href={back.href} label={back.label} />
        <h1 className="mt-4 text-[20px] font-semibold text-ink">{head.group_name}</h1>
        <p className="mt-2 text-[15px] text-ink/75">
          Join this chat again? You left{head.left_at ? ` on ${formatLongDate(manilaDayKey(head.left_at))}` : ''}
          {head.left_note ? ` — ${head.left_note}` : ''}.
        </p>
        {rejoinFailed ? (
          <p role="alert" className="mt-3 text-sm text-terracotta">
            You were not added back just now. Press Join chat to try again.
          </p>
        ) : null}
        {canLeaveGroup(head.my_kind) ? (
          <form action={groupChat.bind(null, 'rejoin')} className="mt-4">
            <input type="hidden" name="thread_id" value={threadId} />
            <SubmitButton className="button-primary" pendingLabel="Joining…">
              Join chat
            </SubmitButton>
          </form>
        ) : null}
      </main>
    );
  }

  // Hosts add, and the coordinator who works for them; a helper with a seat of their own reads and writes where they were put.
  const mayAdd =
    canAddToGroup(head.my_kind, head.is_member) &&
    (head.my_kind === 'host' || (await limitedHelperRefusal(head.event_id, null)) === null);
  const [members, former, messages, groups, people] = await Promise.all([
    readGroupMembers(supabase, threadId),
    readGroupFormerMembers(supabase, threadId),
    fetchMessages(supabase, threadId),
    readEventGroups(supabase, head.event_id),
    mayAdd ? readGroupPeople(supabase, head.event_id) : Promise.resolve(null),
  ]);
  await markThreadRead(threadId);

  const inGroup = new Set((members ?? []).map((m) => m.user_id));
  const candidates = (people ?? [])
    .filter((p) => !inGroup.has(p.user_id) && mayJoinGroup(head.group_kind, p.kind))
    .map((p) => ({ userId: p.user_id, firstName: p.first_name, name: p.name, role: p.kind, label: null, left: false }));

  return (
    <main className="flex min-h-[100dvh] flex-col" data-chat-takeover="" data-group-chat={head.group_kind}>
      <GroupChatView
        head={head}
        members={members}
        former={former}
        messages={messages}
        youId={user.id}
        backHref={back.href}
        backLabel={back.label}
        switcher={groups === null ? null : groups.map((g) => ({
          threadId: g.thread_id,
          name: g.group_name,
          line: `${formatCount(g.member_count)} inside · ${groupListLine(g)}`,
          href: groupChatHref(g.thread_id),
          left: g.left_at !== null,
        }))}
        sendAction={groupChat.bind(null, 'send')}
        add={
          mayAdd && people !== null
            ? { candidates, add: groupChat.bind(null, 'add', threadId) }
            : null
        }
        leave={canLeaveGroup(head.my_kind) ? groupChat.bind(null, 'leave', threadId) : null}
      />
    </main>
  );
}
