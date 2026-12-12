'use client';

import { useId, useState } from 'react';
import { Eye, X } from 'lucide-react';

import { ActionButton, EqualRow } from '@/components/action-button';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { Sheet } from '@/app/_components/sheet';
import { adminFindAndHelp } from '@/app/admin/find-and-help-actions';

/**
 * 👁 The "View as" button and its ONE confirm sheet (drawing PR #8983, "View as · start" on the person, supplier and
 * event boards): the reason (tapped, or Other in words), what happens, what does not, who is told, and Cancel · Start
 * viewing. Posts `viewas.start` to `adminFindAndHelp`; the server re-checks the area, the record, the time limit from
 * settings and everything else (`lib/admin-help/view-as.server.ts`). Every word comes in as props from
 * `lib/admin-help/view-as.ts` (`viewAsSheetWords`, `VIEW_AS_REASONS`) — none is typed here.
 */
export function ViewAsSheet({
  kind,
  targetId,
  name,
  words,
  reasons,
  other,
  minutesRead,
}: {
  kind: 'person' | 'supplier' | 'host';
  targetId: string;
  name: string;
  words: { title: string; sees: string; ends: string; cannot: string; told: string };
  reasons: readonly string[];
  other: string;
  /** False = the time limit could not be read from settings: the sheet says so and nothing can start. */
  minutesRead: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [otherText, setOtherText] = useState('');
  const titleId = useId();
  const ready = minutesRead && picked !== null && (picked !== other || otherText.trim().length >= 3);
  const what = [words.sees, words.ends].filter(Boolean);
  return (
    <>
      <ActionButton
        tone="neutral"
        icon={Eye}
        label="View as"
        name={kind === 'host' ? 'View this event as its host' : `View as ${name}`}
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-view-as-open=""
      />
      <Sheet open={open} onClose={() => setOpen(false)} labelledById={titleId} rise>
        <form action={adminFindAndHelp} className="px-4 pb-5 pt-1" data-view-as-sheet="">
          <input type="hidden" name="op" value="viewas.start" />
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="target_id" value={targetId} />
          <div className="flex items-center gap-2">
            <h2 id={titleId} className="flex-1 text-sn-2xl font-extrabold text-ink">
              {words.title}
            </h2>
            <ActionButton tone="neutral" icon={X} label="Close" iconOnly type="button" onClick={() => setOpen(false)} />
          </div>
          <p className="mt-1 text-sn-base font-semibold text-ink [overflow-wrap:anywhere]">{name}</p>
          <fieldset className="mt-3">
            <legend className="mb-1 text-sn-md font-semibold text-[color:var(--m-slate-2)]">Reason · required</legend>
            {[...reasons, other].map((r) => (
              <label key={r} className="flex min-h-11 items-center gap-2 text-sn-base text-ink">
                <input type="radio" name="reason" value={r} required checked={picked === r} onChange={() => setPicked(r)} />
                {r}
              </label>
            ))}
          </fieldset>
          {picked === other ? (
            <div className="mt-2">
              <FormRows width="wide">
                <TypedRow
                  name="Say why"
                  value={otherText}
                  boxed
                  long
                  required
                  maxLength={300}
                  empty="Add"
                  check={(t) => (t.trim().length >= 3 ? null : 'Say why in at least 3 letters')}
                  fieldName="reason_other"
                  onType={setOtherText}
                  onKeep={(t) => {
                    setOtherText(t);
                  }}
                  data="viewas-reason_other"
                />
              </FormRows>
            </div>
          ) : null}
          <dl className="mt-3 [&>div+div]:border-t [&>div+div]:border-[color:var(--m-line)]">
            <WhatRow term="What happens" lines={what} />
            <WhatRow term="What does not" lines={[words.cannot]} />
            <WhatRow term="Who is told" lines={[words.told]} />
          </dl>
          {!minutesRead ? (
            <p role="alert" className="mt-2 text-sn-md font-semibold text-ink">
              Couldn&rsquo;t read the time limit from settings, so viewing cannot start now. Close this and try again.
            </p>
          ) : null}
          <EqualRow className="mt-4">
            <ActionButton tone="neutral" icon={X} label="Cancel" type="button" onClick={() => setOpen(false)} />
            <ActionButton tone="brand" icon={Eye} label="Start viewing" type="submit" waiting={!ready} data-view-as-start="" />
          </EqualRow>
          <p className="mt-2 text-sn-md text-[color:var(--m-slate-2)]">Recorded in the admin log with your name.</p>
        </form>
      </Sheet>
    </>
  );
}

function WhatRow({ term, lines }: { term: string; lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="flex min-h-14 flex-col justify-center py-2">
      <dt className="text-sn-lg font-semibold text-ink">{term}</dt>
      {lines.map((l) => (
        <dd key={l} className="text-sn-md text-[color:var(--m-slate-2)]">
          {l}
        </dd>
      ))}
    </div>
  );
}
