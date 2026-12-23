import { giftIsMoneyDance, type EventWords } from '../_lib/event-words';
import { wishDoorLine } from '@/lib/wish-list-guest';
import Link from 'next/link';
import { ArrowRight, Gift, Heart, Radio } from 'lucide-react';
import { watchLiveOccasion } from '@/lib/watch-live-occasion';

/**
 * GuestDoorwayStrip — the E-Gifts door (where Welcome does not already carry
 * it), the one sentence about the broadcast, and — on The Day's Welcome only —
 * "Walk the room in 3D", ON THE PAGE EVERY GUEST ALREADY HAS.
 *
 * 🪑 THE 3D ROOM IS ONE QUIET LINE, NOT A CARD (owner 2026-10-03, on the live
 * hub: "too many buttons. too much going on"; placement owner 2026-10-04,
 * DECISION_LOG "STORY-TAB PLACEMENT CORRECTED AND APPROVED": *"Walk the room in
 * 3D" on Welcome on the day*). The "Everything else" sheet that carried it is
 * gone; this line is its one place. The caller hands it in only on The Day.
 *
 * ── WHAT WAS WRONG ──────────────────────────────────────────────────────────
 * The 3D walk-through of the reception and the money-gift page both got cards
 * on the day-of hub. But the hub's own link surfaces only once the wedding is
 * LIVE or OVER, so the 3D card — whose copy reads "Look around the reception
 * before you arrive" — could not be reached until after arriving. And nothing
 * anywhere said a livestream was planned until the stream had already started,
 * which is precisely too late for the person it exists for.
 *
 * ── WHY CARDS AND NOT TABS ──────────────────────────────────────────────────
 * The bottom bar is a BUDGETED five slots and the pre-day shape is already
 * full — Home · Details · Story · Camera · Me. A sixth tab is not a small
 * addition but a redesign of an owner-locked shape, and a tab that appears
 * only when the bar happens to have room teaches people the bar is unreliable,
 * which is the exact failure `_lib/site-nav.ts` exists to prevent. Cards cost
 * the bar nothing and can be drawn or withheld per-viewer without the shape
 * moving under anyone.
 *
 * ── WHY ONE MOUNT ABOVE THE IDENTITY FORK ───────────────────────────────────
 * A relative watching from abroad usually opens a SHARED link and has no guest
 * cookie, so they render through the anonymous tree; the invited cousin
 * renders through the guest tree. The same three things belong to both, and
 * gating inside one tree would hide them from half the people who need them.
 * Same reasoning, same mount point as `VendorDoorway`.
 *
 * ── EVERY DECISION IS MADE ELSEWHERE ────────────────────────────────────────
 * This component draws what it is handed and settles nothing. `pabuya` is
 * `resolveGuestDoorways` output — `null` means the page behind the card would
 * have turned this viewer away, so there is no card. `broadcast` is
 * `showBroadcastNotice`. Rulings regress; layout does not.
 */
export function GuestDoorwayStrip({
  pabuya,
  venueWalk = null,
  broadcast,
  dateLabel,
  words,
  tabAttrs = {},
  wishes = 0,
  everyone = null,
}: {
  /** 👥 "Everyone who will be there" (`routes.guest.everyone`) — on The Day, for a guest only (day template, owner
   *  8 Dec 2026: nothing linked to the page before). Null: no line. */
  everyone?: string | null;
  /** The event type's own words. */
  words: EventWords;
  /** 📱 Which tab of a tabbed page these doors are on (`site-body.tsx`
   *  `pageTabs.attrs`) — `data-hub-tab`, and `hidden` off that tab. Empty on a
   *  page that is one scroll. */
  tabAttrs?: { 'data-hub-tab'?: string; hidden?: boolean };
  /** `/[slug]/pabuya`, or null → do not draw. */
  pabuya: string | null;
  /** 🎁 Open wishes behind the gift door (`resolveGuestDoorways(...).wishes`) — 0: the door says nothing of a list. */
  wishes?: number;
  /** `/[slug]/venue` — `resolveGuestDoorways(...).venueWalk` on The Day, null
   *  on every other stage or when the seat rule keeps the room shut. */
  venueWalk?: string | null;
  /** Draw the "we'll be streaming" notice? */
  broadcast: boolean;
  /** Pre-formatted event date for the broadcast notice, when the page has one. */
  dateLabel?: string | null;
}) {
  if (!pabuya && !broadcast && !venueWalk && !everyone) return null;

  return (
    <aside
      {...tabAttrs}
      className="mx-auto mt-6 w-full max-w-3xl space-y-3 px-4"
      aria-label="More for guests"
    >
      {pabuya ? <GiftDoorCard href={pabuya} words={words} wishes={wishes} /> : null}

      {venueWalk ? (
        /* A quiet line, not a card — one main action per page (#6308). */
        <p className="text-center" data-venue-walk="">
          <Link
            href={venueWalk}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] text-ink underline-offset-4 hover:underline"
          >
            Walk the room in 3D
            <span aria-hidden>→</span>
          </Link>
        </p>
      ) : null}

      {everyone ? (
        /* The same quiet line as the 3D room — a door, not a card. */
        <p className="text-center" data-everyone-door="">
          <Link
            href={everyone}
            className="inline-flex min-h-11 items-center gap-1.5 text-sn-lg text-ink underline-offset-4 hover:underline"
          >
            Everyone who will be there
            <span aria-hidden>→</span>
          </Link>
        </p>
      ) : null}

      {broadcast ? (
        /* NOT A LINK, ON PURPOSE. A broadcast URL saved weeks ahead cannot be
           known to be open yet, and we have no way to ask (see the note over
           `showBroadcastNotice`). The only promise made here is about the page
           the reader already has open, which is the one promise that cannot
           dead-end. */
        <div className="flex items-start gap-3 rounded-2xl border border-ink/10 bg-cream px-4 py-3.5">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-terracotta/10 text-terracotta">
            <Radio aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-xs font-bold uppercase tracking-[0.14em] text-terracotta">
              Watching from afar
            </span>
            <span className="mt-0.5 block text-sm text-ink/75">
              This {watchLiveOccasion(words.occasion)} will be streamed live
              {dateLabel ? <> on {dateLabel}</> : null}. Come back to this page
              on the day — the player appears right here, so there is nothing to
              install and nothing to open yet.
            </span>
          </span>
        </div>
      ) : null}
    </aside>
  );
}

/**
 * The E-Gifts door — one card, drawn here at the foot of a page that does not carry E-Gifts itself. On the Welcome
 * page E-Gifts is the content, not this door (owner 2026-10-14) — the door stands there only when that content could
 * not be read, so a guest is never shown nothing where a gift page is.
 */
export function GiftDoorCard({ href, words, wishes = 0 }: { href: string; words: EventWords; wishes?: number }) {
  return (
    <DoorCard
      href={href}
      /* 🎁 The door says what is new behind it (owner 2026-10-08, wish list frame 12): one line
         while a wish is still open. Not on a solemn page — "things they'd love" is a
         celebration's sentence, and no quiet one has been written. */
      extra={words.solemn ? null : wishDoorLine(wishes)}
      icon={words.solemn ? <Heart aria-hidden className="h-4 w-4" strokeWidth={1.75} /> : <Gift aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
      title="E-Gifts"
      detail={giftDoorLine(words)}
    />
  );
}

/** E-Gifts' one sentence — the door's, and the line under E-Gifts on the Welcome page. */
export function giftDoorLine(words: EventWords): string {
  // 💃 The money dance is a WEDDING tradition (2026-09-30) — a debut's or
  // a graduation's guest read it on this card. giftIsMoneyDance decides;
  // every other celebratory type gets the plain line; the wake keeps its own.
  return words.solemn
    ? `A gift of sympathy — straight to ${words.theOrganizer}.`
    : giftIsMoneyDance(words)
      ? `The digital money dance — straight to ${words.theOrganizer}.`
      : `Send E-Gifts straight to ${words.theOrganizer}.`;
}

/**
 * 🏠 E-GIFTS ON THE WELCOME PAGE (owner 2026-09-30: *"also E-Gifts should
 * already show"*; 2026-10-14: *"the e-gifts is only a button that opens the rest
 * of egift. can't we just have it there instead of a button?"*). Under its own
 * eyebrow, the E-Gifts CONTENT itself — `children`, the gift page's own body
 * (`WelcomeGiftsContent` → `GiftPageBody`, from the one reader `loadGiftPage`).
 *
 * `href` is `resolveGuestDoorways(...).pabuya` — the caller draws this block only
 * when it is non-null (the page behind it would let this viewer in), so null
 * means no block, never an empty one. With no `children` (the content could not
 * be read) the door stands in its place: a guest is never shown nothing where a
 * gift page is.
 */
export function WelcomeGifts({
  href,
  words,
  look = null,
  wishes = 0,
  children = null,
}: {
  href: string;
  words: EventWords;
  look?: string | null;
  /** 🎁 Open wishes on the couple's wish list — the door's one extra line, when the door is what stands. */
  wishes?: number;
  /** The E-Gifts content (`WelcomeGiftsContent`) — absent: the door. */
  children?: React.ReactNode;
}) {
  return (
    /* 🎨 Its own style when the couple picked one (`lib/scene-styles-parts.ts`) — absent, as shipped. */
    <section className="space-y-3" data-welcome-gifts="" {...(look ? { 'data-part-look': look } : {})}>
      <p className="pahina-eyebrow">
        <span>E-Gifts</span>
      </p>
      {children ?? <GiftDoorCard href={href} words={words} wishes={wishes} />}
    </section>
  );
}

/** One door. A real link, because the page behind it has already said yes. */
function DoorCard({
  href,
  icon,
  title,
  detail,
  extra = null,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  detail: string;
  /** One more line under the detail, in the event's main colour — null draws nothing. */
  extra?: string | null;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-2xl border border-ink/10 bg-cream px-4 py-3.5 transition-colors hover:border-terracotta"
      data-gift-door=""
    >
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-terracotta/10 text-terracotta">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{title}</span>
        <span className="mt-0.5 block text-sm text-ink/70">{detail}</span>
        {extra ? (
          <span data-door-extra="" className="mt-0.5 block text-[13px] font-semibold text-mulberry">
            {extra}
          </span>
        ) : null}
      </span>
      <ArrowRight
        aria-hidden
        className="h-4 w-4 shrink-0 text-ink/70 transition-transform group-hover:translate-x-0.5"
        strokeWidth={2}
      />
    </Link>
  );
}
