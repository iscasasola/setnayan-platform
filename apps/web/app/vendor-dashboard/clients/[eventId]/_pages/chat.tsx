import { Suspense } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { SupplierThreadBody } from '@/app/vendor-dashboard/messages/[threadId]/_components/supplier-thread-body';
import { SUPPLIER_CHATS_HREF } from '@/app/vendor-dashboard/customers/anchors';
import { ChatHomeTop } from '@/app/_components/chat/chat-home';
import type { PickedPageProps } from './context';
import { TheirEventList } from '../_components/their-event-list';
import { CoordinatorPane, TheirEventColumn } from '../_components/their-event-pane';
import { TheirEventPartBody } from '../_components/their-event-part-body';
import { SupplierColumns } from '@/app/vendor-dashboard/_components/supplier-columns';
import { COLUMN_PARTS, theirEventColumnHref } from '@/lib/their-event';

/**
 * 📐 THE SPLIT FILLS THE SHELL (walk, 24 Dec 2026). The client shell hands the chat a box that does not scroll and the
 * chat takes what is left (`flex-1`). The two columns were plain blocks in between, so for every BOOKED supplier "what is
 * left" was nothing: a blank column on a computer, a cut-off chat under the list on a phone. Each layer passes the height
 * on: a column of its own below 701, one full-height row from 701.
 */
const SPLIT_FILLS =
  'flex min-h-0 flex-1 flex-col [&>.sn-cols]:flex [&>.sn-cols]:min-h-0 [&>.sn-cols]:flex-1 [&>.sn-cols]:flex-col ' +
  '[&_.sn-cols-list]:flex [&_.sn-cols-list]:min-h-0 [&_.sn-cols-list]:flex-1 [&_.sn-cols-list]:flex-col ' +
  'tab:[&>.sn-cols]:grid tab:[&>.sn-cols]:grid-rows-[minmax(0,1fr)] tab:[&>.sn-cols]:items-stretch ' +
  'tab:[&_.sn-cols-pane]:h-auto tab:[&_.sn-cols-pane]:min-h-0';

/**
 * CHAT — the picked client's page (THE ONE BUILD, v111 "Chat lives in the client"; spec plans/supplier_one_build_2026-11-08
 * B1 step 7 + §4). Mounted by the client shell (`PickedClientShell`, lane L2).
 *
 * ONE chat body, shared: this renders the shipped supplier thread itself (`SupplierThreadBody` view 'chat' → the thread
 * page, the one `<ChatMessageStream>` mount site) without its full-screen frame. The stream draws the hosts strip
 * ("Shared chat · N inside", a ring for whoever is in this chat now), each host's first name + initials on their run,
 * and tap-to-heart. The ＋ in the send row opens the shipped `ThreadToolsSheet`. No calls (the chat has none), no unsend,
 * no slash topics, no bubble → decision (all out by the owner's 8 Nov list).
 *
 * The full-screen route `/vendor-dashboard/messages/[threadId]` stays for the envelope doors (6 Nov ruling).
 * No thread with this client → the chats list (`SUPPLIER_CHATS_HREF`), never an empty box that cannot send.
 */
export function ChatPage({ ctx }: PickedPageProps) {
  const { threadId } = ctx;
  if (!threadId) {
    return (
      <div data-picked-client-page="chat" data-empty="no-thread">
        {/* 💬 The summary strip still stands with no conversation yet (the chat that would draw it is not here). */}
        <ChatHomeTop />
        <div className="px-4 py-6 text-sm text-ink/70">
        {ctx.notOpenYet ?? null}
        {/* A package can be asked for before anyone has written: the ask covers a chat, and there is none to cover. */}
        {ctx.stage === 'requested' && ctx.money ? (
          <p className="mb-4 text-ink" data-ask-without-chat="">
            They asked to book you.{' '}
            <Link href={`/vendor-dashboard/clients/${ctx.eventId}?tab=details`} className="inline-flex min-h-11 items-center font-semibold text-terracotta-700 underline">
              See it and answer ›
            </Link>
          </p>
        ) : null}
        <p>{ctx.threadMayBeHidden ? 'No conversation with this client is open to you. Ask a Shop Manager if you need to read it.' : 'No conversation with this client yet.'}</p>
        <Link href={SUPPLIER_CHATS_HREF} className="mt-2 inline-flex min-h-11 items-center text-terracotta-700 underline">
          Your chats ›
        </Link>
        </div>
      </div>
    );
  }
  const rows = ctx.theirEventRows && ctx.theirEventRows.length > 0 ? ctx.theirEventRows : null;
  // 📱 On a phone the list stays above the chat, every row to its own full-screen page (as approved), FOLDED to one row:
  // open, its five rows take 380 px of a 680 px screen and the chat under it is a sliver (walk at 360, 24 Dec 2026).
  // From 701 it moves into the right column (below), so it is not drawn twice.
  const theirEvent = rows ? (
    <details className="group shrink-0 border-b border-ink/10 px-4 tab:hidden" data-their-event-fold="">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
        Their event
        <span className="min-w-0 flex-1 truncate text-sn-sm font-normal text-ink/60">{rows.map((r) => r.name).join(' · ')}</span>
        <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-ink/60 transition-transform group-open:rotate-180" strokeWidth={1.9} />
      </summary>
      <div className="max-h-[45svh] overflow-y-auto overscroll-contain">
        <TheirEventList eventId={ctx.eventId} rows={rows} heading={false} />
      </div>
    </details>
  ) : ctx.notOpenYet ? (
    <div className="shrink-0 border-b border-ink/10 px-4 pt-2">{ctx.notOpenYet}</div>
  ) : null;
  const chat = (
    <>
    {theirEvent}
    <Suspense
      fallback={
        <div data-picked-client-page="chat">
          <ChatHomeTop />
          <p className="px-4 py-6 text-sm text-ink/70" role="status">
            Loading the chat…
          </p>
        </div>
      }
    >
      <SupplierThreadBody threadId={threadId} view="chat" search={ctx.threadSearch} />
    </Suspense>
    </>
  );

  // 🖥 DESKTOP SPLIT VIEW (owner 2026-11-21, DECISION_LOG "DESKTOP SPLIT VIEW + ONE EDITOR PER PART — APPROVED TO BUILD";
  // drawing `desktop_split_view_v2_fable.html` frames 1–2): the chat stays left; the right column is the hosts'
  // dashboard for the booked coordinator, the "Their event" list for every other booked supplier, and a part opens IN
  // that column with a back arrow. The system's two columns (`SupplierColumns`, from 701); a phone draws no pane.
  const pane = ctx.coordinatorPane ? (
    <CoordinatorPane eventName={ctx.eventName} dateLine={ctx.coordinatorPane.dateLine} placeLine={ctx.coordinatorPane.placeLine} rows={ctx.coordinatorPane.rows} />
  ) : rows && ctx.theirEventColumn ? (
    <TheirEventColumn
      eventId={ctx.eventId}
      rows={rows}
      listHref={theirEventColumnHref(ctx.eventId, null)}
      partHref={(part) => (COLUMN_PARTS.includes(part) ? theirEventColumnHref(ctx.eventId, part) : null)}
      open={
        ctx.theirEventColumn.open
          ? {
              part: ctx.theirEventColumn.open,
              body: (
                <TheirEventPartBody
                  eventId={ctx.eventId}
                  part={ctx.theirEventColumn.open}
                  open={rows.some((r) => r.part === ctx.theirEventColumn!.open)}
                  brief={ctx.theirEventColumn.brief}
                  group={ctx.theirEventColumn.group}
                  hubSlug={null}
                />
              ),
            }
          : null
      }
    />
  ) : null;
  if (!pane) return chat;
  return (
    <div className={SPLIT_FILLS} data-chat-split="">
      <SupplierColumns name="client-chat" list={chat} pane={pane} paneLabel={`Their event · ${ctx.eventName}`} />
    </div>
  );
}

export default ChatPage;
