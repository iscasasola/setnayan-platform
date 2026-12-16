'use client';

/**
 * The root 404's two ways out, as a CLIENT island — and the reason is speed, not the links.
 *
 * ⚡ THE ROOT not-found IS IN EVERY PAGE'S PAYLOAD. Next embeds the root `not-found.tsx` element in the RSC payload
 * of every route under the root layout (it is the root not-found boundary), and every `<Link>` a SERVER component
 * renders there is written as a client reference to `next/link` WITH A CHUNK LIST. Next 15.5 builds that list per
 * route by merging the root group's manifests with `Object.assign` (`flight-manifest-plugin.js` `mergeManifest`), so
 * the root group's LAST recorder wins — and that was `app/page`, the front door. Measured 2026-11-13 on a production
 * build: `/login` downloaded `app/page-*.js` and all seventeen of the front door's chunks (~200KB of script it never
 * runs), which held its Lighthouse mobile LCP near 6 s.
 *
 * Here, `next/link` is imported client → client, so it is not a client reference of its own: the only reference the
 * payload carries is this file, recorded by the not-found entry alone with the not-found's own (small) chunk list.
 * 🛡 Held by `app/the-root-404-pulls-in-no-page.test.ts`. Same markup, same classes, same hrefs as before.
 *
 * ↩ GO BACK (QA walk, 15 Dec 2026). A guest who mistypes a page under the wedding's address (`/{event}/xyz`) lands
 * here — the root 404, outside the event's tree, so it cannot know the event without a read on every 404. It offers
 * the way they came instead: "Go back" (`history.back()`), shown only when this tab HAS a page to go back to — on a
 * link opened fresh it would be a button that does nothing. Plain markup like its siblings: this island's chunks ride
 * in every page's payload (above), so it imports nothing new.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';

const SECOND = 'inline-flex min-h-11 items-center justify-center px-6 py-3 border border-ink/20 text-ink font-sans text-sm font-medium tracking-wide hover:bg-ink/5 transition-colors rounded-sm';

export function NotFoundLinks() {
  // Read after mount: the server has no history, and the first paint must match it.
  const [canGoBack, setCanGoBack] = useState(false);
  useEffect(() => {
    setCanGoBack(window.history.length > 1);
  }, []);
  return (
    <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch sm:items-center justify-center">
      <Link
        href="/"
        className="inline-flex items-center justify-center px-6 py-3 bg-mulberry text-cream font-sans text-sm font-medium tracking-wide hover:bg-mulberry-600 transition-colors rounded-sm"
      >
        Take me home
      </Link>
      {canGoBack ? (
        <button type="button" onClick={() => window.history.back()} className={SECOND} data-not-found-back="">
          Go back
        </button>
      ) : null}
      <Link
        href="/?browse=1"
        className="inline-flex items-center justify-center px-6 py-3 border border-ink/20 text-ink font-sans text-sm font-medium tracking-wide hover:bg-ink/5 transition-colors rounded-sm"
      >
        Browse suppliers
      </Link>
    </div>
  );
}
