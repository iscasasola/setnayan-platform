'use client';

import { useState, useTransition } from 'react';
import { checklistProgress, savingTicks, type ChecklistItem, type ChecklistKey } from '@/lib/guest-checklist';
import { formatCount } from '@/lib/format-number';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { PASS_ANCHOR } from '@/lib/arrival-action';

/**
 * "YOUR CHECKLIST" — the last 30 days (owner 2026-09-26: *"something
 * interactive they can mark checked if those are ready"*).
 *
 * Each item is a tick; "3 of 5 ready" → "You're all set ✓". A tick is a
 * FUNCTION, so it is still and instant: the box changes the moment it is
 * tapped and the save runs behind it. A save that fails puts the box back and
 * SAYS so — a tick that silently did not stick would read, next visit, like the
 * guest mis-remembering.
 *
 * 🔑 THE SAVE IS THE GUEST'S OWN REPLY ACTION (`submitRsvp`, its checklist
 * branch — +0 server actions), bound on the server to THIS guest on THIS event;
 * the ticks live on the guest (`guest_checklist_ticks`), not on the device, and
 * the couple never sees them.
 */
export function GuestChecklist({
  items,
  initialTicks,
  save,
  daysLeft,
  dateLabel,
  readFailed = false,
  eve = false,
  hasTicket = false,
}: {
  items: ChecklistItem[];
  initialTicks: ChecklistKey[];
  save: (formData: FormData) => Promise<void>;
  daysLeft: number | null;
  dateLabel: string | null;
  readFailed?: boolean;
  /** 🌙 The day before (`daysToGo` → `tomorrow`): one quiet line about tomorrow under the list (owner 2026-12-07, C1). */
  eve?: boolean;
  /** The guest has a ticket (`passCard === 'pass'`): "Open my ticket" goes to it (`#site-pass`, on Me). */
  hasTicket?: boolean;
}) {
  const [ticks, setTicks] = useState<ChecklistKey[]>(initialTicks);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();
  const { ready, total, allSet } = checklistProgress(items, ticks);

  function toggle(key: ChecklistKey, to?: boolean) {
    const done = to ?? !ticks.includes(key);
    if (done === ticks.includes(key)) return;
    const before = ticks;
    setTicks(done ? [...ticks, key] : ticks.filter((k) => k !== key));
    setFailed(false);
    startTransition(async () => {
      const fd = new FormData();
      fd.set('checklist_item', key);
      fd.set('checklist_done', done ? '1' : '0');
      try {
        await save(fd);
      } catch {
        setTicks(before);
        setFailed(true);
      }
    });
  }

  return (
    <section id="your-checklist" aria-labelledby="your-checklist-title" className="mx-auto max-w-md scroll-mt-6 space-y-4">
      {daysLeft != null && dateLabel ? (
        <p className="flex items-baseline gap-3">
          <span className="font-serif text-5xl leading-none text-ink">{daysLeft}</span>
          <span className="font-serif text-lg leading-tight text-ink/70">
            {daysLeft === 1 ? 'day to' : 'days to'}
            <br />
            {dateLabel}
          </span>
        </p>
      ) : null}
      <h2 id="your-checklist-title" className="flex flex-wrap items-baseline gap-x-3 font-serif text-2xl text-ink">
        Your checklist
        <span className="text-sm font-medium text-ink/70" aria-live="polite">
          {allSet ? 'You’re all set ✓' : `${formatCount(ready)} of ${formatCount(total)} ready`}
        </span>
      </h2>
      {readFailed ? (
        <p role="status" className="text-xs text-ink/70">
          We could not load your ticks just now — what you tick still saves.
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className="text-sm text-terracotta-700">
          That tick did not save — please tap it again.
        </p>
      ) : null}
      <ul className="divide-y divide-ink/10">
        {items.map((item) => {
          const done = ticks.includes(item.key);
          return (
            <li key={item.key} className="flex items-start gap-4 py-3" data-checklist-item={item.key}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                aria-label={item.title}
                onClick={() => toggle(item.key)}
                /* 👆 A 44 px PRESS AROUND A 28 px BOX (the Hub button walk, 2026-10-21): the button was the 28 px box
                   itself, and the global `button { min-height: 44px }` stretched it into a 28 × 44 bar. The button is
                   now the thumb-sized target, its −8 px margin keeping the row's layout where the box always sat; the
                   box is the span inside, drawn exactly as before. */
                className="-m-2 mt-[-0.375rem] flex h-11 w-11 shrink-0 items-center justify-center"
              >
                <span
                  aria-hidden
                  className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                    done ? 'border-ink bg-ink text-cream' : 'border-ink/30 bg-transparent text-transparent'
                  }`}
                >
                  <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3.5 8.5l3 3 6-7" />
                  </svg>
                </span>
              </button>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-lg leading-snug text-ink">{item.title}</span>
                {item.sub || item.link ? (
                  <span className="mt-0.5 block text-sm text-ink/70">
                    {item.sub}
                    {item.sub && item.link ? ' · ' : null}
                    {item.link?.download ? (
                      <SaveFileLink
                        href={item.link.href}
                        filename="setnayan-guest-pass.png"
                        className="font-medium text-ink underline underline-offset-4"
                        /* ☑ The save that landed ticks its row (B9): one state, said once — by the tick. */
                        onSaved={savingTicks(item) ? () => toggle(item.key, true) : undefined}
                      >
                        {item.link.label}
                      </SaveFileLink>
                    ) : item.link ? (
                      <a
                        href={item.link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-ink underline underline-offset-4"
                      >
                        {item.link.label}
                      </a>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      {/* 🌙 TOMORROW, HERE (owner 2026-12-07, C1 — "one quiet line"): on the eve the guest learns the page turns into
          their guide for the day. Words only, plus one quiet link to the ticket; never a second main button. */}
      {eve ? (
        <div data-checklist-eve="" className="space-y-1 border-t border-ink/10 pt-4">
          <p className="font-serif text-lg leading-snug text-ink">{EVE_WORDS.title}</p>
          <p className="text-sm text-ink/70">{EVE_WORDS.line}</p>
          {hasTicket ? (
            <a
              href={`#${PASS_ANCHOR}`}
              className="inline-flex min-h-[44px] items-center text-sm font-medium text-ink underline underline-offset-4"
            >
              {EVE_WORDS.link}
            </a>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** 🌙 The eve's words (owner 2026-12-07, drawing C1). "Your stubs" joins the list once the claim stubs are live. */
export const EVE_WORDS = {
  title: 'Tomorrow, here',
  line: 'Bukas, this page becomes your guide for the day: your ticket, your seat and what is on now.',
  link: 'Open my ticket',
} as const;
