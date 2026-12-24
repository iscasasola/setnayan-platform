/**
 * HelpMessenger — the Help inbox drawn as the same Messenger-style chat shops use ("Message Setnayan"): the people on
 * the left, the open conversation on the right, a reply box at the bottom (admin supplier slice, owner 2026-10-28;
 * prototype `prototypes/admin_supplier_slice_2026-10-28/` msgs.png).
 *
 * ⚠ ONE CHAT LOOK, NOT A SECOND CHAT. The conversation is drawn with C1's shared `ChatBox` + `ChatThreadHead`
 * (merged 2026-10-28, #7004) on the shipped Help inbox's data and its ONE action (`setHelpMessageStatus`): their message is their bubble, our reply
 * (`admin_notes`) is ours. A help ticket holds ONE reply — sending again replaces it (said under the box). When C1
 * lands, this list should open its thread instead.
 *
 * Server Component; the open conversation is `?m=` and the filter `?status=` — plain links.
 */
import Link from 'next/link';
import { Check, ChevronLeft, Mail, Send } from 'lucide-react';
import { ChatBox } from '@/app/_components/chat/chat-box';
import { ChatThreadHead } from '@/app/_components/chat/chat-thread-head';
import { ActionButton } from '@/components/action-button';
import { ageShort } from '@/lib/admin/queue-counts';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { LinkPickMenu } from '@/app/_components/link-pick-menu';
import { TemplateFail, TemplateSection } from '@/app/_components/template-rows';
import { KeptForm } from '@/app/admin/_components/kept-form';

export type HelpThread = {
  message_id: string;
  public_id: string;
  user_id: string | null;
  sender_name: string | null;
  sender_email: string;
  /** The shop's name when the sender owns one. */
  shop_name: string | null;
  topic: string | null;
  subject: string;
  body: string;
  status: 'new' | 'in_progress' | 'closed';
  admin_notes: string | null;
  created_at: string;
  updated_at: string | null;
  tier_label: string | null;
  /**
   * 🚩 A supplier Report's origin (B2, migration 20271325290605 — report = subject · note · origin): the shop, the
   * event and the page it was filed from. Null on every /help message.
   */
  origin: {
    vendor_profile_id: string;
    shop_name: string | null;
    event_id: string | null;
    event_name: string | null;
    event_date: string | null;
    page_words: string | null;
  } | null;
};

const FILTERS: Array<{ key: string; label: string }> = [
  { key: 'open', label: 'Open' },
  { key: 'new', label: 'New' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'closed', label: 'Closed' },
  { key: 'all', label: 'All' },
];

function who(t: HelpThread): string {
  return t.shop_name?.trim() || t.sender_name?.trim() || t.sender_email;
}

function initials(name: string): string {
  const parts = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function HelpMessenger({
  threads,
  filter,
  openId,
  failed,
  nowMs,
  action,
  basePath = '/admin/help',
}: {
  /** Where the list, filters and conversations link — the page itself (the lab passes its own address). */
  basePath?: string;
  threads: readonly HelpThread[];
  filter: string;
  openId: string | null;
  failed: boolean;
  nowMs: number;
  action: (formData: FormData) => Promise<void>;
}) {
  const open = threads.find((t) => t.message_id === openId) ?? null;
  const link = (params: { status?: string; m?: string }) => {
    const [path, base = ''] = basePath.split('?');
    const p = new URLSearchParams(base);
    p.delete('status');
    p.delete('m');
    const st = params.status ?? filter;
    if (st && st !== 'open') p.set('status', st);
    if (params.m) p.set('m', params.m);
    const q = p.toString();
    return q ? `${path}?${q}` : path!;
  };
  return (
    <div data-help-messenger="">
      {/* 📐 ADMIN CLEAN PORT (owner "ok", 19 Nov 2026 — reposition only): the line about which messages land here moved
          behind the ⓘ, and the five filter chips are ONE dropdown going to the same addresses. */}
      <TemplateSection
        label="Messages"
        first
        data="help-messages"
        tip="Shops’ “Message Setnayan” and the Help page — the same chat as the app."
        right={
          <LinkPickMenu
            label="Show"
            value={filter}
            dataAttr="data-help-filter"
            options={FILTERS.map((f) => ({ key: f.key, label: f.label, href: link({ status: f.key }) }))}
          />
        }
      >
      {failed ? (
        <TemplateFail data="help-messages">
          Couldn’t load the messages — refresh in a moment. This is not an empty inbox.
        </TemplateFail>
      ) : null}
      <div className={`${ADMIN_FRAME} grid overflow-hidden md:h-[560px] md:grid-cols-[300px_1fr]`}>
        <ul className={`${open ? 'hidden md:block' : ''} overflow-y-auto border-ink/10 md:border-r`} aria-label="Conversations" data-help-list="">
          {threads.length === 0 && !failed ? (
            <li className="p-8 text-center text-sm text-ink/70">
              <Mail aria-hidden className="mx-auto mb-2 h-6 w-6 text-ink/40" strokeWidth={1.5} />
              Nothing in this view.
            </li>
          ) : null}
          {threads.map((t) => {
            const name = who(t);
            const on = t.message_id === open?.message_id;
            return (
              <li key={t.message_id}>
                <Link
                  href={link({ m: t.message_id })}
                  aria-current={on ? 'true' : undefined}
                  className={`flex min-h-16 items-center gap-2.5 px-3 py-2.5 ${on ? 'bg-ink/[0.06]' : 'hover:bg-ink/[0.03]'}`}
                  data-help-row={t.message_id}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink/[0.1] text-xs font-semibold text-ink/75" aria-hidden>
                    {initials(name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[14px] text-ink ${t.status === 'new' ? 'font-bold' : 'font-medium'}`}>{name}</span>
                    <span className="block truncate text-xs text-ink/70">{t.admin_notes ? `You: ${t.admin_notes}` : t.body || t.subject}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink/70">{ageShort(t.updated_at ?? t.created_at, nowMs) ?? ''}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <section className={`${open ? 'flex' : 'hidden md:flex'} min-h-[420px] flex-col`} aria-label="Conversation" data-help-thread={open?.message_id ?? ''}>
          {open ? (
            <ChatBox
              header={
                <ChatThreadHead
                  back={
                    <Link
                      href={link({})}
                      aria-label="Back to the list"
                      className="sn-press grid h-11 w-11 shrink-0 place-items-center rounded-full text-sn-accent md:hidden"
                      data-help-back=""
                    >
                      <ChevronLeft aria-hidden className="h-6 w-6" />
                    </Link>
                  }
                  name={<span className="truncate">{who(open)}</span>}
                  initials={initials(who(open))}
                  line={[open.tier_label, open.topic, open.user_id ? 'signed in' : 'no account', open.status === 'closed' ? 'closed' : null]
                    .filter((x): x is string => Boolean(x))
                    .map((x) => (
                      <span key={x}>{x}</span>
                    ))}
                  actions={
                    open.status !== 'closed' ? (
                      <form action={action} data-help-close="">
                        <input type="hidden" name="message_id" value={open.message_id} />
                        <input type="hidden" name="status" value="closed" />
                        {/* The action writes `admin_notes` from the form — the reply already sent rides along so Close never erases it. */}
                        <input type="hidden" name="admin_notes" value={open.admin_notes ?? ''} />
                        <ActionButton type="submit" tone="neutral" quiet icon={<Check />} label="Close" />
                      </form>
                    ) : null
                  }
                />
              }
              composer={
                <KeptForm action={action} className="flex items-center gap-2" data-help-composer="">
                  <input type="hidden" name="message_id" value={open.message_id} />
                  <input type="hidden" name="status" value="in_progress" />
                  <label className="sr-only" htmlFor={`reply-${open.message_id}`}>
                    Reply to {who(open)}
                  </label>
                  <input
                    // field-ok: the Help messenger's chat reply composer (moved here from help/page.tsx), not a form field
                    id={`reply-${open.message_id}`}
                    name="admin_notes"
                    required
                    maxLength={2000}
                    placeholder={open.admin_notes ? 'Reply… (replaces your last reply)' : 'Reply…'}
                    className="h-11 min-w-0 flex-1 rounded-full bg-ink/[0.05] px-4 text-[14px] text-ink placeholder:text-ink/60"
                  />
                  <ActionButton type="submit" tone="info" main icon={<Send />} label="Send" />
                </KeptForm>
              }
            >
              <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto py-3" data-chat-flow="">
                {open.origin ? (
                  <div className="self-start text-xs text-ink/70" data-help-report-origin="">
                    Report from{' '}
                    <Link href={`/admin/vendors/${open.origin.vendor_profile_id}`} className="text-sn-accent hover:underline">
                      {open.origin.shop_name ?? 'a shop'}
                    </Link>
                    {open.origin.event_id ? (
                      <>
                        {' · '}
                        <Link href={`/admin/events/${open.origin.event_id}`} className="text-sn-accent hover:underline">
                          {open.origin.event_name ?? 'an event'}
                          {open.origin.event_date ? ` (${open.origin.event_date})` : ''}
                        </Link>
                      </>
                    ) : null}
                    {open.origin.page_words ? ` · ${open.origin.page_words}` : ''}
                  </div>
                ) : null}
                <p className="max-w-[78%] self-start whitespace-pre-wrap rounded-2xl bg-ink/[0.06] px-3 py-2 text-[14px] text-ink">
                  {open.subject && open.subject !== open.body ? <strong className="block">{open.subject}</strong> : null}
                  {open.body}
                </p>
                {open.admin_notes ? (
                  <>
                    <p className="max-w-[78%] self-end whitespace-pre-wrap rounded-2xl bg-sn-accent px-3 py-2 text-[14px] text-sn-on-accent">{open.admin_notes}</p>
                    <span className="self-end text-[11px] text-ink/70">{open.user_id ? 'Sent in the app' : 'Sent'}</span>
                  </>
                ) : null}
              </div>
            </ChatBox>
          ) : (
            <p className="m-auto p-8 text-center text-sm text-ink/70">Pick a conversation on the left.</p>
          )}
        </section>
      </div>
      </TemplateSection>
    </div>
  );
}
