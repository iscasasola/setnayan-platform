import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  CalendarX,
  ClipboardList,
  Check,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  Bell,
  ImagePlus,
  MessageSquare,
  ScanLine,
  Settings,
  Star,
  Store,
  Tag,
  Trash2,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ActionButton } from '@/components/action-button';
import { todayTitle } from '@/lib/supplier-today-v2';
import { shortDay, type SupplierNextTarget, type TodayRowIcon } from '@/lib/supplier-today';
import { feePayHref } from '@/lib/vendor-booking-fees';
import { customerLandingHref } from '@/app/vendor-dashboard/customers/anchors';
import { routes } from '@/lib/routes';
import { customerCardHref, supplierChatHref } from '@/lib/upcoming-schedule-door';
import { fromToday } from '@/lib/picked-client-close';

/**
 * Where a Next button (or an Also-waiting door) goes. Written as `href:`
 * literals ON PURPOSE — the port-controls scan (`scripts/port-controls.mjs`)
 * only sees an `href` followed by a literal, which is why the host's `nextHref`
 * is shaped the same way.
 *
 * The three Customers-hub doors (quote · contract · payday) are the exception:
 * they come from the anchors module so each lands ON its own fold, opened and in
 * view — never the bare stub that reloads the roster.
 */
export function nextHref(t: SupplierNextTarget): string {
  switch (t.to) {
    case 'thread': {
      // A `thread` target names no event (lib/supplier-today.ts), so this is the full-screen thread on purpose.
      return supplierChatHref(null, t.threadId);
    }
    case 'card': {
      // THE ONE BUILD integration: every door into a client is built by ONE function (`customerCardHref`).
      // ✕ on the card comes back HERE, not to the Clients list (EB-290): the door says it came from Today.
      const href = fromToday(customerCardHref(t.eventId, t.tab));
      return href;
    }
    case 'review': {
      const href = `/vendor-dashboard/website#reply_${t.reviewId}`;
      return href;
    }
    case 'proposals': {
      const href = customerLandingHref('proposals');
      return href;
    }
    case 'contracts': {
      const href = customerLandingHref('contracts');
      return href;
    }
    case 'event-hub': {
      const href = '/vendor-dashboard/on-the-day';
      return href;
    }
    case 'fee':
      return feePayHref(t);
    case 'payday': {
      const href = customerLandingHref('payday');
      return href;
    }
    case 'customers': {
      const href = '/vendor-dashboard/customers';
      return href;
    }
    case 'dates': {
      // "See the month" — Customers › Dates (S-PR3), the month and its days.
      const href = routes.vendorDashboard.customers({ seg: 'dates' });
      return href;
    }
    case 'day': {
      const href = `/vendor-dashboard/customers?seg=dates&day=${t.date}`;
      return href;
    }
    case 'today': {
      // The answers given on this page sit under "Also waiting" (the id is the
      // one every older link already names).
      const href = '/vendor-dashboard#whats-new';
      return href;
    }
    case 'given':
      return t.href;
  }
}

/* ── 🔵 THE ROW'S ROUND ICON (prototype `.row .ico`: a 36 px circle on the soft gold wash, the icon in ink) ─────── */
const ROW_ICONS: Record<TodayRowIcon, LucideIcon> = {
  // 🗂 An event this supplier runs as the hosts' coordinator (owner 2026-10-28) — the Events tab's own glyph.
  run: ClipboardList,
  chat: MessageSquare,
  calendar: CalendarDays,
  calx: CalendarX,
  peso: Wallet,
  clock: Clock,
  file: FileText,
  star: Star,
  help: HelpCircle,
  shop: Store,
  chart: BarChart3,
  scan: ScanLine,
  people: Users,
  check: Check,
  remove: Trash2,
  gear: Settings,
  image: ImagePlus,
  bell: Bell,
  tag: Tag,
};

/** A list row's mark — decorative (the row's words name it), so hidden from the reader. */
export function RowIcon({ name }: { name: TodayRowIcon }) {
  const I = ROW_ICONS[name];
  return (
    <span
      aria-hidden
      data-row-icon={name}
      className="grid h-9 w-9 flex-none place-items-center rounded-full text-ink"
      style={{ background: 'color-mix(in srgb, rgb(var(--color-gild)) 16%, transparent)' }}
    >
      <I className="h-[18px] w-[18px]" strokeWidth={1.8} />
    </span>
  );
}

/*
  🏷 A STATE ON A ROW ("Live" · "2 d") is the shared `Badge` (`chips.tsx`, kind 11): soft fill, no border, its
  word always (owner 2026-10-12, look call 7). This file draws no pill of its own.

  ➜ The small mark that says "you can tap this" — a row's arrow, a list's door, the mark under a number — is the
  app's accent (`text-sn-accent`), never grey (INTERACTION_RULES § 9, owner 2026-10-08 on a grey arrow:
  *"teracota?"*; 2026-10-12 look call 8: lists are hairline rows with a terracotta arrow).
*/

/** The small capitals over a list, with one optional door on the right. */
export function TodayEyebrow({ children, door }: { children: ReactNode; door?: { label: string; href: string } }) {
  return (
    <p className="home-k2 flex items-center gap-2">
      {children}
      {door ? (
        <Link href={door.href} className="ml-auto inline-flex min-h-11 items-center gap-0.5 text-[12.5px] font-medium normal-case tracking-normal text-sn-accent">
          {door.label}
          <ChevronRight aria-hidden className="h-3.5 w-3.5 text-sn-accent" strokeWidth={2} />
        </Link>
      ) : null}
    </p>
  );
}

const LINE_TONE: Record<'warn' | 'danger', string> = {
  warn: 'rgb(var(--color-warn))',
  danger: 'rgb(var(--color-danger))',
};

/** One hairline row — (its round icon) · label · one line · (a pill) · the chevron. No box. */
export function TodayRow({ href, label, line, pill, lineTone, marker, rowIcon, attrs }: {
  href: string;
  label: string;
  line: string | null;
  pill?: ReactNode;
  lineTone?: 'warn' | 'danger' | null;
  marker?: string;
  rowIcon?: TodayRowIcon;
  /** Data hooks for the page's own narrowing (Needs you today's search + Show: `data-today-need`, `…-kind`). */
  attrs?: Record<`data-${string}`, string>;
}) {
  return (
    <Link href={href} className={`home-row min-h-11${rowIcon ? ' !grid-cols-[36px_minmax(0,1fr)_auto]' : ''}`} {...(marker ? { 'data-today-row': marker } : {})} {...attrs}>
      {rowIcon ? <RowIcon name={rowIcon} /> : null}
      <span className="min-w-0">
        {/* 📱 A long job name takes a second line, never "…" (360 px: "Get an alert for every new inqui…", 23 Dec 2026). */}
        <span className="home-t line-clamp-2 text-[15px] leading-tight text-ink">{label}</span>
        {line ? (
          <span className="block truncate text-[13px] text-[color:var(--m-slate-2)]" style={lineTone ? { color: LINE_TONE[lineTone] } : undefined}>
            {line}
          </span>
        ) : null}
      </span>
      <span className="flex items-center gap-2">
        {pill}
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={2} />
      </span>
    </Link>
  );
}

/** A row that only SAYS something (no door) — a fact before Agree: "Hall A is booked that day · Taken". */
export function TodayNoteRow({ label, line, pill, rowIcon, marker }: {
  label: string;
  line: string | null;
  pill?: ReactNode;
  rowIcon: TodayRowIcon;
  marker?: string;
}) {
  return (
    <div role="note" className="home-row min-h-11 !grid-cols-[36px_minmax(0,1fr)_auto]" {...(marker ? { 'data-today-note': marker } : {})}>
      <RowIcon name={rowIcon} />
      <span className="min-w-0">
        <span className="home-t block text-[15px] leading-tight text-ink">{label}</span>
        {line ? <span className="block text-[13px] text-[color:var(--m-slate-2)]">{line}</span> : null}
      </span>
      <span className="flex items-center gap-2">{pill}</span>
    </div>
  );
}

/**
 * ✓ A DONE ROW — grey, a check in a grey circle, and it STAYS in the list (owner 1 Dec 2026: "Just gray it out. Don't
 * hide it."; drawing frames today-work · today-done). No door: the job is done.
 */
export function TodayDoneRow({ label, line, marker }: { label: string; line: string; marker?: string }) {
  return (
    <div role="note" className="home-row min-h-11 !grid-cols-[36px_minmax(0,1fr)] border-t border-ink/10 first:border-t-0" data-today-done-row={marker ?? ''}>
      <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-ink/[0.05] text-ink/35">
        <Check className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </span>
      <span className="min-w-0">
        <span className="block text-sn-lg leading-tight text-ink/40">{label}</span>
        <span className="block text-sn-md text-ink/40">{line}</span>
      </span>
    </div>
  );
}

/** The status line after an answer — the shipped sentence, and its door when it asks for one (fee held → Pay). */
export type TodayOutcome = { text: string; tone: 'ok' | 'note' | 'bad'; door?: { label: string; href: string } | null };

export type SupplierTodayFirstScreenProps = {
  /** "5 things to do" · "You're done for today" · "Today" (`todayTitle`). */
  title: string;
  /** `YYYY-MM-DD` in Manila — drawn as "Tue 1 Dec" over the title. */
  todayIso: string;
  /** 📋 The one list's rows (`TodayV2Needs`, built by `buildTodayV2`). */
  rows: ReactNode;
  /** The outcome of an answer given elsewhere that redirected here (a booking ask · a date change · a payment). */
  outcome?: TodayOutcome | null;
};

/**
 * 📱 THE SUPPLIER'S TODAY — FIVE TABS (owner 1 Dec 2026; corpus `prototypes/supplier_five_tabs_2026-12-01`, frames
 * today-work · today-new · today-done · today-fail; brief `SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 4.1):
 *
 *   the date · the day's sentence ("5 things to do" / "You're done for today") on one line · ONE list in one frame.
 *
 * Nothing else. Each thing that used to sit here has one home now: the cover's ⚙ and the stats → Shop › Settings and
 * Shop › Business; the Next badge → Shop › Badges; Next events, Coming up and Events you run → Clients; the Shop row →
 * the Shop tab; the welcome and the six setup folds → setup ROWS of this list. A failed read never reads as success.
 * 🔒 app/vendor-dashboard/_components/today-is-one-list.test.ts
 */
export function SupplierTodayFirstScreen({ title, todayIso, rows, outcome = null }: SupplierTodayFirstScreenProps) {
  return (
    <section data-today-first-screen aria-label="Today" className="mx-auto flex w-full max-w-xl flex-col">
      {/* The date · the day's one sentence ("5 things to do") on ONE line — no title row (owner 11 Dec 2026, his 21 Aug
          rule: *"they take up a row with no function"*). The page's h1 stays, screen-reader-only. */}
      <PageMasthead title="Today" />
      <p className="text-sn-base text-[color:var(--m-slate-2)]" data-today-date="">
        {shortDay(todayIso)}
        {/* A line above that asks for something (a notice, a day that is not held) comes after the page is drawn: while one
            stands there, the day is not said to be done. */}
        <span className={title === todayTitle(0, true) ? "[:root:has([data-notice-slot='top'],[data-today-asks])_&]:hidden" : undefined}>
          {' · '}
          <span className="font-semibold text-ink" data-today-title="">{title}</span>
        </span>
      </p>
      {/* THE ANSWER'S STATUS LINE — the whole sentence of an answer that redirected here, with the door it asks for. */}
      {outcome ? (
        <div
          role="status"
          data-supplier-outcome={outcome.tone}
          className={`mt-2 flex items-center gap-3 py-2.5 text-sn-base leading-snug ${outcome.tone === 'bad' ? 'text-[rgb(var(--color-danger))]' : 'text-ink'}`}
        >
          <span className="min-w-0 flex-1">{outcome.text}</span>
          {outcome.door ? (
            <ActionButton tone="neutral" icon={<Wallet aria-hidden="true" strokeWidth={1.9} />} label={outcome.door.label} href={outcome.door.href} className="min-h-11 shrink-0" />
          ) : null}
        </div>
      ) : null}
      {/* 📋 THE ONE LIST, in one frame (drawing `.list`). `#whats-new` is the id every older link already names. */}
      <div className="sn-frame mt-3 px-4 [&>*:first-child]:border-t-0" data-today-needs="" data-today-needs-rows="" data-tour="today-needs" id="whats-new">
        {rows}
      </div>
    </section>
  );
}
