import { MailOpen } from 'lucide-react';
import { ActionButton } from '@/components/action-button';

/**
 * 💌 THE GUEST'S ONE WAY BACK (consolidation audit 6 Dec, § 2.10 E8; owner guest answer 3). A guest page that ends —
 * a camera that is off, a seat pass, the guest list — offers this one action back to the guest's own Event Hub,
 * worded the same everywhere. A page that knows no event draws nothing (lib/page-home.ts, owner 2026-10-28: a guest
 * page never sends anyone to the marketing front page), so callers pass the slug only when they have one.
 */
export function OpenMyInvitation({ slug, main = false }: { slug: string; main?: boolean }) {
  return (
    <ActionButton
      tone={main ? 'brand' : 'neutral'}
      main={main}
      icon={<MailOpen aria-hidden strokeWidth={1.9} />}
      label="Open my invitation"
      href={`/${slug}`}
    />
  );
}
