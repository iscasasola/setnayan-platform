'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ProofMarkSwitch } from './proof-mark-switch';

/**
 * "Posting as Anonymous ▾" (drawing 5 Dec, "Anonymous, by default" · "A shop speaks as the shop"). Sits above the
 * reply box and in Write a post. Opens "Who readers see": Anonymous (the default) or the writer's posting name.
 *
 * A shop account gets no choice: the row reads "Posting as {shop} · Supplier" with a lock, and pressing it says why.
 * The database refuses an anonymous row from a shop all the same (`article_shop_speaks_as_shop`), so this screen is
 * never the only lock.
 *
 * The proof mark switch drawn in the same sheet is Stage 5; it is not drawn here until it reads real data.
 */
export function PostingAs({
  shopName,
  postingName,
  anonymous,
  onChange,
  proofMarks,
}: {
  shopName: string | null;
  postingName: string | null;
  anonymous: boolean;
  onChange: (anonymous: boolean) => void;
  /** Stage 5b: the person's "Show my proof mark" switch; absent = not offered here. */
  proofMarks?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const shown = shopName ?? (anonymous ? 'Anonymous' : postingName ?? 'Your posting name');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1 text-sn-md text-ink/70"
        aria-haspopup="dialog"
        data-posting-as
      >
        Posting as <span className="font-semibold text-ink">{shown}</span>
        {shopName ? (
          <>
            <span aria-hidden>·</span> Supplier
            <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          </>
        ) : (
          <ChevronDown aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
        )}
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} rise>
        <div className="px-4 pb-5 pt-1">
          {/* The Sheet brings its own close button (top right); the heading leaves room for it. */}
          <h2 id={titleId} className="pr-12 text-sn-2xl font-semibold text-ink">
            {shopName ? 'A shop speaks as the shop' : 'Who readers see'}
          </h2>

          {shopName ? (
            <div className="mt-2 space-y-3 text-sn-lg text-ink/75">
              <p>A supplier account always posts as its shop, with the Supplier mark. It cannot post as Anonymous.</p>
              <p>That keeps it honest and true: no shop can praise itself or talk down another shop from behind a mask.</p>
            </div>
          ) : (
            <ul className="mt-2 [&>li+li]:border-t [&>li+li]:border-ink/10" role="listbox" aria-labelledby={titleId}>
              <li>
                <ChoiceRow
                  name="Anonymous"
                  line="Readers never see who you are. Setnayan knows, so Report still works."
                  on={anonymous}
                  onPick={() => {
                    onChange(true);
                    setOpen(false);
                  }}
                />
              </li>
              <li>
                <ChoiceRow
                  name={postingName ?? 'My posting name'}
                  line={postingName ? 'Readers see your posting name.' : 'You pick it once, before you post.'}
                  on={!anonymous}
                  onPick={() => {
                    onChange(false);
                    setOpen(false);
                  }}
                />
              </li>
            </ul>
          )}
          {!shopName && proofMarks !== undefined ? (
            <div className="mt-2 border-t border-ink/10 pt-2">
              <ProofMarkSwitch on={proofMarks} />
            </div>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}

function ChoiceRow({ name, line, on, onPick }: { name: string; line: string; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={on}
      onClick={onPick}
      className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className={`block text-sn-xl font-semibold ${on ? 'text-sn-accent' : 'text-ink'}`}>{name}</span>
        <span className="block text-sn-lg text-ink/70">{line}</span>
      </span>
      {on ? <Check aria-hidden className="h-5 w-5 text-sn-accent" strokeWidth={2} /> : null}
    </button>
  );
}
