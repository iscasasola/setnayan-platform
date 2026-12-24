import Link from 'next/link';
import { ArrowLeft, ChevronLeft } from 'lucide-react';
import { ReturnInPlace } from '@/app/_components/chat/chat-back';
import { pageBackLink } from '@/lib/page-home';

/**
 * BackButton — the single shared "back" affordance.
 *
 * WHY: the 2026-06-20 user-flow audit found back navigation drawn ~95 different
 * ways — `ArrowLeft` (×80 files) vs `ChevronLeft` (×15), with gap 1/1.5/2/3,
 * text xs/sm/base, and ink/50–85 all mixed (the classic "same control, designed
 * differently" tell). This standardises on ONE icon, size, spacing, tap target,
 * and tint. Every "Back to X" link should use it.
 *
 * 🧭 IT READS ITS DESTINATION FROM THE MAP (owner 2026-10-28, DECISION_LOG
 * "EVERY PAGE GOES BACK TO THE RIGHT HOME"). Pass the page's own route pattern
 * and its params — `<BackButton route="/dashboard/[eventId]/story" params={{ eventId }} />`
 * — and the href and the label come from `lib/page-home.ts`. Where the map says
 * the page draws no back (a bar tab, a one-time token page, a flow with its own
 * ✕) this renders NOTHING, so a page cannot disagree with the map by accident.
 * `lib/every-back-goes-home.test.ts` holds that every `route=` names the file's
 * own page.
 *
 * @deprecated `href` — the free destination, kept only for callers not yet
 * moved to `route` (the 2026-10-28 swap of the ad-hoc backs is a later PR). The
 * guard still checks an `href` against the map, so it cannot drift either.
 *
 * Href-only by design — the audit found 0 `router.back()` back buttons; every
 * back affordance points at a known destination. Plain <Link>, so it works in
 * server and client components alike. `min-h-[44px]` keeps the tap target ≥44px
 * (mobile). Pass `className` to nudge layout (e.g. drop the default `mb-4`).
 *
 * ↩ `inPlace` (2026-11-12, DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED"): the pill RETURNS IN PLACE the
 * way the chat's ‹ does — when this tab came here from a page of ours, the press is the browser's back, so Discover
 * comes back with its filters and scroll; the `href` is only the cold arrival's fallback. `{ whileAt }` steps back
 * only while the address is still the one the visit arrived at (the host's event page pushes its tabs as history —
 * after a tab, the browser's back would be the previous tab, not Discover).
 */
export function BackButton(
  props:
    | {
        /** This page's route pattern, as on disk: `/dashboard/[eventId]/guests/new`. */
        route: string;
        /** Values for the home's `[params]` (`eventId`, `slug`, …). */
        params?: Readonly<Record<string, string>>;
        href?: never;
        label?: string;
        className?: string;
        /**
         * `chat` — the chat head's ‹ (owner 2026-10-28, the Messenger look): a 44 round chevron in the accent, its
         * label the accessible name, and it RETURNS IN PLACE — when the tab came to the chat from a chat list, ‹ is
         * the browser's back, so the list comes back where it was scrolled (`chat/chat-back.tsx`).
         */
        variant?: 'pill' | 'chat' | 'tool';
        /** Return in place — see the docblock. */
        inPlace?: boolean | { whileAt: string };
      }
    | {
        /** @deprecated pass `route` — see the docblock. */
        href: string;
        route?: never;
        params?: never;
        label?: string;
        className?: string;
        variant?: 'pill' | 'chat' | 'tool';
        /** Return in place — see the docblock. */
        inPlace?: boolean | { whileAt: string };
      },
) {
  const { className = '' } = props;
  let href: string;
  let label: string;
  if (props.route !== undefined) {
    const link = pageBackLink(props.route, props.params);
    if (!link) return null;
    href = link.href;
    label = props.label ?? link.label;
  } else {
    href = props.href;
    label = props.label ?? 'Back';
  }
  if (props.variant === 'tool') {
    // 🧰 A supplier tool page's pinned row (owner-approved redraw v3, 21 Nov 2026 — `supplier_tools_redraw_v3_fable`):
    // on a phone the drawing's `.rb` — a 40 round on the frame's white, an ink ‹, the home named for a screen reader;
    // from 701 the drawing's `.crumb` — "‹ Shop" in the link blue, beside the title. `inPlace` returns in place, as the
    // pill does (final check B18: Your details · Settings · Team now wear this row).
    const tool = (
      <Link
        href={href}
        aria-label={`Back to ${label}`}
        className={`sn-press inline-flex h-11 shrink-0 items-center justify-center text-ink tab:h-auto tab:gap-0.5 tab:text-[14px] tab:font-semibold tab:text-[rgb(var(--color-link))] ${className}`}
        data-tool-back=""
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[rgb(var(--sn-frame-bg))] shadow-[var(--sn-frame-shadow)] tab:h-auto tab:w-auto tab:bg-transparent tab:shadow-none">
          <ChevronLeft aria-hidden className="h-5 w-5 tab:h-4 tab:w-4" strokeWidth={1.8} />
        </span>
        <span aria-hidden className="hidden tab:inline">
          {label}
        </span>
      </Link>
    );
    if (!props.inPlace) return tool;
    return <ReturnInPlace whileAt={typeof props.inPlace === 'object' ? props.inPlace.whileAt : undefined}>{tool}</ReturnInPlace>;
  }
  if (props.variant === 'chat') {
    return (
      <ReturnInPlace>
        <Link
          href={href}
          aria-label={`Back to ${label}`}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-sn-accent hover:bg-ink/5 ${className}`}
          data-chat-back=""
        >
          <ChevronLeft aria-hidden className="h-6 w-6" strokeWidth={2} />
        </Link>
      </ReturnInPlace>
    );
  }
  const pill = (
    <Link
      href={href}
      className={`${/(^|\s)-?mb-/.test(className) ? '' : 'mb-4 '}inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-sm font-medium text-ink/70 transition-colors hover:bg-ink/10 hover:text-ink active:bg-ink/15 ${className}`}
    >
      <ArrowLeft aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
      {label}
    </Link>
  );
  if (!props.inPlace) return pill;
  return <ReturnInPlace whileAt={typeof props.inPlace === 'object' ? props.inPlace.whileAt : undefined}>{pill}</ReturnInPlace>;
}
