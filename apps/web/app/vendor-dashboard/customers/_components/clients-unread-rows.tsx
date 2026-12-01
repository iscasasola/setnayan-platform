import Link from 'next/link';
import type { ClientStatus } from '../clients-show-sort';
import { ClientDateLead, ClientStatusWord } from './customers-roster';

export type UnreadClientRow = {
  threadId: string;
  /** Where the row opens — the client's chat (the picked client), or the chat itself for a chat that is not on the list. */
  href: string;
  name: string;
  date: string | null;
  /** "Wedding · Bridal bouquet" — what is known, never a guess. */
  line: string;
  status: ClientStatus | null;
  preview: string | null;
};

/**
 * 💬 UNREAD FIRST (owner 1 Dec 2026, drawing clients · clients-read): every client with a message waiting sits in ONE
 * "Unread" group at the top of Clients, newest message first — the unread dot, the status word and a one-line preview of
 * that message. Opening the row opens the chat (which reads it), and on the next visit the client is back under its
 * date. No unread, no group. ONE row per unread chat (`readClientsUnread`), so the group's rows are the Clients tab's
 * number exactly.
 *
 * 🔒 customers/clients-opens-on-unread.test.ts
 */
export function ClientsUnreadRows({ rows }: { rows: readonly UnreadClientRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section data-customers-group="Unread" data-clients-unread={rows.length}>
      <p className="px-1 pb-2 pt-4 text-sn-13 font-semibold text-[color:var(--m-slate-2)]" data-customers-group-heading="Unread">
        Unread
      </p>
      <ul className="sn-frame px-4">
        {rows.map((r) => (
          <li key={r.threadId} className="border-t border-ink/10 first:border-t-0">
            <Link href={r.href} className="sn-press flex min-h-16 items-center gap-3 py-3" data-clients-unread-row={r.threadId}>
              <ClientDateLead date={r.date} />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sn-15 font-semibold text-ink">{r.name}</b>
                {r.line ? <span className="block truncate text-sn-13 text-[color:var(--m-slate-2)]">{r.line}</span> : null}
                {r.preview ? (
                  <span className="block truncate text-sn-13 text-ink" data-clients-unread-preview="">
                    {r.preview}
                  </span>
                ) : null}
              </span>
              {r.status ? (
                <ClientStatusWord status={r.status} unread />
              ) : (
                <i aria-hidden className="block h-2 w-2 flex-none rounded-full bg-sn-accent" data-client-unread-dot="" />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
