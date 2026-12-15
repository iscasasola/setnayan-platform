'use client';

import { useId, useState, useTransition } from 'react';
import Link from 'next/link';
import { Bookmark, Check, ChevronRight } from 'lucide-react';
import { planningRowAction } from '@/app/dashboard/[eventId]/checklist-actions';
import { Sheet } from '@/app/_components/sheet';
import { useToast } from '@/app/_components/toast/toast-provider';
import { actionButtonClass } from '@/components/action-button-class';
import { planningTodoHref } from '@/lib/checklist-anchor';
import { eventTypeWord } from '@/lib/event-vocabulary';

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

export type SaveEvent = { id: string; name: string; type: string };

/**
 * 🔖 SAVE TO MY EVENT (Articles Stage 5b; drawing 5 Dec 2026, screens 28 · 29). From a post or a reply, one tap saves
 * it as a task on the event's Checklist (Planning › To do), carrying the way back to the post. Several events: pick
 * one first. Then "Saved to Checklist" with Done and Open Checklist.
 *
 * 🔑 NO NEW SERVER ACTION. The plan's one writer, `planningRowAction` (`op=save-task`), adds the row to
 * `event_checklist_items` through the host's own session (RLS: the event's couple seat; a limited helper is refused);
 * `source_href` holds the way back and the database accepts only an /articles/ address (migration 20271383194147).
 */
export function SaveToEvent({
  events,
  href,
  text,
  postTitle,
  worded = false,
}: {
  /** The events this person hosts; null = the read was refused. */
  events: SaveEvent[] | null;
  /** The way back: `/articles/<slug>` or `/articles/<slug>#reply-<id>`. */
  href: string;
  /** What becomes the task: the reply's words, or the post's title. */
  text: string;
  postTitle: string;
  /** The post's own button says "Save"; a reply's is the icon alone. */
  worded?: boolean;
}) {
  const toast = useToast();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [eventId, setEventId] = useState<string | null>(events?.[0]?.id ?? null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const event = events?.find((e) => e.id === eventId) ?? null;
  const title = text.replace(/\s+/g, ' ').trim().slice(0, 200) || postTitle.slice(0, 200);

  function save() {
    if (!event) return;
    start(async () => {
      const form = new FormData();
      form.set('op', 'save-task');
      form.set('event_id', event.id);
      form.set('title', title);
      form.set('source_href', href);
      const res = await planningRowAction(form).catch(() => ({ ok: false as const, error: 'That didn’t save. Try again.' }));
      if (!res.ok) return toast.error(res.error);
      setSaved(event.id);
    });
  }

  function close() {
    setOpen(false);
    setSaved(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={worded ? undefined : 'Save to my event'}
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-medium hover:bg-ink/[0.06] hover:text-ink"
      >
        <Bookmark aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        {worded ? 'Save' : null}
      </button>

      <Sheet open={open} onClose={close} labelledById={titleId} rise>
        <div className="px-4 pb-5 pt-1">
          {saved && event ? (
            <div className="text-center" data-saved>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-terracotta/10 text-sn-accent">
                <Check aria-hidden className="h-6 w-6" strokeWidth={2} />
              </span>
              <h2 id={titleId} className="mt-3 text-sn-2xl font-semibold text-ink">
                Saved to Checklist
              </h2>
              <p className="mt-1 text-sn-lg text-ink/70">{event.name} › Checklist</p>
              <div className="sn-tile mt-4 p-3 text-left">
                <p className="text-sn-lg font-semibold text-ink">{title}</p>
                <p className="mt-1 text-sn-md text-ink/70">From Articles · “{postTitle}” · tap there to come back to this post</p>
              </div>
              <div className="mt-4 flex flex-col items-stretch gap-2">
                <button type="button" onClick={close} className={actionButtonClass('brand', { main: true })}>
                  Done
                </button>
                <Link href={planningTodoHref(event.id)} className={actionButtonClass('neutral', { quiet: true })}>
                  Open Checklist
                </Link>
              </div>
            </div>
          ) : (
            <>
              <h2 id={titleId} className="pr-12 text-sn-2xl font-semibold text-ink">
                Save to my event
              </h2>
              {events === null ? (
                <p role="alert" className="mt-3 text-sn-lg text-danger">
                  Couldn’t read your events just now. Close this and try again.
                </p>
              ) : (
                <>
                  {events.length > 1 ? (
                    <>
                      <p className="mt-3 text-sn-md font-medium text-ink/70">Which event</p>
                      <ul className="[&>li+li]:border-t [&>li+li]:border-ink/10" role="listbox" aria-label="Which event">
                        {events.map((e) => (
                          <li key={e.id}>
                            <button
                              type="button"
                              role="option"
                              aria-selected={e.id === eventId}
                              onClick={() => setEventId(e.id)}
                              className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
                            >
                              <span className={`flex-1 text-sn-xl font-semibold ${e.id === eventId ? 'text-sn-accent' : 'text-ink'}`}>
                                {e.name}
                                {e.type ? ` · ${cap(eventTypeWord(e.type))}` : ''}
                              </span>
                              {e.id === eventId ? <Check aria-hidden className="h-5 w-5 text-sn-accent" strokeWidth={2} /> : null}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                  <p className="mt-3 text-sn-md font-medium text-ink/70">Save it as</p>
                  <button
                    type="button"
                    onClick={save}
                    disabled={pending || !event}
                    className="flex min-h-14 w-full items-center gap-3 border-t border-ink/10 py-3 text-left disabled:opacity-60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sn-xl font-semibold text-ink">Checklist</span>
                      <span className="block text-sn-lg text-ink/70">A thing to do</span>
                    </span>
                    <ChevronRight aria-hidden className="h-5 w-5 text-ink/60" strokeWidth={2} />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}
