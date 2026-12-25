import { Eye, Undo2, UserRound } from 'lucide-react';
import { PassAction } from './held-pass-line';

/**
 * 🪪 WHOSE PAGE THIS IS — a phone signed in as one guest, holding another guest's link (guest walk, 25 Dec 2026).
 *
 * Maria's phone is signed in as Maria; she taps the link her mother was sent. The account outranks the pass
 * (`lib/pass-account-rule.ts`), so the page is Maria's — and nothing said so. The only line stood at the top of Me, and
 * the page then wrote Maria's own pass over her mother's on arrival, so by the next tap even that was gone.
 *
 *   asks     "This link is for another guest. You're signed in as Maria, so this is your page." — Open theirs · Stay on
 *            mine. 🔒 It never says whose link it is: nothing of the other guest is shown before the choice.
 *   opened   "You're viewing Teresa's invitation." — Back to yours. Drawn on every page of theirs, so it is never
 *            taken for one's own.
 *
 * Every button is a POST form (`PassAction`): a link would be run by a prefetch.
 */
export function WhosePage({
  slug,
  mode,
  ownFirstName = null,
  theirFirstName = null,
  underBar = false,
}: {
  slug: string;
  mode: 'asks' | 'opened';
  ownFirstName?: string | null;
  /** Only once theirs is open. */
  theirFirstName?: string | null;
  /** The hub's fixed top bar (69 px) lies over the first thing on the page: start below it. */
  underBar?: boolean;
}) {
  const own = ownFirstName?.trim() || null;
  const theirs = theirFirstName?.trim() || null;
  return (
    <aside data-whose-page={mode} aria-label="Whose page this is" className={`mx-auto w-full max-w-md px-4 pb-4 text-center text-sm text-ink/80 ${underBar ? 'pt-[calc(5rem+env(safe-area-inset-top,0px))]' : 'pt-4'}`}>
      {mode === 'asks' ? (
        <>
          <p className="font-medium text-ink">This link is for another guest.</p>
          <p>{own ? `You’re signed in as ${own}, so this is your page.` : 'You’re signed in, so this is your own page.'}</p>
          <div className="mt-2">
            <PassAction action={`/${slug}/open-as-pass`} value="open" icon={<Eye aria-hidden className="h-4 w-4 shrink-0" />}>
              Open theirs
            </PassAction>
            <PassAction action={`/${slug}/sign-out`} icon={<UserRound aria-hidden className="h-4 w-4 shrink-0" />}>
              Stay on mine
            </PassAction>
          </div>
        </>
      ) : (
        <>
          <p>{theirs ? `You’re viewing ${theirs}’s invitation.` : 'You’re viewing another guest’s invitation.'}</p>
          <div className="mt-2">
            <PassAction action={`/${slug}/open-as-pass`} value="back" icon={<Undo2 aria-hidden className="h-4 w-4 shrink-0" />}>
              Back to yours
            </PassAction>
          </div>
        </>
      )}
    </aside>
  );
}
