'use client';

import { YourShotTile } from './your-shot-tile';
import { MORE_SHOTS_WORDS, useMoreOfMyShots } from './use-more-of-my-shots';
import { ownShotSaveUrl } from './own-shot-save-url';

/**
 * 📸 The older ones of "Your shots", at the end of the same grid: the squares already read, then the button for the next
 * page. Drawn only where this guest's own pass is known, which is who the read answers.
 */
export function YourShotsMore({ eventId, qrToken, firstIds, next }: { eventId: string; qrToken: string; firstIds: string[]; next: string | null }) {
  const { more, hasMore, state, load } = useMoreOfMyShots(eventId, { ids: firstIds, next });
  return (
    <>
      {more.map((s) => (
        <li key={s.id} className="aspect-square overflow-hidden rounded-lg bg-ink/5">
          <YourShotTile
            id={s.id}
            previewUrl={s.url}
            clipUrl={s.clipUrl ?? null}
            saveUrl={ownShotSaveUrl(qrToken, s)}
            wall={{ eventId, sourceTable: s.sourceTable, state: s.wall }}
          />
        </li>
      ))}
      {hasMore ? (
        <li className="col-span-full">
          <button
            type="button"
            data-your-shots-more=""
            data-needs-internet=""
            onClick={() => void load()}
            disabled={state === 'loading'}
            className="ab ab-neutral inline-flex min-h-11 w-full items-center justify-center disabled:opacity-60"
          >
            <span className="lbl" role="status">
              {MORE_SHOTS_WORDS[state]}
            </span>
          </button>
        </li>
      ) : null}
    </>
  );
}
