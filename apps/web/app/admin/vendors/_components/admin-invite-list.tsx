'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { QrCode, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Badge, type BadgeTone } from '@/app/_components/badge';
import { CopyButton } from '@/app/_components/copy-button';
import { ReadFailed } from '@/app/admin/_components/read-failed';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';
import { useSaveLoader } from '@/components/sd-loader';
import { routes } from '@/lib/routes';
import { formatCount } from '@/lib/format-number';
import { displayServiceLabel } from '@/lib/vendors';
import { canResend, type AdminInviteStatus } from '@/lib/admin-vendor-invites';
import type { AdminInviteList, AdminInviteRow } from '@/lib/admin-vendor-invites.server';
import { createAdminVendorInvite, type AdminInviteResult } from '../actions';
import { InviteResult } from './invite-vendor-form';

const TONE: Record<AdminInviteStatus['tone'], BadgeTone> = { ok: 'ok', warn: 'wait', danger: 'no', neutral: 'quiet' };

function day(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', day: 'numeric', month: 'short', year: 'numeric' }) : '—';
}

/**
 * 📋 YOUR INVITES — every invite Setnayan made by hand (owner GO 13 Dec 2026), newest first, under the invite form.
 * Each row says where it stands (sent · opened · joined · ran out · …) from the one status rule, who it is for and
 * the event it was made for. A link still waiting has Copy link and "Card & QR" (the same card the new invite shows);
 * a link waiting or run out can be resent (another 90 days, one audit line). A refused read says so, never "none".
 */
export function AdminInviteList({ list, limit }: { list: AdminInviteList; limit: number }) {
  return (
    <section className={`${ADMIN_FRAME} mb-6 p-4 sm:p-5`} data-admin-invites="">
      <h2 className="text-base font-semibold tracking-tight text-ink">Your invites</h2>
      {list === 'unread' ? (
        <div className="mt-3">
          <ReadFailed what="your invites" />
        </div>
      ) : list.rows.length === 0 ? (
        <p className="mt-1 text-sm text-ink/65">No invites yet. The ones you make above are listed here.</p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[color:var(--m-line)]">
            {list.rows.map((r) => (
              <InviteRow key={r.inviteId} row={r} />
            ))}
          </ul>
          {list.total > list.rows.length ? (
            <p className="mt-2 text-xs text-ink/60">
              Showing the newest {formatCount(limit)} of {formatCount(list.total)}.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function InviteRow({ row }: { row: AdminInviteRow }) {
  const [pending, startTransition] = useTransition();
  const save = useSaveLoader();
  const [shown, setShown] = useState<AdminInviteResult | null>(null);
  const live = row.status.key === 'sent' || row.status.key === 'opened';

  function run(kind: 'card' | 'resend') {
    startTransition(async () => {
      const fd = new FormData();
      fd.set('act', kind);
      fd.set('invite_id', row.inviteId);
      const result: AdminInviteResult =
        kind === 'resend'
          ? await save.run(() => createAdminVendorInvite(fd), { steps: ['Resending the invite'], hint: 'Saving' })
          : await createAdminVendorInvite(fd);
      setShown(result);
    });
  }

  const contact = [row.email, row.phone].filter(Boolean).join(' · ');
  return (
    <li className="py-3" data-admin-invite-row={row.status.key}>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-ink">
            {row.businessName}
            {row.serviceCategory ? <span className="text-ink/60"> · {displayServiceLabel(row.serviceCategory)}</span> : null}
          </p>
          <p className="text-xs text-ink/60 tabular-nums">
            {contact || 'No email or mobile'} · sent {day(row.sentAt)}
            {row.status.key === 'joined' ? ` · joined ${day(row.claimedAt)}` : live ? ` · open until ${day(row.expiresAt)}` : ''}
          </p>
          {row.event ? (
            <p className="text-xs text-ink/60">
              For{' '}
              <Link className="underline underline-offset-2" href={routes.admin.eventRecord(row.event.publicId ?? row.event.eventId)}>
                {row.eventUnread ? 'an event (couldn’t read its name)' : (row.event.name ?? row.event.publicId ?? 'an event')}
              </Link>
            </p>
          ) : null}
        </div>
        <Badge tone={TONE[row.status.tone]} data="admin-invite">
          {row.status.word}
        </Badge>
      </div>
      {live || canResend(row.status.key) ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {live ? <CopyButton value={row.claimUrl} label="Copy link" /> : null}
          {live ? (
            <ActionButton tone="neutral" icon={QrCode} label="Card & QR" disabled={pending} onClick={() => run('card')} />
          ) : null}
          {canResend(row.status.key) ? (
            <ActionButton tone="neutral" icon={RotateCw} label="Resend" disabled={pending} onClick={() => run('resend')} />
          ) : null}
        </div>
      ) : null}
      {shown?.status === 'ok' ? <InviteResult result={shown} /> : null}
      {shown && shown.status !== 'ok' ? (
        <p role="alert" className="mt-2 text-sm text-mulberry">
          {shown.status === 'error' ? shown.message : 'That didn’t go through. Nothing changed.'}
        </p>
      ) : null}
    </li>
  );
}
