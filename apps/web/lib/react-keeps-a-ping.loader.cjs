/**
 * react-keeps-a-ping.loader.cjs — ONE CONDITION IN NEXT'S OWN COPY OF REACT (24 Dec 2026).
 *
 * THE FAULT. A tap on a link did nothing: no page, no message, until something else was tapped. When a page in a
 * transition waits for data, React is told ("pinged") as the data lands, and draws again. `pingSuspendedRoot` handles
 * a ping that lands WHILE React is drawing in two ways: it notes it, or, when the page is already known to be waiting,
 * it restarts the draw. The restart is skipped during a draw, and in that branch nothing is noted either. The ping is
 * lost, no other comes, and the page never appears.
 *
 * WHEN. Data already in hand answers its ping at once, inside the draw. So it takes a FAST connection and a page with a
 * loading screen. Measured on a production build, 390 px, 6 taps each: "Open" on Payments to confirm never opened in 5
 * of 6 (no delay) and 5 of 6 (60 ms); 0 of 6 at 150 ms, where the data is late enough to ping after the draw.
 *
 * THE CHANGE. The restart asks for "not drawing now" as part of its condition, so a ping during a draw takes the
 * branch that notes it, the one every other waiting page already takes. After: 0 of 24 stuck.
 *
 * Next ships React inside itself (`next/dist/compiled/react-dom`), so this is a webpack rule (next.config.ts), browser
 * build only. A React that no longer has the line is passed through untouched, and
 * `lib/a-tap-always-lands.test.ts` goes red, to say: check whether it is fixed there and drop this.
 */

/** React's production file. The draw check moves from the branch into the condition: `(A) ? !drawing && restart : note`. */
const PRODUCTION =
  /\(4 === workInProgressRootExitStatus \|\|(\s+\(3 === workInProgressRootExitStatus &&[\s\S]{0,240}?globalMostRecentFallbackTime\))(\s+)\? 0 === \(executionContext & 2\) && prepareFreshStack\(root, 0\)/;
/** The development file, same branch. */
const DEVELOPMENT = /\? \(executionContext & RenderContext\) === NoContext &&(\s+)prepareFreshStack\(root, 0\)(\s+): \(workInProgressRootPingedLanes \|= pingedLanes\)/;

function keepThePing(source) {
  return source
    .replace(
      PRODUCTION,
      (_all, throttled, gap) =>
        `(0 === (executionContext & 2) &&${gap}(4 === workInProgressRootExitStatus ||${throttled})${gap}? prepareFreshStack(root, 0)`,
    )
    .replace(
      DEVELOPMENT,
      (_all, _inner, gap) =>
        `? (executionContext & RenderContext) === NoContext${gap}  ? prepareFreshStack(root, 0)${gap}  : (workInProgressRootPingedLanes |= pingedLanes)${gap}: (workInProgressRootPingedLanes |= pingedLanes)`,
    );
}

module.exports = function reactKeepsAPing(source) {
  return keepThePing(source);
};
module.exports.keepThePing = keepThePing;
