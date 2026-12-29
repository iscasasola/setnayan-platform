'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MailCheck, ShieldCheck } from 'lucide-react';
import { Notice } from '@/app/_components/notices/notices';
import { NOTICE_ACTION } from '@/app/_components/notices/notice-styles';

/*
 * 🔔 Inventory #18 — a To-do that blocks (the plan is not saved to an account), one notice system (owner approved 14
 * Nov 2026): it always comes first among the to-dos. An anonymous plan has no account, so "Not now" is kept in this
 * browser.
 */
export function SecureAccountBanner({ waitingFor = null }: { waitingFor?: string | null }) {
  // Back to the page they pressed it on: the plan itself, not a list.
  const next = encodeURIComponent(usePathname() ?? '/dashboard');
  // ✉ They gave an email and have not opened its link: say that, never "add an email" a second time.
  if (waitingFor) {
    return (
      <Notice
        kind="todo"
        blocking
        noticeKey="plan-email-not-proven"
        title="Open the link we emailed you"
        detail={`Sent to ${waitingFor}. Your plan is saved to your account once you open it.`}
        actions={
          <Link href={`/login?check_email=${encodeURIComponent(waitingFor)}&next=${next}`} className={NOTICE_ACTION}>
            <MailCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            Send the link again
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
      title="Your plan isn’t saved to an account yet"
      detail="Add an email so you can sign in on any device and never lose it."
      actions={
        <Link href={`/signup?next=${next}`} className={NOTICE_ACTION}>
          <ShieldCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Secure my plan
        </Link>
      }
    />
  );
}
