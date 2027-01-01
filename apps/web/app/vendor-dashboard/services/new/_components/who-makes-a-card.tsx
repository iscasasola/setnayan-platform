import { Lock } from 'lucide-react';
import { BackButton } from '@/app/_components/back-button';
import { NEW_CARDS_ARE_MADE_BY, NEW_CARD_ROLE_NOT_READ } from '@/lib/shop-page-editor';

/** Said before the maker opens, to somebody whose role changes cards and doesn't make them (owner 19 Nov 2026). */
export function WhoMakesACard({ unread }: { unread: boolean }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-8 pt-4 sm:px-6" data-who-makes-a-card={unread ? 'unread' : 'locked'}>
      <BackButton route="/vendor-dashboard/services/new" variant="tool" inPlace />
      <h1 className="sr-only">New service</h1>
      <p role="status" className="flex items-start gap-2 pt-4 text-sn-lg text-ink">
        <Lock aria-hidden className="mt-1 h-4 w-4 flex-none text-ink/55" strokeWidth={2} />
        {unread ? NEW_CARD_ROLE_NOT_READ : NEW_CARDS_ARE_MADE_BY}
      </p>
    </div>
  );
}
