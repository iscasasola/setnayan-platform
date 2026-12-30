import { Paperclip } from 'lucide-react';
import { fetchMessages, formatChatTimestamp } from '@/lib/chat';
import { chatAttachmentHref } from '@/lib/chat-shared-files';
import { readerLines } from '@/lib/chat-reader-lines';
import type { createClient } from '@/lib/supabase/server';
import { ChatHomeTop } from '@/app/_components/chat/chat-home';
import { MarkReadWhenShown } from './mark-read-when-shown';

/**
 * 👁 THE CHAT FOR A SHOP ROLE THAT READS (no `client_money`): what people typed, their files and the lines about a day.
 * Drawn on the server from `readerLines`, so no other line is sent to the browser. Nothing here answers, writes or pays.
 */
export async function ChatForAReader({
  supabase,
  threadId,
  viewerId,
  hosts,
  shop,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  threadId: string;
  viewerId: string;
  /** How the client is named here ("Maria & Juan"). */
  hosts: string;
  shop: string;
}) {
  const read = await fetchMessages(supabase, threadId).then(
    (rows) => rows,
    (e: unknown) => {
      console.error('[supplier thread] messages read failed', e);
      return null;
    },
  );
  const rows = read ? readerLines(read) : null;
  return (
    <div data-picked-client-page="chat" className="flex min-h-0 flex-1 flex-col" data-chat-for-a-reader="">
      <MarkReadWhenShown threadId={threadId} />
      <ChatHomeTop />
      <p className="shrink-0 border-b border-ink/10 px-4 py-2 text-sn-sm text-ink/70">You can read this chat. Your role doesn&rsquo;t write in it.</p>
      {/* Reversed, so it opens on the newest line. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 py-4">
        {rows === null ? (
          <p role="alert" className="text-sm text-ink/75">
            We couldn&rsquo;t load this chat just now. Reload in a moment. Nothing was lost.
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-ink/70">No messages to show yet.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {rows.map((m) => {
              const at = formatChatTimestamp(m.created_at);
              if (m.line === 'day') {
                return (
                  <li key={m.message_id} className="text-center text-sn-sm text-ink/70" data-reader-line="day">
                    {m.body} <span className="text-ink/55">· {at}</span>
                  </li>
                );
              }
              const ours = m.sender_role === 'vendor';
              const who = m.sender_user_id === viewerId ? 'You' : ours ? shop : m.sender_role === 'coordinator' ? 'Coordinator' : hosts;
              const href = m.file_removed_at ? null : chatAttachmentHref({ message_id: m.message_id, attachment_r2_key: m.attachment_r2_key, attachment_url: m.attachment_url });
              return (
                <li key={m.message_id} className={`max-w-[85%] ${ours ? 'self-end text-right' : 'self-start'}`} data-reader-line="talk">
                  <p className="text-sn-xs text-ink/60">
                    {who} · {at}
                  </p>
                  {m.body.trim() ? (
                    <p className="mt-0.5 inline-block whitespace-pre-wrap break-words rounded-2xl bg-ink/[0.05] px-3 py-2 text-left text-sn-base text-ink">{m.body}</p>
                  ) : null}
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer" className="mt-1 flex min-h-11 items-center gap-1.5 text-sm text-ink underline">
                      <Paperclip aria-hidden className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 truncate">{m.attachment_name ?? 'Open the file'}</span>
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
