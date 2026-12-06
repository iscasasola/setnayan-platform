'use client';

import { useId, useState } from 'react';
import { Check, ChevronDown, Lock } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';

/**
 * 🕶 "Posting as Anonymous ▾" — who readers see (drawing "Articles like Reddit", owner-approved 5 Dec 2026, screens
 * 19 "Anonymous or name" and 21 "A shop speaks as the shop"). Above every reply box and in Write a post.
 *
 *   · A person: Anonymous (the default) or their posting name, picked in a sheet. Readers see "Anonymous 1",
 *     "Anonymous 2"; Setnayan still knows the account, so Report works.
 *   · A shop: "Posting as {shop} · Supplier" with a lock. Pressing it explains why; there is no Anonymous choice.
 *     The database holds this too (20271378851984): a shop's row can never be anonymous, whatever is sent.
 *
 * The proof-mark switch in the drawing's sheet is Stage 5 and is not drawn here.
 */
export function PostingAs({
  shopName,
  postingName,
  anonymous,
  onChange,
}: {
  shopName: string | null;
  postingName: string | null;
  anonymous: boolean;
  onChange: (anonymous: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const headId = useId();

  if (shopName) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center gap-1.5 text-sn-md text-ink/75"
          data-posting-as="shop"
        >
          Posting as <span className="font-semibold text-ink">{shopName}</span>
          <span aria-hidden>·</span>
          <span className="font-medium text-ink/80">Supplier</span>
          <Lock aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
        <Sheet open={open} onClose={() => setOpen(false)} labelledById={headId} rise>
          <div className="px-4 pb-5 pt-1">
            <div className="flex items-center gap-2 pr-12">
              <h2 id={headId} className="flex-1 text-sn-2xl font-semibold text-ink">
                A shop speaks as the shop
              </h2>
            </div>
            <p className="mt-3 text-sn-lg text-ink/75">
              A supplier account always posts as its shop, with the Supplier mark. It cannot post as Anonymous.
            </p>
            <p className="mt-3 text-sn-lg text-ink/75">
              That keeps it honest and true: no shop can praise itself or talk down another shop from behind a mask.
            </p>
          </div>
        </Sheet>
      </>
    );
  }

  const nameLabel = postingName ?? 'My posting name';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center gap-1.5 text-sn-md text-ink/75"
        data-posting-as={anonymous ? 'anonymous' : 'name'}
      >
        Posting as <span className="font-semibold text-ink">{anonymous ? 'Anonymous' : nameLabel}</span>
        <ChevronDown aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={headId} rise>
        <div className="px-4 pb-5 pt-1">
          <div className="flex items-center gap-2 pr-12">
            <h2 id={headId} className="flex-1 text-sn-2xl font-semibold text-ink">
              Who readers see
            </h2>
          </div>
          <fieldset className="mt-2 [&>label+label]:border-t [&>label+label]:border-[color:var(--m-line)]">
            <legend className="sr-only">Who readers see</legend>
            <Choice
              picked={anonymous}
              title="Anonymous"
              line="Readers never see who you are. Setnayan knows, so Report still works."
              onPick={() => {
                onChange(true);
                setOpen(false);
              }}
            />
            <Choice
              picked={!anonymous}
              title={nameLabel}
              line={postingName ? 'Readers see your posting name.' : 'Pick a posting name next. Your account stays behind it.'}
              onPick={() => {
                onChange(false);
                setOpen(false);
              }}
            />
          </fieldset>
        </div>
      </Sheet>
    </>
  );
}

/** One row of the sheet: a native radio, so a keyboard and a screen reader get a real choice. */
function Choice({ picked, title, line, onPick }: { picked: boolean; title: string; line: string; onPick: () => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 py-3" data-choice={title}>
      {/* onClick, not onChange: pressing the row already picked still closes the sheet. */}
      <input type="radio" name="posting-as" checked={picked} readOnly onClick={onPick} className="sr-only" />
      <span className="min-w-0 flex-1">
        <span className={`block text-sn-xl font-semibold ${picked ? 'text-sn-accent' : 'text-ink'}`}>{title}</span>
        <span className="block text-sn-base text-ink/75">{line}</span>
      </span>
      {picked ? <Check aria-hidden className="h-5 w-5 shrink-0 text-sn-accent" strokeWidth={2} /> : null}
    </label>
  );
}
