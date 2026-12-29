'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { Notice } from '@/app/_components/notices/notices';
import { PLAN_SAVED_PARAM } from '@/lib/pending-plan';
import { NOTICE_ACTION } from '@/app/_components/notices/notice-styles';

/*
 * 🔔 Inventory #18 — a To-do that blocks (the plan is not saved to an account), one notice system (owner approved 14
 * Nov 2026): it always comes first among the to-dos. An anonymous plan has no account, so "Not now" is kept in this
 * browser.
 */
export function SecureAccountBanner({ waitingFor = null, until }: { waitingFor?: string | null; until: string }) {
  // Back to the page they pressed it on: the plan itself, not a list.
  const next = encodeURIComponent(usePathname() ?? '/dashboard');
  // 🗓 The day the 30-day clean-up of unfinished plans takes it (`draftDeletesOn`): an address that only waits does not stop it.
  const day = new Date(until).toLocaleDateString('en-PH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Manila' });
  // ✉ They gave an email and have not opened its link: say that, never "add an email" a second time.
  if (waitingFor) {
    return (
      <Notice
        kind="todo"
        blocking
        noticeKey="plan-email-not-proven"
        title={`Open the link we emailed you by ${day}`}
        detail={`Sent to ${waitingFor}. Open it to save your plan to your account. Until then it stays on this phone, up to ${day}.`}
        actions={
          <Link href={`/signup?next=${next}`} className={NOTICE_ACTION}>
            <MailCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Send again or change the email
          </Link>
        }
      />
    );
  }
  return (
    <Notice
      kind="todo"
      blocking
      noticeKey="plan-not-saved"
      title={`Save your plan to an account by ${day}`}
      detail={`Add an email so you can sign in on any device. Without one, this plan is deleted on ${day}.`}
      actions={
        <Link href={`/signup?next=${next}`} className={NOTICE_ACTION}>
          <ShieldCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Secure my plan
        </Link>
      }
    />
  );
}

/** Once, after a sign-in that took the plan along: which account it is in now. */
export function PlanSavedNotice({ email }: { email: string }) {
  if (useSearchParams()?.get(PLAN_SAVED_PARAM) !== '1') return null;
  return <Notice kind="news" noticeKey="plan-saved-to-account" title={`Your plan is saved to ${email}`} />;
}
