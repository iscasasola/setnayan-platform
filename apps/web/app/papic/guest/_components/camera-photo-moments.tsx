'use client';

/**
 * 📸 PHOTO MOMENTS, ONE DOOR ON THE CAMERA (day template PLAN § 6, approved 8 Dec 2026). A small pill over the picture;
 * it opens the hosts' list — each moment's time, name, note and whether phones are welcome — in the house Sheet.
 *
 * ⛔ NO "2 OF 6 DONE" AND NO "NOW". The drawing's count belongs to Challenges, which record what a guest finished. A
 * photo moment is the hosts' guidance: nothing records one as done, and its time is free text ("Just after dinner"), so
 * the camera cannot know which one is on. Neither is guessed here.
 */
import { useId, useState } from 'react';
import { Camera } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { PhotoMomentModeBadge } from '@/app/[slug]/_components/photo-moment-mode-badge';
import type { PhotoMomentsConfig } from '@/app/dashboard/[eventId]/website/photo-moments/config';

export function CameraPhotoMoments({ config, shown }: { config: PhotoMomentsConfig; shown: boolean }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const intro = config.intro_copy.trim();
  return (
    <>
      {shown ? (
        <button
          type="button"
          data-camera-photo-moments=""
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className="-my-1.5 inline-flex min-h-11 shrink-0 items-center"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ink/65 px-3 py-1 text-sn-sm font-medium text-cream">
            <Camera aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
            Photo moments
          </span>
        </button>
      ) : null}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        labelledById={titleId}
        title="Photo moments"
      >
        <div className="space-y-4 px-4 pb-6" data-photo-moments-list="">
          {intro ? <p className="text-sm text-ink/70">{intro}</p> : null}
          <ul className="divide-y divide-ink/10">
            {config.moments.map((m, i) => (
              <li key={`${m.title}-${i}`} className="space-y-1.5 py-3 first:pt-0">
                {m.time_label.trim() ? <p className="text-xs text-ink/70">{m.time_label}</p> : null}
                <p className="font-medium text-ink">{m.title}</p>
                {m.note.trim() ? <p className="text-sm text-ink/70">{m.note}</p> : null}
                <PhotoMomentModeBadge mode={m.mode} />
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
