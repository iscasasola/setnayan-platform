import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRight, Plus, Users } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import type { SwitcherData } from '@/app/_components/account-switcher/get-switcher-data';
import { MEMORIES_HOME, peopleHomeHref } from '@/lib/home-segments';
import { HOME_GEAR_HANDLE_HREF } from '@/lib/home-gear';
import type { HomeHandle } from '@/lib/home-profile.server';
import { stanceLabel } from '@/lib/event-board';
import { formatCount } from '@/lib/format-number';
import type {
  UnihomeEventCard,
  UnihomeEvents,
  UnihomeMemories,
  UnihomePeople,
  UnihomeShop,
  YoursNeedYou,
  YoursShow,
  YoursSort,
} from '@/lib/unihome';
import { EventScene } from './event-scene';
import { EventCardMenu } from './event-card-menu';
import { YoursList } from './yours-list';
import { HomeGearSheet } from './home-gear-sheet';
import u from './unihome.module.css';

/**
 * unihome.tsx — 🏠 MY HOME, SIMPLER: "YOURS" (owner said yes to all 10, DECISION_LOG 2026-12-02 "MY HOME SIMPLER: YES
 * TO ALL 10"; drawing approved the same day, "MY HOME SIMPLER DRAWING APPROVED", `prototypes/my_home_simpler_2026-12-02/`
 * v2, specs f7727b35 — frames 1 · 2 · 3 · 6).
 *
 *   the name line → the soonest event's photo (days · N need you · N coming) → the shop row, ALWAYS first under the
 *   photo ("6 new · 2 of 3 cards online", owner 2 Dec) → one quiet row per event, any event happening today on top,
 *   then soonest first → the floating "Create an event". Show & sort (the sliders) holds Search, Show, Worth planning
 *   and Sort; past events leave the main list.
 *
 * Q3: a row's tap opens that event's dashboard; its ⋯ opens Hub · Chat · Memories · Publish Story · Put away. An
 * invited row opens its Event Hub. Q7: the shop's cover, VERIFIED and stats left Home (the shop's own pages keep them).
 *
 * What it REMOVES from Unihome v5 (23 Nov, retired): the tall profile head, the six jump icons, the big photo cards
 * (only the soonest keeps its photo), the "New event" tile, the Shop quick view, the People · Memories · Discover parts,
 * and the rule that hid the bottom bar on Home.
 *
 * A VIEW, NOT A READER: the Home page reads everything in one batched wait and hands it here as plain data (so the
 * dev lab can draw it with sample data). Every `null` / 'unread' is "couldn't read" and is drawn as such.
 * 🔒 app/dashboard/(launcher)/unihome-is-the-drawing.test.ts
 */

export type UnihomeViewProps = {
  me: { name: string };
  /** The photo and the shops for ⚙ My Home. null = the switcher read failed: ⚙ still opens, with no Shops section read. */
  switcher: SwitcherData | null;
  /** ⚙ › Profile's @handle and Public page (`readHomeHandle`). null/absent = not read: the sheet says so, never a blank. */
  handle?: HomeHandle | null;
  /** The public page's host, as a person would type it ("setnayan.com"). */
  publicAddress?: string;
  events: UnihomeEvents;
  shop: UnihomeShop;
  people: UnihomePeople;
  memories: UnihomeMemories;
  /** "Incoming requests" — the board's own block, drawn above the list only while one waits. */
  incoming?: ReactNode;
  /** The view the address asked for (`?show=` · `?sort=` · `?q=`). */
  initial: { show: YoursShow; sort: YoursSort; q: string };
};

/* ── the words ───────────────────────────────────────────────────────────────────────────────────────────────── */

/** "16 days" · "Tomorrow" · "Today" — the countdown's own figure, short. null = no date ahead. */
function daysWord(daysLeft: number | null): string | null {
  if (daysLeft === null || daysLeft < 0) return null;
  if (daysLeft === 0) return 'Today';
  if (daysLeft === 1) return 'Tomorrow';
  return `${formatCount(daysLeft)} days`;
}

/** "39 need you" (accented) · "Couldn't read Today" (said) · nothing when not measured or zero. */
function NeedWords({ n }: { n: YoursNeedYou }) {
  if (n === 'unread') return <span data-yours-need="unread">Couldn’t read Today</span>;
  if (typeof n !== 'number' || n <= 0) return null;
  return (
    <em className={u.em} data-yours-need={n}>
      {formatCount(n)} need you
    </em>
  );
}

function Dot() {
  return <span aria-hidden> · </span>;
}

/* ── the pieces ──────────────────────────────────────────────────────────────────────────────────────────────── */

function Scene({ card }: { card: UnihomeEventCard }) {
  return (
    <EventScene
      eventId={card.eventId}
      eventType={card.scene.eventType}
      photoSrc={card.scene.photoSrc}
      ownPhotoSrc={card.scene.ownPhotoSrc}
      cover={card.scene.cover}
    />
  );
}

/** The soonest event you organise or help with: its photo, then days · N need you · N coming. */
function Hero({ card }: { card: UnihomeEventCard }) {
  const today = card.daysLeft === 0;
  const body = (
    <span className={u.hero} data-yours-hero={card.stance}>
      <span className={u.heroImg} aria-hidden>
        <Scene card={card} />
      </span>
      <span className={u.tagc}>{stanceLabel(card.stance)}</span>
      <span className={u.heroIn}>
        <span className={u.hk}>
          {card.kind}
          {card.day ? ` · ${card.day}` : ''}
        </span>
        <span className={u.hnm}>{card.title}</span>
        <span className={u.hn}>
          {today ? (
            <span data-yours-hero-num="day">
              <b>Today is the day</b>
            </span>
          ) : card.daysLeft !== null ? (
            <span data-yours-hero-num="days">
              <b>{formatCount(card.daysLeft)}</b>
              {card.daysLeft === 1 ? 'day' : 'days'}
            </span>
          ) : (
            <span data-yours-hero-num="days">
              <b>—</b>Date to be set
            </span>
          )}
          {typeof card.needYou === 'number' && card.needYou > 0 ? (
            <span className={u.hu} data-yours-hero-num="need">
              <b>{formatCount(card.needYou)}</b>need you
            </span>
          ) : card.needYou === 'unread' ? (
            <span data-yours-hero-num="need">
              <b>—</b>Couldn’t read Today
            </span>
          ) : null}
          {typeof card.coming === 'number' ? (
            <span data-yours-hero-num="coming">
              <b>{formatCount(card.coming)}</b>coming
            </span>
          ) : card.coming === 'unread' ? (
            <span data-yours-hero-num="coming">
              <b>—</b>Couldn’t read guests
            </span>
          ) : null}
        </span>
      </span>
    </span>
  );
  return <Pressable card={card} body={body} place="hero" />;
}

/** One quiet row: the cover as the thumbnail, the name, then the day · days · N need you. */
function EventRow({ card }: { card: UnihomeEventCard }) {
  const invited = card.stance === 'invited';
  const phase = card.facts.phase;
  const days = phase === 'today' || phase === 'ahead' ? daysWord(card.daysLeft) : null;
  // A CELEBRATED ROW IS NEVER SCORED (owner 2026-08-24, kept from the board): the day happened, so it carries no
  // "N need you" — only an invited row is quieter. `a-celebrated-card-is-not-scored.test.ts`.
  const scored = !invited && phase !== 'celebrated';
  // ✂ THE COUNT IS NEVER CUT (controller, 2 Dec 2026): at 375 px "YOU HELP · Jan 11 · 40 days · 4 need you" ran past
  // the row and the ellipsis ate the figure ("4 need y…"). The line is two parts now: the lead (who · date) shrinks
  // and ellipsises; the rest (· days · N need you) never shrinks, so the date gives way before the count does.
  const sub = (
    <span className={`${u.s} ${u.split}`}>
      <span className={u.lead}>
        {card.stance === 'helper' ? (
          <>
            <span className={u.whoTag}>You help</span>
            <Dot />
          </>
        ) : null}
        {card.day ?? 'Date to be set'}
        {invited ? (
          <>
            <Dot />
            You’re invited
          </>
        ) : null}
        {phase === 'celebrated' ? (
          <>
            <Dot />
            Celebrated
          </>
        ) : null}
        {phase === 'putaway' ? (
          <>
            <Dot />
            Put away
          </>
        ) : null}
      </span>
      <span className={u.need}>
        {days && !invited ? (
          <>
            <Dot />
            <em className={u.em}>{days}</em>
          </>
        ) : null}
        {scored && typeof card.needYou === 'number' && card.needYou > 0 ? <Dot /> : null}
        {scored && card.needYou === 'unread' ? <Dot /> : null}
        {scored ? <NeedWords n={card.needYou} /> : null}
      </span>
    </span>
  );
  const face = (
    <span className={u.yr}>
      <span className={u.th} aria-hidden>
        <Scene card={card} />
      </span>
      <span className={u.tx}>
        <span className={u.t}>{card.title}</span>
        {sub}
      </span>
      {/* Room for the ⋯ (a sibling of the link, never inside it); an invited row ends in its chevron. */}
      {card.menu && card.dashboardHref ? <span className={u.dotsRoom} aria-hidden /> : <ChevronRight className={u.chev} strokeWidth={2} aria-hidden />}
    </span>
  );
  if (card.menu && card.dashboardHref) return <Pressable card={card} body={face} place="row" />;
  // Invited: the row is the Event Hub (the shipped rule: only when guests can open it). With no hub yet it is a fact,
  // not a door — no chevron that leads nowhere.
  if (card.hubUrl) {
    return (
      <a href={card.hubUrl} className={u.rowLink} data-yours-hub-row="" data-full-load="">
        {face}
      </a>
    );
  }
  return (
    <div className={u.rowLink} data-yours-static-row="">
      <span className={u.yr}>
        <span className={u.th} aria-hidden>
          <Scene card={card} />
        </span>
        <span className={u.tx}>
          <span className={u.t}>{card.title}</span>
          {sub}
        </span>
      </span>
    </div>
  );
}

/** The row (or the photo) is the dashboard; its ⋯ is the menu (frame 2). */
function Pressable({ card, body, place }: { card: UnihomeEventCard; body: ReactNode; place: 'hero' | 'row' }) {
  if (!card.menu || !card.dashboardHref) {
    return card.dashboardHref ? (
      <Link href={card.dashboardHref} className={u.rowLink}>
        {body}
      </Link>
    ) : (
      <>{body}</>
    );
  }
  return (
    <EventCardMenu
      trigger="card"
      eventId={card.eventId}
      eventName={card.title}
      archived={card.archived}
      card={{
        body,
        thumb: <Scene card={card} />,
        meta: card.when,
        stance: stanceLabel(card.stance),
        dashboardHref: card.dashboardHref,
        menu: card.menu,
        place,
      }}
    />
  );
}

/** The shop row — always first under the photo. Owner: "Your shop · N new · X of Y cards online". */
function ShopRow({ shop }: { shop: UnihomeShop }): ReactNode {
  if (shop.kind === 'create' || shop.kind === 'none') return null;
  const mark =
    shop.kind === 'unread' ? null : (
      <span className={`${u.th} ${u.lg}`} aria-hidden>
        {shop.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shop.logoUrl} alt="" />
        ) : (
          shop.initials
        )}
      </span>
    );
  const sub =
    shop.kind === 'unread' ? (
      <span className={u.s} role="alert">
        Couldn’t read your shop just now. Nothing has changed.
      </span>
    ) : shop.kind === 'helper' ? (
      <span className={u.s}>You help in this shop</span>
    ) : (
      <span className={u.s}>
        Your shop
        <Dot />
        {shop.newCount === null ? (
          <span data-yours-shop-new="unread">Couldn’t read what’s new</span>
        ) : shop.newCount > 0 ? (
          <em className={u.em} data-yours-shop-new={shop.newCount}>
            {formatCount(shop.newCount)} new
          </em>
        ) : (
          <span data-yours-shop-new="0">Nothing new</span>
        )}
        <Dot />
        {shop.cards ? `${formatCount(shop.cards.online)} of ${formatCount(shop.cards.cards)} cards online` : 'Couldn’t count your cards'}
      </span>
    );
  return (
    <Link href="/vendor-dashboard" className={u.rowLink} data-yours-shop={shop.kind}>
      <span className={u.yr}>
        {mark ?? (
          <span className={`${u.th} ${u.lg}`} aria-hidden>
            ·
          </span>
        )}
        <span className={u.tx}>
          <span className={u.t}>{shop.kind === 'unread' ? 'Your shop' : shop.name}</span>
          {sub}
        </span>
        <ChevronRight className={u.chev} strokeWidth={2} aria-hidden />
      </span>
    </Link>
  );
}

/** "N people are asking to connect" — only while above 0 (frame 1's rows that come and go). */
function AskingRow({ asking }: { asking: number | null }): ReactNode {
  if (typeof asking !== 'number' || asking <= 0) return null;
  return (
    <Link href={peopleHomeHref({ view: 'requests' })} className={u.rowLink} data-yours-asking={asking}>
      <span className={u.yr}>
        <span className={u.th} aria-hidden>
          <Users strokeWidth={1.9} />
        </span>
        <span className={u.tx}>
          <span className={`${u.t} ${u.sans}`}>
            {formatCount(asking)} {asking === 1 ? 'person is' : 'people are'} asking to connect
          </span>
        </span>
        <ChevronRight className={u.chev} strokeWidth={2} aria-hidden />
      </span>
    </Link>
  );
}

/** Frame 6: "Plan your first event", then Your photos when Memories holds anything. */
function EmptyDoors({ memories }: { memories: UnihomeMemories }) {
  return (
    <div data-yours-doors="">
      <Link href="/dashboard/create-event" className={u.door} data-yours-first-event="">
        <span className={u.di} aria-hidden>
          <Plus strokeWidth={2} />
        </span>
        <b className={u.doorT}>Plan your first event</b>
        <ChevronRight className={u.chev} strokeWidth={2} aria-hidden />
      </Link>
      {memories && memories !== 'none' ? (
        <div className={u.ylist}>
          <Link href={MEMORIES_HOME} className={u.rowLink} data-yours-photos="">
            <span className={u.yr}>
              <span className={u.th} aria-hidden>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={memories.photoUrl} alt="" loading="lazy" />
              </span>
              <span className={u.tx}>
                <span className={u.t}>Your photos</span>
                <span className={u.s}>Memories from your celebrated events</span>
              </span>
              <ChevronRight className={u.chev} strokeWidth={2} aria-hidden />
            </span>
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/* ── the page ────────────────────────────────────────────────────────────────────────────────────────────────── */

export function Unihome(props: UnihomeViewProps) {
  const { me, switcher, events, shop, people, memories, incoming, initial, handle, publicAddress } = props;
  const rows = events.rows;
  // The photo: the first event ahead that you organise or help with, in the board's order (today's, then soonest).
  const heroCard =
    rows.find((r) => (r.facts.phase === 'today' || r.facts.phase === 'ahead') && r.stance !== 'invited' && r.dashboardHref) ?? null;
  const shopRow = ShopRow({ shop });
  return (
    <div className={u.page} data-unihome="">
      <div className={u.col}>
        <YoursList
          who={me.name}
          gear={
            /* ⚙ MY HOME (Q6, frame 4): Profile · Public page · Shops · Your story. Billing, Appearance and the rest stay
               behind the top-right photo (frame 5), so nothing lives in two places. */
            <HomeGearSheet
              me={{ name: me.name, photoUrl: switcher?.photoUrl ?? null, photoFrame: switcher?.photoFrame ?? null }}
              handle={{ slug: handle?.slug ?? null, publicOn: handle?.publicOn ?? null }}
              publicAddress={publicAddress ?? 'setnayan.com'}
              shops={switcher}
            />
          }
          hero={heroCard ? { key: heroCard.key, node: <Hero card={heroCard} /> } : null}
          shopRow={shopRow}
          shopCount={shopRow ? 1 : 0}
          asking={AskingRow({ asking: people.asking })}
          rows={rows.map((c) => ({ facts: c.facts, node: <EventRow key={c.key} card={c} /> }))}
          counted={events.counted}
          planning={events.planning}
          worth={events.worth}
          empty={<EmptyDoors memories={memories} />}
          incoming={
            <>
              {/* 🔗 Said ONCE: the username Setnayan made from their name (`readHomeHandle` stamps it seen on this render),
                  on the face — never only inside the closed ⚙. */}
              {handle?.slug && handle.justMade ? (
                <p className={u.made} data-home-username-made="">
                  We made @{handle.slug} from your name.{' '}
                  <Link href={HOME_GEAR_HANDLE_HREF} className="inline-flex min-h-11 items-center underline">
                    Change it
                  </Link>
                </p>
              ) : null}
              {incoming}
            </>
          }
          initial={initial}
        />
      </div>

      {/* ➕ CREATE AN EVENT — the one terracotta button on Home. It floats bottom right above the bar on a phone; the
          computer's rail carries the same door at its top. Opens the shipped New event sheet (`@modal/(.)create-event`). */}
      <div className={u.create} data-unihome-create="">
        <ActionButton href="/dashboard/create-event" tone="brand" main icon={<Plus aria-hidden />} label="Create an event" tour="create-event" />
      </div>
    </div>
  );
}
