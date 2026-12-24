'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { postManpowerGig } from '@/app/vendor-dashboard/manpower/actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { ActionButton } from '@/components/action-button';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';

/**
 * V2 Phase F · Post-gig drawer (host-side).
 *
 * Inline drawer (not a portal modal) for simplicity — opens/closes via
 * local state. Form posts to the server action `postManpowerGig` which
 * INSERTs and redirects back to the host manpower page with ?posted=1.
 *
 * Per [[feedback_setnayan_no_dev_text_post_launch]] brand-voice copy ·
 * editorial register · no engineering jargon. The cash amount starts EMPTY —
 * the host types what THEY are paying; a pre-filled sample figure reads as a
 * rule and was once shipped as one (2026-10-02 value-leak sweep).
 */
export function PostGigDrawer({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      {!open ? (
        <ActionButton tone="brand" main icon={Plus} label="Post a manpower gig" onClick={() => setOpen(true)} />
      ) : (
        <div className="border-t border-ink/10 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p
                className="m-eyebrow uppercase text-slate-500 dark:text-ink/60"
                style={{ letterSpacing: '0.2em', fontSize: '11px' }}
              >
                Post a gig
              </p>
              <h3 className="m-display-tight mt-1 text-lg">
                Day-of crew · paid direct
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="rounded-md p-1.5 text-slate-500 dark:text-ink/60 hover:bg-slate-100 dark:hover:bg-ink/[0.06]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>

          <SafeForm action={postManpowerGig} className="mt-4 space-y-4">
            <input type="hidden" name="event_id" value={eventId} />

            <label className="block">
              <span
                className="m-label-mono mb-1 block uppercase text-slate-500 dark:text-ink/60"
                style={{ letterSpacing: '0.2em', fontSize: '11px' }}
              >
                Gig label
              </span>
              <input
                type="text"
                name="gig_label"
                placeholder="8-person setup crew · 6 AM call"
                minLength={4}
                maxLength={200}
                required
                className="w-full rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-sm text-slate-900 dark:text-ink placeholder:text-slate-400 dark:placeholder:text-ink/50 focus:border-slate-500 dark:focus:border-ink/35 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-ink/60">
                A short headline suppliers will see on the gig board.
              </span>
            </label>

            <label className="block">
              <span
                className="m-label-mono mb-1 block uppercase text-slate-500 dark:text-ink/60"
                style={{ letterSpacing: '0.2em', fontSize: '11px' }}
              >
                Cash amount (₱)
              </span>
              <input
                type="number"
                name="cash_amount_php"
                inputMode="numeric"
                required
                placeholder="Amount you will pay the crew"
                min={0}
                step={100}
                className="w-full rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-sm text-slate-900 dark:text-ink placeholder:text-slate-400 dark:placeholder:text-ink/50 focus:border-slate-500 dark:focus:border-ink/35 focus:outline-none"
              />
              <span className="mt-1 block text-xs text-slate-500 dark:text-ink/60">
                You pay this directly to the crew on the day. Setnayan never
                touches the money.
              </span>
            </label>

            <label className="block">
              <span
                className="m-label-mono mb-1 block uppercase text-slate-500 dark:text-ink/60"
                style={{ letterSpacing: '0.2em', fontSize: '11px' }}
              >
                Notes (optional)
              </span>
              <textarea
                name="notes"
                rows={3}
                maxLength={2000}
                placeholder="Venue, call time, parking, what to bring..."
                className="w-full rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-sm text-slate-900 dark:text-ink placeholder:text-slate-400 dark:placeholder:text-ink/50 focus:border-slate-500 dark:focus:border-ink/35 focus:outline-none"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md border border-slate-300 dark:border-ink/20 bg-raised px-3 py-2 text-sm font-medium text-slate-700 dark:text-ink/80 hover:bg-slate-50 dark:hover:bg-ink/[0.06]"
              >
                Cancel
              </button>
              <SubmitButton
                pendingLabel="Posting…"
                className="m-btn inline-flex items-center gap-1.5"
                style={{
                  background: 'var(--m-orange)',
                  color: 'white',
                  padding: '8px 16px',
                  borderRadius: 'var(--m-r-md)',
                  fontSize: '14px',
                  fontWeight: 500,
                }}
              >
                Post gig
              </SubmitButton>
            </div>
          </SafeForm>
        </div>
      )}
    </div>
  );
}
