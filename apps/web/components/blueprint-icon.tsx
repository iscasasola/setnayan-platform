import type { SVGProps } from 'react';

/**
 * 📐 THE PLAN'S ICON: a floor plan drawn like a blueprint (owner 12 Dec 2026, on drawing PR #9007: *"plan icon can have
 * a blueprint style icon?"*). A room seen from above, its walls dividing it into rooms with open doorways. Four were tried
 * at 17 px; this one still reads as a plan. The paths are the drawing's own (`_src/build.mjs`, `blueprint`).
 *
 * Drawn on lucide's grid (24, round caps and joins, `currentColor`), so it sits beside lucide's `Users` on the Guests |
 * Plan switch as one family. Decorative by default: the switch's words name it.
 */
export function BlueprintIcon({ strokeWidth = 2, ...rest }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      data-icon="blueprint"
      {...rest}
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 12h7v9" />
      <path d="M14 3v5" />
      <path d="M14 12h7" />
    </svg>
  );
}
