'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Plus, UserPlus, Users } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { ActionButton } from '@/components/action-button';
import { hostFirstName, hostInitials, type ChatHost } from '@/lib/chat-hosts';
import { isShopSelf, showsAddAll, stripOrder } from '@/lib/chat-members';
import { setChatPeople, setPrivateTo } from './private-to';
import { LeaveChatDialog } from './leave-chat-dialogs';

/**
 * WHO IS IN THIS CHAT — the avatar strip under the picked client's pinned row (THE ONE BUILD, v111/v113: "Shared chat ·
 * N inside", initials 8 px apart, a sideways snap carousel when they overflow).
 *
 * The hosts come from the thread page; "You" is the viewer. Initials only — a profile photo is consent-gated
 * (`users.share_profile_photo_with_hosts`, B1 drift #8). The ring = "in this chat now", read from the stream's EXISTING
 * presence channel (`chat-presence-${threadId}` → `presentIds`, passed in) — this file opens no channel. "Online
 * elsewhere" / "N min ago" have no source in the app and are not drawn (spec §4: presence = the ring only).
 *
 * TAPPING A FACE (Supplier Build 3 · Lane A, every face a 44 px target, every action an `ActionButton`):
 *   🔒 someone else's face → a PRIVATE MESSAGE TO THAT ONE PERSON — door 1 of two (owner, 12 Nov: "Both doors + pick
 *      several", DECISION_LOG "PRIVATE MESSAGES — TWO DOORS, SEVERAL PEOPLE" — it brings back the face tap the 11 Nov
 *      prototype had removed). Door 2 is the 🔒 beside the message box (ticks, several people). The strip publishes its
 *      faces (`setChatPeople`) — they are exactly the 🔒's list. A face is a door only where a composer listens
 *      (`threadId` given); the shop's face for your OWN login is not one.
 *   👥 YOUR OWN face, as a host → the house confirm box "Leave this chat?" with an optional note (owner, 9 Nov — it
 *      replaced the inline "Leave chat | Cancel" row; `leave-chat-dialogs.tsx`). The supplier and the coordinator have
 *      no Leave: the page passes no `leave`, and their own face is not a button.
 *   👥 the ＋ after the faces — hosts and the coordinator only, NEVER the supplier (the page passes no `addable`): every
 *      event host not in this chat now, those who left included (never a coordinator or planner — always in), each with a
 *      tick; pick one or several, then Add. "Add all" sits on top when more than one is missing — ONE system line,
 *      "Lea added everyone". The rules are `lib/chat-members.ts`.
 *
 * `AddHostsList` is exported only so a guard can draw each state without a click.
 */

export type AddableHost = ChatHost & {
  /** They were in this chat and left — adding them posts "… added Marco back". */
  left: boolean;
};

export type ChatHostAdd = {
  candidates: readonly AddableHost[];
  /** `how: 'all'` → the writer posts ONE line ("Lea added everyone"); `'picked'` → a line per person ("… back" if left). */
  add: (userIds: string[], how: 'all' | 'picked') => void | Promise<void>;
};

export function ChatHostStrip({
  hosts,
  presentIds,
  youId,
  threadId,
  addable = null,
  leave = null,
  viewerSide = 'vendor',
  calls = null,
  tail = null,
  away = false,
  note = null,
  shopLabel = null,
  word = 'Shared chat',
}: {
  /** NULL = the hosts read was refused: said as such, never as an empty chat. */
  hosts: readonly ChatHost[] | null;
  presentIds: ReadonlySet<string>;
  youId: string;
  /** Given → tapping another face puts this thread's message box in private mode for them. */
  threadId?: string;
  /** 👥 Hosts and the coordinator only — the supplier's page never passes it, so the ＋ is never drawn for them. */
  addable?: ChatHostAdd | null;
  /** 👥 A host only — your own face asks "Leave this chat?" (with the optional note, shown to nobody else). */
  leave?: ((note: string | null) => void | Promise<void>) | null;
  /** Whose strip this is — the supplier's "You" stands first; a host's after the coordinator(s). */
  viewerSide?: 'vendor' | 'couple';
  /**
   * 📞 THE CHAT HEAD'S CALL · VIDEO CALL (`BookedCallButtons`) — inside a picked page the pinned row + this strip ARE the
   * head (the routed head is not drawn), so the page hands its booked call buttons here and they stand at the strip's
   * end, the same component and props as the routed head. Renders nothing for an unbooked shop (its own gate).
   * 🔒 lib/every-chat-head-has-its-calls.test.ts
   */
  calls?: ReactNode;
  /** 🔎 One control at the row's end — the chat's search magnifier (Unichat part D, 20 Nov 2026). An icon until tapped. */
  tail?: ReactNode;
  /** 🔎 The search box has this row's place for now: the strip stays mounted (its faces, its dialogs), out of sight. */
  away?: boolean;
  /**
   * ⓘ The chat's privacy words, one tap away on the "Shared chat" line (a picked chat draws no notice row — v8.3).
   */
  note?: ReactNode;
  /**
   * 🏪 The supplier's side only: the shop's name, so a viewer who is ALSO a host of this event sees the shop's face
   * first and "You" as the host (owner, 11 Nov — `stripOrder`). Ignored when the viewer is not a host here.
   */
  shopLabel?: string | null;
  /** 💬 "Shared chat" (a supplier chat) · "Group chat" (an event group, 12 Nov drawing). */
  word?: string;
}) {
  const [leaving, setLeaving] = useState(false);
  const [leaveRefused, setLeaveRefused] = useState(false);
  const [adding, setAdding] = useState(false);
  // 🔒 The composer's 🔒 lists exactly these faces (you excluded) — published, never read twice. `setChatPeople`
  // emits only when the list changed, so running after every render is cheap.
  const others =
    hosts === null
      ? []
      : stripOrder(hosts, youId, viewerSide, shopLabel).flatMap((p) =>
          !p.isYou && p.host && !isShopSelf(p, youId) ? [{ userId: p.userId, name: hostFirstName(p.host) }] : [],
        );
  useEffect(() => {
    if (threadId) setChatPeople(threadId, others);
  });
  if (hosts === null) {
    return (
      <div className="flex items-center gap-2 border-b border-ink/10 px-4 py-2" data-chat-host-strip="unread">
        <p className="min-w-0 flex-1 text-xs text-ink/55" role="status">
          Couldn&rsquo;t load who is in this chat just now.
        </p>
        {calls ? <div className="shrink-0" data-chat-head-calls="">{calls}</div> : null}
      </div>
    );
  }
  // 👥 Supplier · coordinator/planner(s) · You · the other hosts — "You" in your own slot, never twice (`stripOrder`).
  // 🏪 The shop's face for your OWN uid (you are host and shop at once) keeps the shop's name and is not a button.
  const people = stripOrder(hosts, youId, viewerSide, shopLabel).map((p) =>
    p.isYou || !p.host
      ? { id: p.userId, key: p.key, initials: 'You', name: 'You', self: true, shop: false }
      : {
          id: p.userId,
          key: p.key,
          initials: hostInitials(p.host),
          name: hostFirstName(p.host),
          self: isShopSelf(p, youId),
          shop: p.key.startsWith('shop:'),
        },
  );
  // The ＋ comes last, and only while at least one event host is not in this chat.
  const canAdd = Boolean(addable && addable.candidates.length > 0);
  // 🟢 Who is in the chat now is the RING on a face (and each face's own words for a screen reader) — the line no longer
  // counts it (CHAT-09).
  const names = people.map((p) => p.name).join(' · ');
  /*
    ONE 48 px ROW (DECISION_LOG 2026-11-16 CHAT-09, amending the 9 Nov v8.3 strip): the faces · "Shared chat · N inside"
    · ONE ⓘ (a 46 px press) holding the names that used to sit under the faces and the chat's privacy words. The names
    and "· 1 in the chat now" leave the row; the green ring still shows who is here now.
  */
  return (
    <div className={`border-b border-ink/10 pl-2.5 pr-1 ${away ? 'hidden' : ''}`} data-chat-host-strip="">
      <div className="flex h-12 items-center gap-1">
      {/* 🟢 THE RING IS NEVER CLIPPED (Build 2 #26b). `overflow-x-auto` clips on every side, and the ring draws OUTSIDE
          the avatar: ring-2 + ring-offset-2 = 4 px. So the list pads 4 px all round (`p-1`; `-my-1` gives the vertical
          padding back to the 48 px row) and snaps inside that padding (`scroll-px-1`). */}
      <ul
        className="-my-1 flex min-w-0 max-w-[60%] shrink snap-x snap-mandatory scroll-px-1 overflow-x-auto p-1 [scrollbar-width:none]"
        aria-label={`${word} · ${people.length} inside`}
      >
        {people.map((p) => {
          const here = presentIds.has(p.id);
          const face = (
            <span
              className={`grid h-[30px] w-[30px] place-items-center rounded-full bg-ink/[0.08] text-[10px] font-semibold text-ink/75 ${
                here ? 'ring-2 ring-success-600 ring-offset-2 ring-offset-cream' : ''
              }`}
              aria-hidden
            >
              {p.initials}
            </span>
          );
          // 🏪 Your own shop's face is not "You" — the host is (owner, 11 Nov).
          const isYou = p.id === youId && !p.shop;
          const tappable = isYou && Boolean(leave);
          // 🔒 Door 1 — someone else's face, where a composer listens (never your own login behind the shop's face).
          const privateDoor = !isYou && !p.self && Boolean(threadId);
          return (
            <li key={p.key} className="flex shrink-0 snap-start" {...(p.shop ? { 'data-chat-host-shop': '' } : {})}>
              {tappable ? (
                <button
                  type="button"
                  className="sn-press grid h-11 w-[38px] place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-mulberry"
                  aria-label="Leave this chat"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setAdding(false);
                    setLeaving(true);
                  }}
                  data-chat-host-face="you"
                >
                  {face}
                </button>
              ) : privateDoor ? (
                <button
                  type="button"
                  className="sn-press grid h-11 w-[38px] place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--color-private))]"
                  aria-label={`Message ${p.name} privately`}
                  onClick={() => {
                    setAdding(false);
                    if (threadId) setPrivateTo(threadId, { userId: p.id, name: p.name });
                  }}
                  data-chat-host-face="private"
                >
                  {face}
                </button>
              ) : (
                <span className="grid h-11 w-[38px] place-items-center">{face}</span>
              )}
              <span className="sr-only">
                {p.name}
                {here ? ' · in this chat now' : ''}
              </span>
            </li>
          );
        })}
        {addable && canAdd ? (
          <li className="flex shrink-0 snap-start">
            <button
              type="button"
              className="sn-press grid h-11 w-[38px] place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-mulberry"
              aria-label={word === 'Group chat' ? 'Add people to this chat' : 'Add a host to this chat'}
              aria-controls="chat-host-add"
              aria-expanded={adding}
              onClick={() => {
                setAdding((was) => !was);
              }}
              data-chat-host-add-open=""
            >
              <span aria-hidden className="grid h-[30px] w-[30px] place-items-center rounded-full border border-dashed border-ink/30 text-ink/60">
                <Plus className="h-4 w-4" strokeWidth={2} />
              </span>
            </button>
          </li>
        ) : null}
      </ul>
      {/* The line and its ⓘ fill the rest of the row; the ⓘ stands at the row's end (`justify-between`). */}
      <InfoTip
        label={`${word} · ${people.length} inside`}
        labelNode={
          <>
            <b className="font-semibold text-ink">{word}</b> · {people.length} inside
          </>
        }
        className="min-w-0 flex-1 justify-between pl-1.5 pr-3.5 text-[13.5px] text-ink/70"
        labelClassName="min-w-0 truncate"
        align="end"
      >
        <span className="block" data-chat-host-names="">
          {names}
        </span>
        {note ? <span className="mt-1.5 block">{note}</span> : null}
      </InfoTip>
      {calls ? (
        <div className="flex shrink-0 items-center" data-chat-head-calls="">
          {calls}
        </div>
      ) : null}
      {tail}
      </div>
      {leave ? (
        <LeaveChatDialog
          open={leaving}
          onCancel={() => setLeaving(false)}
          onLeave={async (note) => {
            setLeaving(false);
            setLeaveRefused(false);
            try {
              await leave(note);
            } catch {
              // A refused leave is said (final check A1-005); you are still in the chat.
              setLeaveRefused(true);
            }
          }}
        />
      ) : null}
      {leaveRefused ? (
        <p role="alert" className="mt-1.5 text-sn-md text-terracotta" data-chat-leave-refused="">
          You did not leave the chat just now. Try again.
        </p>
      ) : null}
      {addable && canAdd && adding ? <AddHostsList addable={addable} onDone={() => setAdding(false)} /> : null}
    </div>
  );
}

/** The ＋'s list: every event host not in this chat now (those who left too), a tick each, then one Add. */
export function AddHostsList({ addable, onDone, initiallyPicked = [] }: { addable: ChatHostAdd; onDone: () => void; initiallyPicked?: string[] }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(initiallyPicked));
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  if (addable.candidates.length === 0) {
    return (
      <p id="chat-host-add" className="mt-1.5 text-[13px] text-ink/60" data-chat-host-add="empty">
        Everyone who can join is already in this chat.
      </p>
    );
  }
  const run = async (ids: string[], how: 'all' | 'picked') => {
    setBusy(true);
    setRefused(false);
    try {
      await addable.add(ids, how);
      onDone();
    } catch {
      // A refused add is said, with the list left open to try again (final check A1-005).
      setRefused(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div id="chat-host-add" className="mt-1.5 space-y-1" data-chat-host-add="">
      {refused ? (
        <p role="alert" className="text-sn-md text-terracotta" data-chat-host-add-refused="">
          They were not added just now. Press Add to try again.
        </p>
      ) : null}
      <ul className="divide-y divide-ink/10">
        {showsAddAll(addable.candidates) ? (
          <li>
            <button
              type="button"
              disabled={busy}
              className="sn-press flex min-h-[44px] w-full items-center gap-3 py-1 text-left"
              onClick={() => void run(addable.candidates.map((h) => h.userId), 'all')}
              data-chat-host-add-all=""
            >
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sn-accent/10 text-sn-accent">
                <Users className="h-4 w-4" strokeWidth={2} />
              </span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">Add all · {addable.candidates.length}</span>
            </button>
          </li>
        ) : null}
        {addable.candidates.map((h) => {
          const on = picked.has(h.userId);
          return (
            <li key={h.userId}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                className="sn-press flex min-h-[44px] w-full items-center gap-3 py-1 text-left"
                onClick={() =>
                  setPicked((was) => {
                    const next = new Set(was);
                    if (next.has(h.userId)) next.delete(h.userId);
                    else next.add(h.userId);
                    return next;
                  })
                }
                data-chat-host-candidate={h.userId}
              >
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink/[0.08] text-[11px] font-semibold text-ink/75">
                  {hostInitials(h)}
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] text-ink">
                  {hostFirstName(h)}
                  {h.left ? <span className="text-[12px] text-ink/55"> · left this chat</span> : null}
                </span>
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border ${on ? 'border-sn-accent bg-sn-accent text-white' : 'border-ink/25'}`}
                >
                  {on ? <Check className="h-4 w-4" strokeWidth={2.4} /> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <ActionButton
        tone="brand"
        main
        icon={UserPlus}
        label={picked.size > 1 ? `Add ${picked.size}` : 'Add'}
        disabled={picked.size === 0 || busy}
        className="w-full"
        onClick={() => void run([...picked], 'picked')}
        data-testid="chat-host-add-submit"
      />
    </div>
  );
}
