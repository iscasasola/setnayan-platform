import { TryAgain } from './try-again';

/**
 * read-failed-line.tsx — ONE PART OF A PAGE COULD NOT BE READ: one plain sentence in that part's place, and the one
 * Try again (house states board, specs `prototypes/house_templates_2026-12-06/piece-states.html`: "say what broke …
 * One Try again"). First drawn for My Home (walk of 8 Dec 2026, faults F1–F7; controller brief 2 of 10 Dec 2026).
 *
 *   · never an empty list, a "No … yet", a switch drawn Off, a "not found" or a guest's view for a read that failed;
 *   · the caller draws nothing that depends on the missing read — this line stands where it would have been;
 *   · Try again re-runs the read in place (`try-again.tsx`: `router.refresh()`), so the page never navigates away.
 *
 * Words: "We couldn’t load {what} right now." — `what` in the person's own words ("your loved ones"), never a table,
 * a query or an error code. The supplier console's set-two note (`vendor-dashboard/_components/set-two/read-failed.tsx`)
 * says the same sentence in its own frame.
 *
 * 🔒 app/dashboard/(account)/my-home-reads-are-honest.test.ts
 */
export function ReadFailedLine({ what, mark }: { what: string; mark: string }) {
  return (
    <div role="alert" data-read-failed={mark} className="sn-frame flex flex-wrap items-center gap-sn-3">
      <p className="min-w-0 flex-1 text-sn-base text-ink">We couldn’t load {what} right now.</p>
      <TryAgain />
    </div>
  );
}
