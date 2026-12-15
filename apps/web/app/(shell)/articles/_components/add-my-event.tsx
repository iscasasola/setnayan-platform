'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { SwitchRow } from '@/app/_components/form-row';
import { eventLineParts, type EventLine, type EventLinePart } from '@/lib/article-event-line';

/**
 * "ADD MY EVENT" (Articles Stage 5b; drawing 5 Dec 2026, screens 32 · 33). Off by default. On, it shows the writer's
 * own event as parts — "Wedding · about 150 guests · CALABARZON · March" — and a tap leaves a part out. Ranges and the
 * month only. The form posts only WHICH parts stay; the database stamps their values from the writer's own event
 * (`creator_chapters_event_line_stamp`), so a typed value never reaches a reader.
 */
export function AddMyEvent({ line }: { line: EventLine }) {
  const [on, setOn] = useState(false);
  const [out, setOut] = useState<Set<EventLinePart>>(() => new Set());
  const parts = eventLineParts(line);
  const kept = (k: EventLinePart) => on && !out.has(k);

  return (
    <SwitchRow
        name="Add my event"
        line="Ranges and the month only. Never the date, the names or the venue."
        on={on}
        onChange={setOn}
        data="write-my-event"
        below={
          on ? (
            <span className="block pt-2" data-event-parts>
              <input type="hidden" name="event_line" value="1" />
              {(['pax', 'region', 'month'] as const).map((k) => (kept(k) ? <input key={k} type="hidden" name={`event_line_${k}`} value="1" /> : null))}
              <span className="flex flex-wrap gap-2">
                {parts
                  .filter((p) => !out.has(p.key))
                  .map((p) =>
                    p.key === 'type' ? (
                      <span key={p.key} className="inline-flex min-h-9 items-center rounded-full bg-ink/[0.06] px-3 text-sn-base font-medium text-ink">
                        {p.text}
                      </span>
                    ) : (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => setOut((was) => new Set(was).add(p.key))}
                        aria-label={`Leave out ${p.text}`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ink/[0.06] px-3 text-sn-base font-medium text-ink hover:bg-ink/[0.1]"
                      >
                        {p.text}
                        <X aria-hidden className="h-4 w-4" strokeWidth={2} />
                      </button>
                    ),
                  )}
              </span>
              <span className="mt-2 block text-sn-sm text-ink/70">From your own event. Tap a part to leave it out.</span>
            </span>
          ) : null
        }
      />
  );
}
