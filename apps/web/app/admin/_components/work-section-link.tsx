'use client';

/**
 * work-section-link.tsx — 🎯 THE SLA PILL LANDS ON ITS QUEUES (owner 5 Dec 2026, drawing "Taps to where you are" § 2).
 *
 * The top bar's "N overdue" pill linked to `/admin/work` — on Work itself that redrew the same page at its top, the late
 * queues still below the fold, and Admin › Problems logged it as "tapped again and again". Now each pill names its own
 * section of the feed (`queues-triage-feed.tsx`): N overdue → "Needs attention now" · N due soon → the waiting list ·
 * "Queue counts unavailable" → the "couldn't be read" alert.
 *   · ON /admin/work: no navigation — the page moves to the section (Move, instant under reduced motion), focus goes to
 *     its heading, and a 2 px ink outline fades over one Sheen (`[data-arrived]`, globals.css).
 *   · FROM ANY OTHER admin page: a plain link to `/admin/work#<section>`; `WorkSectionArrival` (mounted by the feed)
 *     gives the same landing once the page is drawn.
 * Same words, same place, no filter. 🔒 app/admin/the-sla-pill-lands-on-its-queues.test.ts
 */
import './work-section.css';
import Link from 'next/link';
import { useEffect, type ComponentProps } from 'react';
import { SHEEN_MS } from '@/lib/motion-table';
import { WORK_PATH, WORK_SECTIONS, type WorkSection } from '@/lib/admin/work-sections';

const IDS = new Set<string>(Object.values(WORK_SECTIONS));

/** Move to a section of Work, focus its heading, ring it once. False when the section is not on this page. */
export function arriveAtWorkSection(id: string): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  const heading = el.querySelector<HTMLElement>('[data-section-heading]') ?? el;
  heading.focus({ preventScroll: true });
  el.removeAttribute('data-arrived');
  void el.offsetWidth; // restart the ring on a second tap
  el.setAttribute('data-arrived', '');
  window.setTimeout(() => el.removeAttribute('data-arrived'), SHEEN_MS);
  return true;
}

export function WorkSectionLink({
  section,
  ...rest
}: Omit<ComponentProps<typeof Link>, 'href'> & { section: WorkSection }) {
  return (
    <Link
      {...rest}
      href={`${WORK_PATH}#${section}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        if (window.location.pathname !== WORK_PATH) return; // another admin page: open Work at the section
        if (arriveAtWorkSection(section)) e.preventDefault();
      }}
    />
  );
}

/** Mounted by the feed: a page opened at `/admin/work#<section>` lands with the same ring. */
export function WorkSectionArrival() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!IDS.has(id)) return;
    const frame = requestAnimationFrame(() => arriveAtWorkSection(id));
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
