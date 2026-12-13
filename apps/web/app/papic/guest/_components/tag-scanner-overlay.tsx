/**
 * 🏷 "TAG WHO'S IN IT" — the scanner as a framed window over the viewfinder.
 *
 * Owner 2026-10-24 ("Okay build it", prototype `papic_camera_complete_2026-10-24_fable.html`, states 5 · 6), kept by
 * the 2026-12-05 approval (`papic_challenges_fun_2026-12-05_fable.html` v10: "tagging stays the viewfinder scanner"):
 * the viewfinder dims around a framed window with a sweeping line, the caption says what to point at — beside a mini
 * thumbnail of the shot being tagged — the count sits bottom-right, and each scan shows a confirmation chip
 * ("✓ Ana Reyes tagged" · "✓ Table 4 · 8 added"). A scan that tagged nobody says why in the caption's second line.
 *
 * Presentation only. The decode loop runs on the WHOLE live frame (the window is a guide, not a crop) and the tag is
 * written by `/api/papic/guest-tag` — both unchanged in `papic-guest-capture.tsx`.
 */

import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { formatCount } from '@/lib/format-number';

/**
 * 🔲 THE SCAN WINDOW — the shade with its window, its four corners and the sweeping line, over a live viewfinder. ONE
 * piece for both cameras: the guest's "Tag who's in it" (below) and the supplier's claim scanner
 * (`vendor-dashboard/…/supplier-scan/supplier-scan-camera.tsx`, owner-approved drawing
 * `supplier_scan_camera_2026-12-07_fable.html`). A new `pulse` with `hit` plays the one pulse; `tone="warn"` turns the
 * corners the soft warn colour and stops the line (a refused scan). What sits over it (the chip, the caption, the
 * count) is the caller's.
 */
export function ScanWindow({
  pulse,
  hit,
  tone,
  children,
  ...data
}: {
  /** Changes on every scan — the window re-keys and plays its pulse once. */
  pulse: string | number;
  hit: boolean;
  tone?: 'warn';
  children?: ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <div className="pc-scan" {...data}>
      {/* The shade with a 220 × 220 window, 20 px above the middle; a new scan pulses it. */}
      <div aria-hidden className="pc-swin" key={pulse} data-hit={hit ? '' : undefined} data-tone={tone}>
        <i />
        <i />
        <i />
        <i />
        <b data-tag-sweep="" />
      </div>
      {children}
    </div>
  );
}

/**
 * The layout is the prototype's `.scan` (v13), on `.pc-scan*` in papic-challenges.css: the window scales in when
 * tagging opens and pulses once on every scan (keyed on the count); the caption sits centred UNDER the window; the
 * confirmation drops in at the top.
 */
export function TagScannerOverlay({
  tagCount,
  confirmation,
  thumb = null,
  notice = null,
}: {
  tagCount: number;
  confirmation: string | null;
  /** The shot being tagged (a small copy on this phone). */
  thumb?: string | null;
  /** Why the last scan tagged nobody ("Everyone at Table 4 is already tagged."). */
  notice?: string | null;
}) {
  return (
    <ScanWindow data-tag-scanner="" pulse={tagCount} hit={tagCount > 0}>

      {confirmation ? (
        <p role="status" data-tag-confirmation="" className="pc-sconf" key={confirmation}>
          <Check aria-hidden strokeWidth={3} />
          {confirmation}
        </p>
      ) : null}

      <div className="pc-scap">
        <span role="img" aria-label="The shot you are tagging" className="pc-smini">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of the shot on this phone
            <img src={thumb} alt="" />
          ) : null}
        </span>
        <span>
          <b>Tag who&rsquo;s in it</b>
          <span role={notice ? 'status' : undefined}>{notice ?? 'Point at a guest’s invite QR or a table sign'}</span>
        </span>
      </div>

      <span className="pc-scnt">{formatCount(tagCount)} tagged</span>
    </ScanWindow>
  );
}
