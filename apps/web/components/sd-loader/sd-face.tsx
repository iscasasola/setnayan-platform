/**
 * The face of the brand loading screen — ONE markup for both places it paints (owner-approved drawing, 8 Dec 2026):
 *   · <SDLoader> (client) — the blocking cover, the slow-page cover, the inline loaders;
 *   · the app-start splash `#sn-init-splash` in app/layout.tsx (server) — static HTML, so it paints before any
 *     script runs. It used to be hand-copied there; now both render THIS, so the two can never drift.
 *
 * Pure: no hooks, no context, no 'use client' — a server component can render it.
 *
 * Top to bottom: the mark (three parts that draw in, fill, then one soft light crosses it) → the name → the tagline
 * (`BRAND_TAGLINE`, the one constant) → a hairline progress bar → the "what is being done" words. All motion is the
 * `.sd-*` block in app/globals.css, by house tokens.
 */
import { BRAND_TAGLINE } from '@/lib/brand-constants';
import { LOADER_WORDS } from './loader-steps';

/** The mark's three parts — the official artwork (`/brand/setnayan-mark.svg`) split where its three shapes meet. */
const MARK_PARTS = [
  'M 1859.526,3749.781 C 1458.028,3717.757 1065.454,3548.554 758.3406,3241.44 451.2286,2934.328 282.2397,2541.742 250.2195,2140.255 l 1326.8215,1.536 V 661.7647 C 1368.543,727.4195 1172.067,841.5416 1006.804,1006.804 768.3191,1245.29 633.8543,1548.261 602.7217,1859.526 H 250 C 282.024,1458.028 451.2265,1065.455 758.3406,758.3406 1065.453,451.2287 1458.039,282.2396 1859.526,250.2195 V 2422.739 H 661.7647 c 65.6549,208.498 179.7773,404.975 345.0393,570.237 238.486,238.486 541.457,372.95 852.722,404.083 z',
  'M 2140.474,3749.781 l 1.537,-1609.307 h 280.948 v 1197.761 c 208.498,-65.655 404.974,-179.776 570.237,-345.039 238.485,-238.486 372.95,-541.457 404.082,-852.722 H 3750 c -32.024,401.498 -201.226,794.071 -508.341,1101.185 -307.112,307.112 -699.697,476.101 -1101.185,508.122 z',
  'M 2140.474,1859.526 c 32.025,-401.498 201.227,-794.073 508.341,-1101.1854 0.658,-0.6584 1.316,-1.3173 1.975,-1.9754 -80.395,-42.041 -163.892,-76.0428 -249.331,-101.7389 -85.439,-25.696 -172.821,-43.0864 -260.985,-51.9046 V 250.2195 c 401.497,32.0253 794.073,201.0094 1101.185,508.1211 307.114,307.1134 476.317,699.6874 508.341,1101.1854 h -352.722 c -31.132,-311.265 -165.597,-614.236 -404.082,-852.722 -15.719,-15.7189 -32.464,-29.741 -48.727,-44.5564 -15.975,14.4789 -31.774,29.1397 -47.191,44.5564 -238.485,238.486 -372.95,541.457 -404.082,852.722 z',
] as const;
const MARK_MATRIX = 'matrix(1.3333333,0,0,-1.3333333,0,5333.3333)';

/** The mark, inline so it can draw. `id` names its mask (one per instance on the page). */
export function SdMark({ id }: { id: string }) {
  return (
    <svg className="sd-mark" viewBox="0 0 5333.3335 5333.3335" aria-hidden="true" focusable="false">
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="5333.3335" height="5333.3335">
          <g transform={MARK_MATRIX} fill="white">
            {MARK_PARTS.map((d) => (
              <path key={d.slice(0, 18)} d={d} />
            ))}
          </g>
        </mask>
      </defs>
      {/* The trace: each part's outline draws in, 3 parts staggered. */}
      <g className="sd-trace" transform={MARK_MATRIX}>
        {MARK_PARTS.map((d, i) => (
          <path key={d.slice(0, 18)} className={`sd-part sd-part-${i + 1}`} pathLength={1} d={d} />
        ))}
      </g>
      {/* The fill: the same parts, solid, faded in over the trace (opacity). */}
      <g className="sd-solid" transform={MARK_MATRIX}>
        {MARK_PARTS.map((d, i) => (
          <path key={d.slice(0, 18)} className={`sd-part sd-part-${i + 1}`} d={d} />
        ))}
      </g>
      {/* The one soft light that crosses the mark (the Sheen), clipped to the mark. */}
      <g mask={`url(#${id})`}>
        <rect className="sd-glint" x="-2400" y="-800" width="1900" height="7000" />
      </g>
    </svg>
  );
}

export type SdFaceProps = {
  /** The mark's mask id — unique per instance on the page. */
  markId: string;
  /** The words under the bar: the current step, "Ready", or the give-up line. */
  word: string;
  /** Re-keys the words so each change replays their entrance. */
  wordKey?: string | number;
  /** The give-up state: the bar leaves, the words say so, ONE "Try again". */
  failed?: boolean;
  /** "Try again" — only a client caller passes it (the static splash never shows the button). */
  onRetry?: () => void;
};

export function SdFace({ markId, word, wordKey, failed = false, onRetry }: SdFaceProps) {
  return (
    <div className="sd-stack">
      <div className="sd-glow" aria-hidden="true" />
      <SdMark id={markId} />
      <p className="sd-name">Setnayan</p>
      <p className="sd-tagline">{BRAND_TAGLINE}</p>
      <div className="sd-progress">
        <div className="sd-track" aria-hidden="true">
          <div className="sd-fill" />
        </div>
        <p className="sd-says">
          <span key={wordKey ?? word} className="sd-word">
            {word}
          </span>
        </p>
        {failed && onRetry ? (
          <button type="button" className="button-primary sd-retry" onClick={onRetry}>
            {LOADER_WORDS.retry}
          </button>
        ) : null}
      </div>
    </div>
  );
}
