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

import { Check } from 'lucide-react';
import { formatCount } from '@/lib/format-number';

const SCAN = 'rgb(var(--color-cam-scan))';
const CORNER = 'absolute h-[26px] w-[26px]';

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
    <div data-tag-scanner="" className="pointer-events-none absolute inset-0 z-[9]">
      {/* The shade with a 220 × 220 window, 20 px above the middle. */}
      <div
        aria-hidden
        className="absolute left-1/2 top-[calc(50%-20px)] h-[220px] w-[220px] -translate-x-1/2 -translate-y-1/2 rounded-xl"
        style={{ boxShadow: '0 0 0 100vmax rgb(var(--color-cam-ink) / 0.6)' }}
      >
        <span className={`${CORNER} -left-0.5 -top-0.5 rounded-tl-lg border-l-[3px] border-t-[3px]`} style={{ borderColor: SCAN }} />
        <span className={`${CORNER} -right-0.5 -top-0.5 rounded-tr-lg border-r-[3px] border-t-[3px]`} style={{ borderColor: SCAN }} />
        <span className={`${CORNER} -bottom-0.5 -left-0.5 rounded-bl-lg border-b-[3px] border-l-[3px]`} style={{ borderColor: SCAN }} />
        <span className={`${CORNER} -bottom-0.5 -right-0.5 rounded-br-lg border-b-[3px] border-r-[3px]`} style={{ borderColor: SCAN }} />
        <span data-tag-sweep="" className="pc-sweep absolute left-[10px] right-[10px] top-1/2 h-0.5" style={{ background: SCAN, boxShadow: `0 0 12px ${SCAN}` }} />
      </div>

      <div className="absolute inset-x-3 top-3 flex items-center gap-3 rounded-2xl bg-ink/55 p-2 pr-3 text-cream backdrop-blur-sm">
        <span
          role="img"
          aria-label="The shot you are tagging"
          className="h-10 w-10 flex-none overflow-hidden rounded-lg border-2 border-cream/70 bg-cream/10"
        >
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element -- a blob: URL of the shot on this phone
            <img src={thumb} alt="" className="h-full w-full object-cover" />
          ) : null}
        </span>
        <span className="min-w-0 text-sn-12 text-cream/90">
          <b className="block text-sn-14 font-semibold text-cream">Tag who&rsquo;s in it</b>
          <span className="block truncate" role={notice ? 'status' : undefined}>
            {notice ?? 'Point at a guest’s invite QR or a table sign'}
          </span>
        </span>
      </div>

      {confirmation ? (
        <p
          role="status"
          data-tag-confirmation=""
          className="absolute left-1/2 top-[76px] inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink/75 px-3 py-[7px] text-sn-13 font-medium text-cream"
        >
          <Check aria-hidden className="h-3.5 w-3.5" style={{ color: 'rgb(var(--color-cam-booth))' }} strokeWidth={2.5} />
          {confirmation}
        </p>
      ) : null}

      <span className="absolute bottom-3 right-3.5 font-mono text-sn-11 text-cream/60">{formatCount(tagCount)} tagged</span>
    </div>
  );
}
