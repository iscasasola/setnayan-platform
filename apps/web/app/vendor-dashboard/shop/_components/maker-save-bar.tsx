'use client';

/**
 * 💾 A MAKER'S SAVE, ALWAYS IN REACH (supplier walk 4, 23 Dec 2026).
 *
 * Five of the six makers' setup pages are long lists of prices, and their one Save sat at the very end — under eleven
 * thousand pixels of rows in the Attire Maker at 360 px. Closing the page before reaching it dropped every price
 * without a word. The Cake Maker already keeps its Save at the foot of the panel; this gives the other five the same,
 * and says "Not saved yet" while something is.
 *
 * It reaches through the panel body’s 24 px foot (`-bottom-6 pb-6`), so no row shows under the button.
 * `data-unsaved` is what the in-body panel reads before it closes (`BodyPanel`): with one inside, it asks first.
 */
import { useState } from 'react';
import { Save } from 'lucide-react';
import { ActionButton } from '@/components/action-button';

/** What is saved against what is on the page. `on` = this maker has been saved at least once (then or just now). */
export function useMakerSaved<T>(o: T, savedAtStart: boolean) {
  const [base, setBase] = useState(() => JSON.stringify(o));
  const [on, setOn] = useState(savedAtStart);
  return {
    dirty: JSON.stringify(o) !== base,
    on,
    markSaved: (kept: T) => {
      setBase(JSON.stringify(kept));
      setOn(true);
    },
  };
}

export function MakerSaveBar({ dirty, saving, problem, label, onSave, data }: { dirty: boolean; saving: boolean; problem: string | null; label: string; onSave: () => void; /** `data-<maker>-save`, the maker's own hook. */ data: string }) {
  return (
    <div className="sticky -bottom-6 space-y-2 bg-[color:var(--sn-canvas)] pb-6 pt-3" data-maker-save-bar="" data-unsaved={dirty ? '' : undefined}>
      {problem ? (
        <p role="alert" className="text-sn-base font-semibold text-danger-700">
          {problem}
        </p>
      ) : dirty ? (
        <p role="status" className="text-sn-base text-ink/70">
          Not saved yet
        </p>
      ) : null}
      <ActionButton tone="brand" main icon={Save} label={saving ? 'Saving…' : label} onClick={onSave} disabled={saving} className="w-full" {...{ [data]: '' }} />
    </div>
  );
}
