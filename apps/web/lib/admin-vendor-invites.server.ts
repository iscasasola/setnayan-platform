/**
 * admin-vendor-invites.server.ts — the admin's list of Setnayan's own supplier invites (source = 'admin').
 *
 * Read for Admin › Suppliers (owner GO 13 Dec 2026): every admin invite, newest first, with where it stands
 * (`adminInviteStatus`: sent · opened · joined · …), who it is for, and the event it was made for. A refused read
 * answers 'unread', so the list says "couldn't read" instead of "no invites". The page is admin-only; the read uses
 * the service-role client the rest of the surface uses.
 */
import 'server-only';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { createAdminClient } from '@/lib/supabase/admin';
import { adminInviteStatus, type AdminInviteStatus } from '@/lib/admin-vendor-invites';
import type { StoredInviteStatus } from '@/lib/supplier-invite-status';

/** The list's ceiling, said on the list when it is reached. */
export const ADMIN_INVITE_ROW_LIMIT = 100;

export type AdminInviteRow = {
  inviteId: string;
  businessName: string;
  serviceCategory: string | null;
  email: string | null;
  phone: string | null;
  sentAt: string | null;
  expiresAt: string | null;
  claimedAt: string | null;
  claimUrl: string;
  event: { eventId: string; publicId: string | null; name: string | null } | null;
  /** The event's name could not be read (the invite still names its id). */
  eventUnread: boolean;
  status: AdminInviteStatus;
};

export type AdminInviteList = { rows: AdminInviteRow[]; total: number } | 'unread';

type Raw = {
  invite_id: string;
  business_name: string;
  service_category: string | null;
  email: string | null;
  contact_phone: string | null;
  status: StoredInviteStatus;
  sent_at: string | null;
  expires_at: string | null;
  first_opened_at: string | null;
  claimed_at: string | null;
  claim_token: string;
  event_id: string | null;
};

export async function readAdminInvites(
  admin: ReturnType<typeof createAdminClient>,
  siteUrl: string,
  nowMs: number,
): Promise<AdminInviteList> {
  const { data, error, count } = await admin
    .from('vendor_invites')
    .select(
      'invite_id, business_name, service_category, email, contact_phone, status, sent_at, expires_at, first_opened_at, claimed_at, claim_token, event_id',
      { count: 'exact' },
    )
    .eq('source', 'admin')
    .order('sent_at', { ascending: false })
    .limit(ADMIN_INVITE_ROW_LIMIT);
  if (error || !Array.isArray(data)) {
    if (error) logQueryError('readAdminInvites (vendor_invites)', error);
    return 'unread';
  }
  const rows = data as unknown as Raw[];

  const eventIds = Array.from(new Set(rows.map((r) => r.event_id).filter((id): id is string => !!id)));
  let eventById: Map<string, { public_id: string | null; display_name: string | null }> | null = new Map();
  if (eventIds.length > 0) {
    const { data: evs, error: evErr } = await admin
      .from('events')
      .select('event_id, public_id, display_name')
      .in('event_id', eventIds);
    if (evErr) {
      logQueryError('readAdminInvites (events)', evErr);
      eventById = null;
    } else {
      for (const e of evs ?? []) {
        eventById.set(e.event_id as string, {
          public_id: (e.public_id as string | null) ?? null,
          display_name: (e.display_name as string | null) ?? null,
        });
      }
    }
  }

  return {
    total: count ?? rows.length,
    rows: rows.map((r) => {
      const ev = r.event_id ? eventById?.get(r.event_id) : undefined;
      return {
        inviteId: r.invite_id,
        businessName: r.business_name,
        serviceCategory: r.service_category,
        email: r.email,
        phone: r.contact_phone,
        sentAt: r.sent_at,
        expiresAt: r.expires_at,
        claimedAt: r.claimed_at,
        claimUrl: `${siteUrl}/vendor/claim/${r.claim_token}`,
        event: r.event_id
          ? { eventId: r.event_id, publicId: ev?.public_id ?? null, name: ev?.display_name ?? null }
          : null,
        eventUnread: !!r.event_id && eventById === null,
        status: adminInviteStatus(
          { status: r.status, sentAt: r.sent_at, expiresAt: r.expires_at, openedAt: r.first_opened_at },
          nowMs,
        ),
      };
    }),
  };
}
