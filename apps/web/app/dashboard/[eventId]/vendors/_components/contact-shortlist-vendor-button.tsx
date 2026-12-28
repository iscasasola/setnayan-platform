'use client';

/**
 * ContactShortlistVendorButton — "Contact vendor" on a shortlisted marketplace
 * pick (Creator Economy PR-D · owner 2026-07-17). Opens (or resumes) the
 * couple↔vendor thread for THIS event via `contactShortlistVendor`, which
 * delegates to the canonical `startServiceInquiry` and stamps
 * `inquiry_source='shortlist'`. Rendered only for a marketplace-connected pick
 * that has no thread yet (an existing inquiry shows its own status badge), but
 * the server dedupes on the UNIQUE(event_id, vendor_profile_id) thread anyway,
 * so a click can never double-send — a resumed thread just opens.
 *
 * Two ways in, one canonical resolver either way (2026-09-09): pass `vendorId`
 * (an `event_vendors.vendor_id` shortlist row) to go through
 * `contactShortlistVendor`, or pass `vendorProfileId` directly (a marketplace
 * `vendor_profiles` id with no shortlist row — the follow-gate's public-profile
 * / search-card "Message") to go through the sibling `contactVendorProfile`.
 * Both delegate to `startServiceInquiry`; neither is a second thread-opening
 * mechanism.
 */

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, RotateCcw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useFirstMessageClosed } from '@/app/dashboard/[eventId]/_components/closed-controls';
import { haptic } from '@/lib/haptics';
import {
  contactShortlistVendor,
  contactVendorProfile,
} from '../_actions/contact-shortlist-vendor';

export function ContactShortlistVendorButton({
  eventId,
  vendorId,
  vendorProfileId,
  askAgain,
  openOnly,
  label = 'Contact supplier',
  pendingLabel = 'Opening…',
  ariaLabel,
  className = 'inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-mulberry/30 bg-mulberry/5 px-3 py-2 text-[12.5px] font-semibold text-mulberry transition-colors hover:bg-mulberry/10 disabled:opacity-60',
  wrapperClassName = 'mt-2',
  errorClassName = 'mt-1 text-xs text-danger-700',
}: {
  eventId: string;
  /** event_vendors.vendor_id — the couple's shortlist row for this vendor.
   *  Exactly one of `vendorId` / `vendorProfileId` is expected. */
  vendorId?: string;
  /** A marketplace vendor_profiles id, with no shortlist row to resolve it
   *  through — the follow-gate's public-profile / search-card entry point. */
  vendorProfileId?: string;
  /** 🔁 With `vendorProfileId`: "Ask this shop again" after a cancelled booking (`contactVendorProfile`). */
  askAgain?: { serviceIds?: readonly string[] | null };
  /** With `vendorId`: the shop is already booked, so the chat opens and nothing is sent. */
  openOnly?: boolean;
  /**
   * Presentation props (Explore Replan slice D). The bench's three-action card
   * PORTS this shipped primitive rather than mounting a second composer, so it
   * needs to wear the bench's own scoped `.slcat` classes and say "Inquire"
   * instead of "Contact vendor". Every default below reproduces the legacy
   * accordion's render EXACTLY, so its call site is untouched.
   */
  label?: string;
  pendingLabel?: string;
  ariaLabel?: string;
  className?: string;
  wrapperClassName?: string;
  errorClassName?: string;
}) {
  const router = useRouter();
  const closed = useFirstMessageClosed();
  // A booked shop's chat may be there already; opening it is not a first message.
  const notYours = openOnly ? null : closed;
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  // A fault the couple can try again (not a refusal that stays true).
  const [again, setAgain] = useState(false);

  const contact = () => {
    haptic('confirm');
    setErr(null);
    setAgain(false);
    start(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) — with its Try again.
      const unheard = () => ({ status: 'error' as const, message: 'Could not open the conversation. Check your connection and try again.' });
      const res = vendorProfileId
        ? await contactVendorProfile({ eventId, vendorProfileId, ...(askAgain ? { askAgain } : {}) }).catch(unheard)
        : await contactShortlistVendor({ eventId, vendorId: vendorId!, ...(openOnly ? { openOnly } : {}) }).catch(unheard);
      if (res.status === 'ok') {
        router.push(`/dashboard/${res.eventId}/messages/${res.threadId}`);
        return;
      }
      if (res.status === 'not_signed_in') {
        router.push('/login');
        return;
      }
      if (res.status === 'not_marketplace' || res.status === 'no_event') {
        setErr("This supplier can't be messaged here.");
        return;
      }
      if (res.status === 'not_secured') {
        setErr('Save your account first to message this supplier.');
        return;
      }
      setErr(res.status === 'error' ? res.message : 'Could not open the conversation.');
      setAgain(true);
    });
  };

  return (
    <div className={wrapperClassName}>
      <button
        type="button"
        onClick={contact}
        disabled={pending || notYours != null}
        aria-label={ariaLabel}
        className={className}
      >
        {/* No spinner (design template rule 15): the word says "Opening…" while it works. */}
        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden />
        <span className="lbl">{pending ? pendingLabel : label}</span>
      </button>
      {notYours ? <p className="mt-1 text-xs text-ink/70" data-first-message-closed="">{notYours}</p> : null}
      {err ? (
        <p className={errorClassName}>
          {err}
          {again ? (
            <>
              {' '}
              <ActionButton tone="neutral" quiet icon={RotateCcw} label="Try again" onClick={contact} />
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
