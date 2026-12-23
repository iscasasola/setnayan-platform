import { Camera, CircleSlash, Sparkles } from 'lucide-react';
import type { PhotoMomentMode } from '@/app/dashboard/[eventId]/website/photo-moments/config';

/** One moment's rule in a guest's words — the Event Hub's scene and the camera's list draw this same badge. */
export function PhotoMomentModeBadge({ mode }: { mode: PhotoMomentMode }) {
  if (mode === 'camera_ok') {
    return (
      /* Functional-color exile (§4): app-green becomes the gild rule. The three
         modes stay distinguishable by icon + key, not by hue. */
      <span className="inline-flex items-center gap-1.5 border border-gild px-2 py-0.5 font-sans text-xs uppercase tracking-[0.15em] text-gild">
        <Camera aria-hidden className="h-3 w-3" strokeWidth={2} />
        Cameras welcome
      </span>
    );
  }
  if (mode === 'papic_only') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/15 px-2 py-0.5 font-sans text-xs uppercase tracking-[0.15em] text-terracotta-700">
        <Sparkles aria-hidden className="h-3 w-3" strokeWidth={2} />
        {/* Was the singular "Our paparazzo" — Papic Pool has no limit on how many
            phones shoot, so the badge should not imply one appointed shooter. */}
        Our paparazzi
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/5 px-2 py-0.5 font-sans text-xs uppercase tracking-[0.15em] text-ink/70">
      <CircleSlash aria-hidden className="h-3 w-3" strokeWidth={2} />
      Phone-down
    </span>
  );
}
