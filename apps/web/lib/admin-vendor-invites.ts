/**
 * admin-vendor-invites.ts — Setnayan's own supplier invite (source = 'admin'), the pure half.
 *
 * Admin › Suppliers › Invite a supplier (owner GO 13 Dec 2026, via the controller): the owner gathers suppliers by
 * hand. An invite needs a name; the email, the mobile and the event are each optional. A name alone still makes a link
 * and a QR — the admin copies or shows it, Setnayan sends nothing by itself (owner 2026-05-21; no SMS ever).
 *
 * The status is the ONE rule the couple's list uses (`supplierInviteStatus`, lib/supplier-invite-status.ts): sent ·
 * opened (`first_opened_at`) · joined · declined · expired (a pending link past its day). Only the words differ here,
 * because the admin's list names the state, not "your link". A revoked invite is the admin's own act and says so.
 *
 * PURE: no clock of its own, no server import. The server half is `admin-vendor-invites.server.ts`.
 * 🔒 lib/admin-vendor-invites.test.ts
 */
import { parsePhPhone } from '@/lib/ph-phone';
import { supplierInviteStatus, type StoredInviteStatus } from '@/lib/supplier-invite-status';

/** The email shape the invite has always used (`createAdminVendorInvite`). */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AdminInviteContact =
  | { ok: true; email: string | null; phone: string | null }
  | { ok: false; message: string };

/**
 * The optional contact on an admin invite. Blank is allowed for both; anything written must be a real email or a
 * Philippine number (the same rule as every other phone on Setnayan — the supplier inherits it on claim).
 */
export function parseAdminInviteContact(rawEmail: string, rawPhone: string): AdminInviteContact {
  const email = rawEmail.trim();
  const phone = rawPhone.trim();
  if (email && !EMAIL_SHAPE.test(email)) {
    return { ok: false, message: 'That email doesn’t look right. Leave it blank if you don’t have one.' };
  }
  let e164: string | null = null;
  if (phone) {
    const parsed = parsePhPhone(phone);
    if (!parsed.ok) {
      return {
        ok: false,
        message: 'That mobile isn’t a Philippine number. Use 09XX XXX XXXX, or leave it blank.',
      };
    }
    e164 = parsed.e164;
  }
  return { ok: true, email: email ? email.toLowerCase() : null, phone: e164 };
}

/** An event's Setnayan ID, `S89E-` and ten Crockford characters. */
const EVENT_PUBLIC_ID = /^S89E-[0-9A-HJKMNP-TV-Z]{10}$/;
const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type EventRef = { kind: 'none' } | { kind: 'public_id' | 'event_id'; value: string } | { kind: 'bad' };

/**
 * The optional event, as the admin typed it: the event's Setnayan ID (S89E-…), as shown on the event's admin record,
 * or its internal id. Blank is "no event". Anything else is refused with a reason, never guessed.
 */
export function parseEventRef(raw: string): EventRef {
  const v = raw.trim();
  if (!v) return { kind: 'none' };
  const upper = v.toUpperCase();
  if (EVENT_PUBLIC_ID.test(upper)) return { kind: 'public_id', value: upper };
  const lower = v.toLowerCase();
  if (UUID_SHAPE.test(lower)) return { kind: 'event_id', value: lower };
  return { kind: 'bad' };
}

export const EVENT_REF_BAD = 'Use the event’s Setnayan ID (S89E-…), from its admin record, or leave it blank.';
export const EVENT_REF_NOT_FOUND = 'No event has that ID. Check it on the event’s admin record, or leave it blank.';

export type AdminInviteStatusKey = 'sent' | 'opened' | 'joined' | 'declined' | 'expired' | 'revoked';

export type AdminInviteStatus = { key: AdminInviteStatusKey; word: string; tone: 'warn' | 'danger' | 'ok' | 'neutral' };

const WORD: Record<AdminInviteStatusKey, string> = {
  sent: 'Sent · not opened yet',
  opened: 'Opened · not joined yet',
  joined: 'Joined',
  declined: 'Said it isn’t them',
  expired: 'Ran out',
  revoked: 'Revoked',
};

/** Where one admin invite stands — the couple's rule, the admin's words. */
export function adminInviteStatus(
  row: { status: StoredInviteStatus; sentAt: string | null; expiresAt: string | null; openedAt: string | null },
  nowMs: number,
): AdminInviteStatus {
  const s = supplierInviteStatus(row, nowMs);
  if (!s) return { key: 'revoked', word: WORD.revoked, tone: 'neutral' };
  return { key: s.key, word: WORD[s.key], tone: s.tone };
}

/** Only a link still waiting can be resent: one that ran out comes back for another term; a joined one cannot. */
export function canResend(key: AdminInviteStatusKey): boolean {
  return key === 'sent' || key === 'opened' || key === 'expired';
}

/** How long an admin invite's link stays open, from its making or its last resend. */
export const ADMIN_INVITE_TTL_DAYS = 90;

/** The audit actions an admin invite writes (admin_audit_log.action). */
export const ADMIN_INVITE_AUDIT = { created: 'vendor_invite_created', resent: 'vendor_invite_resent' } as const;
