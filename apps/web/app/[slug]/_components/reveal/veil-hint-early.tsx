import type { ReactNode } from 'react';
import { VEIL_HINT_EARLY_ATTR } from '@/lib/hub-veil';
import { revealSeenKey } from '@/lib/reveal-once-per-visit';
import { REVEAL_LIBRARY } from './reveal-templates';

/** The veil's one instruction — the same words `RevealOverlay` draws (`VEIL_HINT`; `veil-hint-early.test.ts` holds the two equal). */
export const VEIL_HINT_EARLY_TEXT = REVEAL_LIBRARY.find((r) => r.id === 'veil-sheer')?.hint ?? 'Tap or swipe up to unveil';

/**
 * 🚪 …and NOT where the overlay will stand down at once, decided while the page parses (the same two reads the overlay
 * makes on mount, `reveal-overlay.tsx`): a landing on a `#section` (`landedOnTheFirstPage`), and — on the Event Hub
 * (`oncePerVisit="defer"`) — a guest who already met this couple's opening in this tab (`revealAlreadySeen`). Said as a
 * `<style>` in `<head>` (an attribute on `<html>` before hydration is a mismatch — `lib/hub-veil.ts`). Exported for its test.
 */
export function veilHintSkipScript(seenKey: string | null): string {
  const seen = seenKey ? `||sessionStorage.getItem(${JSON.stringify(seenKey)})==='1'` : '';
  return (
    `(function(){try{var h=location.hash;if((h&&h!=='#')${seen}){var s=document.createElement('style');` +
    `s.textContent='html [${VEIL_HINT_EARLY_ATTR}]{display:none !important}';(document.head||document.documentElement).appendChild(s)}}catch(e){}})()`
  );
}

/**
 * 👆 THE VEIL'S INSTRUCTION, WRITTEN BY THE SERVER (guest walk, live `/cale-ice`, 15 Dec 2026). `RevealOverlay` draws
 * nothing until the page's script has run, so for the first seconds a guest saw the cover's ground and no words at all
 * (the hold hides the cover's lines by ruling, 2026-10-16). This is the overlay's own pill — same place, same face,
 * same words, the wax seal above it where the look has one — in the server's HTML, so it paints with the page.
 *
 * Hidden by its own class; shown ONLY by the hold's rule (`lib/hub-veil.ts`, `VEIL_HINT_EARLY_ATTR`), so a page with no
 * hold — no script, reduced motion, an opening that stood down, the failsafe — never shows it, and it steps aside the
 * moment the overlay's own pill is up. While it shows, a tap lands on IT, not on the cover's hidden controls under it
 * (the lines are only transparent while held, so a press could open the unseen door or follow a link); nothing else can
 * be pressed yet anyway — the page's script has not run.
 */
export function VeilHintEarly({ kitSeal = null, seenEventId = null }: { kitSeal?: ReactNode; seenEventId?: string | null }) {
  return (
    <>
      <script
        // biome-ignore lint/security/noDangerouslySetInnerHtml: pre-paint check; a fixed string and a JSON-quoted id
        dangerouslySetInnerHTML={{ __html: veilHintSkipScript(seenEventId ? revealSeenKey(seenEventId) : null) }}
      />
      <div className="fixed inset-0 z-[60] hidden overflow-hidden" {...{ [VEIL_HINT_EARLY_ATTR]: '' }}>
        {kitSeal ? (
          <div className="pointer-events-none absolute inset-x-0" style={{ bottom: 'calc(4rem + 4.75rem + var(--cookie-banner-top, 0px))', height: '86px' }}>
            {kitSeal}
          </div>
        ) : null}
        <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: 'calc(4rem + var(--cookie-banner-top, 0px))' }}>
          <div className="rounded-full bg-black/35 px-6 py-3 text-center backdrop-blur-[2px]">
            <p className="text-balance font-display text-2xl font-medium leading-snug text-cream [text-shadow:0_1px_8px_rgba(0,0,0,0.7)]">
              {VEIL_HINT_EARLY_TEXT}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
