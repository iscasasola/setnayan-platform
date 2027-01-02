import { Sk } from '@/components/skeletons';
import type { HomeCover } from '@/lib/home-cover';
import type { HomeCoverWords } from '@/lib/home-cover-words';
import { forTagWords, type ForTag } from '@/lib/for-tag';
import { ForTagMark } from '@/app/_components/for-tag-mark';
import { HomeCoverPin } from './home-cover-pin';
import { LogoTile } from './logo-door';
import type { LogoTileFace } from '@/lib/logo-tile';
import { HomeSettingsGear, type HomeSettingsLanded } from './home-settings-gear';
import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';
import { Count } from '@/components/count';
import { DayTurns } from '@/app/_components/signature/day-turns';
import { CalendarDays, ChevronRight, Star } from 'lucide-react';
import type { EventTodayNumber } from '@/lib/event-today';
import { BuyDoor } from './closed-controls';

/**
 * home-cover-band.tsx — THE EVENT HOME'S COVER BAND (the name and the date line),
 * lifted out of `HomeFirstScreen` unchanged so the Home's LOADING screen can draw the very same
 * band the moment an event is tapped (`home-loading-cover.tsx`, 2026-10-16). No hooks, no data:
 * the words come in (`lib/home-cover-words.ts`), so both callers draw them one way.
 * `ground` null = the plain colour band (the loading screen has not read the hub's background).
 *
 * ⚙ NO SETTINGS PILL (owner-approved 2026-10-24, `home_control_center_2026-10-24_fable.html`: "Keeps the cover; drops
 * the pill so Event Settings has one door"). The Countdown widget is Event Details' ONE door now — the pill that opened
 * the same page (the 23 Oct ruling) was a second door to it.
 *
 * 📌 IT PINS AS ONE LINE (owner 2026-10-27, Home A — "on home, we also want to pin the header on top"): `sticky` with a
 * negative top (the bar's height − (the band's height − 52 px)), so its in-flow height never changes; stuck, the big
 * words fade and the pinned line takes their place in the bottom 52 px (`home-cover-pin.tsx`). The loading screen
 * draws this same band, so the hand-over cannot jump. No selector on Home, and no ⚙ on its cover AT REST (24 Oct).
 * Since 3 Dec 2026 ("TODAY, PLANNED SIMPLY") the line is `<names> · the three numbers · ⚙` on a phone and all five
 * facts on a desktop, each still a door; the date left it (the band's eyebrow already says it).
 *
 * 🖥 IT PINS ON A DESKTOP TOO (3 Dec 2026): the `xl:relative` exception was for the 16 Nov three-column board, where a
 * third-width card pinned over two other columns would cover them. Today is ONE column since 1 Dec, so the band pins at
 * every width, as the drawing's desktop frame shows.
 *
 * ⚙ HOME'S ⚙ — EVENT SETTINGS — AT THE BAND'S RIGHT END, AT REST AND PINNED (owner 2026-10-29, verbatim: *"on event
 * dashboard> home the header does not show the settings icon like the other pages with settings icon. keep it there"*;
 * amends 27 Oct's "drawn only once the band has stuck"). ONE mount (`home-settings-gear.tsx`, `MenuSettingsButton
 * menu="home"`) in the band's bottom 52 px: at rest it ends the name's row, stuck it ends `<names> · <date> · ⚙` — the
 * same spot, so it never moves. It opens the Event Settings sheet (names · date · venues · parents), not a page: the
 * Countdown stays Home's one door to Event Details. The couple gets it (`settingsFor`), and a helper too — whose sheet holds
 * only "Your access", read-only (`settingsHelper`, owner 2026-10-31); the loading screen none.
 */
/** 🔗 What Home's address says about its ⚙ sheet (`?settings=1&row=…`, a Remove's words) and this render's key. */
export type HomeSettingsLink = {
  open: boolean;
  row: string | null;
  landed: HomeSettingsLanded | null;
  renderKey: string;
  /** 🪪 A seat id (`&person=`) — the sheet lands on that person's row in People with access. */
  person?: string | null;
  /** 👪 The event's type names parents — the sheet's line says so. */
  parents?: boolean;
};

/**
 * 🔢 THE ONE NUMBER LINE (owner 1 Dec 2026, simpler event dashboard — answers 1 · 2, drawing T1): the card shrinks to
 * the name strip and `10 days · 28 coming · ₱698,500 to pay`, each a door. The words come in already read
 * (`lib/event-today.ts` `eventTodayNumbers`); a failed read arrives SAID ("Couldn't read …"), never 0.
 */
export type HomeCardNumber = EventTodayNumber;

/** Each number's own Count id — the days keep the countdown's (`home-count`), so a re-render never replays it. */
const NUMBER_COUNT_ID: Readonly<Record<string, string>> = { days: 'home-count', coming: 'home-coming', pay: 'home-to-pay' };

export function HomeCoverBand({
  cover,
  ground = null,
  settingsFor,
  settingsRows,
  settingsLink,
  settingsHelper = false,
  facts = null,
  numbers = null,
  logo = null,
  ghost = false,
}: {
  /**
   * 👻 THE LOADING SCREEN'S PANEL (Phase 8 · Host 3, board 8 "Event Today · Loading"): the five facts' words, known, with
   * grey figures, so the panel does not jump in when Today lands. Used only by `HomeLoadingScreen`, with no numbers.
   */
  ghost?: boolean;
  /**
   * 🪪 The couple's logo beside the names (owner 3 Dec 2026, drawing `logo_dashboard_2026-12-03_fable.html` v2) — a 48 px
   * tile that opens "Your logo"; the pinned line carries it at 28 px. Absent on the loading screen.
   */
  logo?: { eventId: string; face: LogoTileFace } | null;
  /**
   * 🔢 The one number line (days · coming · to pay) — the simpler Today's mast (1 Dec 2026); absent on the loading
   * screen (it has not read the facts). It REPLACES the card's countdown, its "N things need you" line and its Now strip
   * (drawing T1: the count is the list's own head, the strip's item the list's first row).
   */
  numbers?: readonly HomeCardNumber[] | null;
  /**
   * 📅⭐ The panel's second row — next on the schedule · your plan (`eventTodayPlanFacts`, owner 3 Dec 2026). Absent on
   * the loading screen.
   */
  facts?: readonly HomeCardNumber[] | null;
  cover: HomeCoverWords;
  ground?: HomeCover | null;
  /** ⚙ The event whose Event Settings the ⚙ opens — the couple's Home only. The loading screen passes none. */
  settingsFor?: string;
  /** The Home lab's rows, already drawn on its fixture; absent = the ⚙ reads them at the press. */
  settingsRows?: ReactNode;
  /** The address's words for the ⚙ sheet — absent = it opens only at the press. */
  settingsLink?: HomeSettingsLink;
  /** 🪪 The ⚙ is a helper's: its sheet holds only "Your access" (owner 2026-10-31). */
  settingsHelper?: boolean;
}) {
  const gear = Boolean(settingsFor);
  // 🎴 The card (the name strip + its number line) — the ⚙ sits by the name at rest and rides the pinned line once stuck.
  const real = numbers !== null && numbers.length > 0;
  const card = real || ghost;
  return (
      <div
        data-home-cover={ground?.kind ?? 'colour'}
        /* Full-bleed on a phone, under the top bar (the prototype's `.cover{margin:0 -16px}` —
           the event layout's gutter is px-4 / pt-3); a rounded band from `sm` up. */
        /* 📐 A FULL-WIDTH BAND AT EVERY WIDTH (owner 2026-10-07: "i thought this will be
           changed to full width"): it cancels the event layout's own gutter (px-4 · sm:px-6 ·
           lg:px-8, pt-3 · sm:pt-6) and pads by the same amount, so it runs edge to edge of
           the content area, square-edged, with its words on the page's gutter. The cards
           below keep their column (`data-home-column`). */
        /* 🖥 FROM 1280 IT IS THE COLUMN'S CARD (owner-approved 16 Nov 2026, event dashboard drawing v13): no bleed, all
           four corners round. It PINS there too since 3 Dec 2026 — Today is one column, so nothing sits beside it to
           cover (the old `xl:relative` exception is gone; sticky keeps the photo ground inside the band). */
        className={`group/cover sticky top-[calc(var(--home-bar)-var(--home-band-h)+52px)] z-[15] -mx-4 -mt-3 flex items-end justify-between gap-3 overflow-hidden px-4 [transition:top_var(--sn-tuck-dur)_var(--sn-tuck-ease)] sm:-mx-6 sm:-mt-6 sm:px-6 lg:-mx-8 lg:px-8 xl:mx-0 xl:mt-0 xl:rounded-3xl xl:px-6 ${card ? 'rounded-b-3xl pb-4 pt-[18px]' : 'pb-[18px] pt-[22px]'} ${ground ? '' : 'hc-ecard-plain'}`}
        style={ground ? { background: ground.kind === 'paper' ? ground.background : undefined, color: ground.ink, ...(ground.kind === 'image' ? { '--hc-veil': ground.scrim } : {}) } as CSSProperties : undefined}
      >
        {ground?.kind === 'image' ? (
          <span aria-hidden className="absolute inset-0 block">
            {/* A presigned R2 URL or the theme's public still — a plain <img>: the signing host is not in the next/image allowlist. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ground.src} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
            <span data-home-cover-scrim="" className="absolute inset-0 block" style={{ background: ground.scrim }} />
          </span>
        ) : null}
        <div className={`relative min-w-0 ${card ? 'flex-1' : ''} ${gear && !card ? 'pr-[54px]' : ''} transition-[opacity,transform] duration-[var(--sn-dur-control)] ease-sn group-data-[collapsed]/cover:pointer-events-none group-data-[collapsed]/cover:-translate-y-2.5 group-data-[collapsed]/cover:opacity-0 motion-reduce:transition-none motion-reduce:group-data-[collapsed]/cover:translate-y-0`}>
          {/* The page's one h1. Screen-reader only: the name is drawn once, below, for the eye — and
              BEFORE the eyebrow, so `lint-page-masthead` does not read a label-over-h1. */}
          <h1 className="sr-only">{cover.name}</h1>
          <div className={`${card && gear ? 'min-h-[44px] pr-[54px]' : ''} ${logo ? 'flex items-center gap-3' : ''}`}>
            {logo ? <LogoTile eventId={logo.eventId} face={logo.face} /> : null}
            <div className={logo ? 'min-w-0 flex-1' : 'contents'}>
            <p className="hc-ecard-kick truncate text-[12px] uppercase tracking-[0.12em] opacity-85">{cover.eyebrow}</p>
            <p aria-hidden className={`hc-ecard-name ${card ? 'text-[24px]' : 'text-[26px]'} font-semibold leading-[1.1] tracking-[-0.01em]`}>{cover.name}</p>
            {cover.forWho ? <HomeForLine tag={cover.forWho} /> : null}
            </div>
          </div>
          {real ? <HomeGlancePanel top={numbers ?? []} more={facts ?? []} /> : ghost ? <HomeGlanceGhost /> : null}
        </div>
        <HomeCoverPin name={cover.name} gear={gear} logo={logo ? <LogoTile eventId={logo.eventId} face={logo.face} pinned /> : null}
          facts={card ? <HomeGlancePinFacts facts={[...(numbers ?? []), ...(facts ?? [])]} /> : null} />
        {settingsFor ? (
          <HomeSettingsGear
            eventId={settingsFor}
            rows={settingsRows}
            openAtFirst={settingsLink?.open ?? false}
            landRow={settingsLink?.row ?? null}
            landPerson={settingsLink?.person ?? null}
            landed={settingsLink?.landed ?? null}
            renderKey={settingsLink?.renderKey}
            helper={settingsHelper}
            parents={settingsLink?.parents}
            top={card}
          />
        ) : null}
      </div>
  );
}

/**
 * "FOR <NAME>" (owner 22 Oct 2026, prototypes/for_tag_on_event_cards_2026-10-22.html): one quiet
 * line under the name, only when the event is for a subject the viewer holds — the shop's round
 * logo or the loved one's initials. The eyebrow is untouched.
 */
function HomeForLine({ tag }: { tag: ForTag }) {
  return (
    <p data-home-for="" className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[12px] font-semibold opacity-[0.92]">
      <ForTagMark tag={tag} place="band" />
      <span className="truncate">{forTagWords(tag.name)}</span>
    </p>
  );
}

/**
 * 🧊 THE FIVE-FACT PANEL (owner 3 Dec 2026, "Approve, build it" — DECISION_LOG "OWNER — TODAY, PLANNED SIMPLY", drawing
 * `prototypes/today_planners_2026-12-03/` v7): ONE frosted panel under the names. Row 1: days to go · coming · to pay
 * (a helper without money access sees two). Row 2: next on the schedule (wider) · your plan. From `lg` the two rows sit
 * side by side, five facts in one line of the 760 px column. Each fact is a door with a small ›; a failed read says
 * "Couldn't read" in its own fact. The facts keep the number line's markers (`data-home-card-numbers` on the panel,
 * `hc-ecard-num` + `data-home-card-number` on each door, `data-home-card-countdown` on the days), so every guard and
 * Ugat door that followed the line follows the panel.
 * 🔒 lib/today-glance.test.ts
 */
function HomeGlancePanel({ top, more }: { top: readonly HomeCardNumber[]; more: readonly HomeCardNumber[] }) {
  return (
    <div className="hc-glance" data-home-card-numbers="" data-home-glance="" data-tour="home-glance">
      <div className="hc-glance-r1" data-cols={top.length}>
        {top.map((x) => (
          <GlanceFact key={x.key} x={x} />
        ))}
      </div>
      {more.length > 0 ? (
        <div className="hc-glance-r2" data-cols={more.length}>
          {more.map((x) => (
            <GlanceFact key={x.key} x={x} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * 👻 The panel while Today reads: its two rows, each figure a grey block. A label shows at once only where its words
 * never change (coming · to pay · your plan); the days and the schedule facts name themselves from what is read
 * ("find a date", "on now"…), so theirs are grey too. Nothing to press.
 * 🔒 app/dashboard/[eventId]/today-waits-on-its-own-ghost.test.ts
 */
const GLANCE_GHOST_WORDS: readonly (readonly (string | null)[])[] = [[null, 'coming', 'to pay'], [null, 'your plan']];
function HomeGlanceGhost() {
  return (
    <div className="hc-glance" aria-hidden data-home-glance-ghost="">
      {GLANCE_GHOST_WORDS.map((row, i) => (
        <div key={i} className={i === 0 ? 'hc-glance-r1' : 'hc-glance-r2'} data-cols={row.length}>
          {row.map((word, j) => (
            <span key={j} className="hc-ecard-num">
              <span className="hc-gf-v">
                <Sk className="h-5 w-12 rounded" />
              </span>
              <span className="hc-gf-l">{word ?? <Sk className="h-3 w-16 rounded" />}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

const GLANCE_ICON = { cal: CalendarDays, plan: Star } as const;

function GlanceValue({ x }: { x: HomeCardNumber }) {
  if (!x.count) return <>{x.value}</>;
  /* 🕯 Day turns (motion standard § 9 ⑤) — the first open on a new day; once a day. */
  if (x.turnFor) {
    return (
      <DayTurns eventId={x.turnFor} days={x.count.value}><Count value={x.count.value} format={x.count.format} id="home-count" /></DayTurns>
    );
  }
  return <Count value={x.count.value} format={x.count.format} id={NUMBER_COUNT_ID[x.key] ?? `home-${x.key}`} />;
}

/** ⭐ Your plan opens the plans on sale: a door for whoever may buy, the same words with no door for a helper. */
function GlanceFact({ x }: { x: HomeCardNumber }) {
  if (x.key !== 'plan' || !x.href) return <GlanceFactDrawn x={x} />;
  return (
    <BuyDoor instead={<GlanceFactDrawn x={{ ...x, href: null }} />}>
      <GlanceFactDrawn x={x} />
    </BuyDoor>
  );
}

function GlanceFactDrawn({ x }: { x: HomeCardNumber }) {
  const Icon = x.icon ? GLANCE_ICON[x.icon] : null;
  const inner = (
    <>
      <span className="hc-gf-v">
        {Icon ? <Icon aria-hidden className="hc-gf-i" strokeWidth={1.8} /> : null}
        <span className="hc-gf-t">
          <GlanceValue x={x} />
        </span>
      </span>
      <span className="hc-gf-l">
        {x.label}
        {x.href ? <ChevronRight aria-hidden className="hc-gf-c" strokeWidth={2} /> : null}
      </span>
    </>
  );
  const marks = {
    'data-home-card-number': x.key,
    'data-home-card-unread': x.unread ? '' : undefined,
    ...(x.key === 'days' ? { 'data-home-card-countdown': '' } : {}),
  };
  /* The days are the countdown's one door (the Date Finder) — the marker the card's guards follow. */
  return x.href ? (
    <Link href={x.href} className="hc-ecard-num" {...marks}>
      {inner}
    </Link>
  ) : (
    /* 🍎 No door here (the iPhone app where Apple does not sell): the fact is said, never a dead press. */
    <span className="hc-ecard-num" {...marks}>
      {inner}
    </span>
  );
}

/**
 * 📌 The pinned line's facts (owner 3 Dec 2026): on a phone the three numbers, compact (`14 d · 211 · ₱1.53M`); from `lg`
 * all five, one line each (`14 days · 211 coming · ₱1,533,500 to pay · 6:00 AM Hair & makeup · Event Pro`). Each is
 * the same door as its panel fact. Handed INTO the pin (`home-cover-pin.tsx` draws no control of its own), and hidden
 * — `invisible`, so neither a press nor a Tab reaches it — until the band has pinned. Each press is 44 px tall.
 */
function HomeGlancePinFacts({ facts }: { facts: readonly HomeCardNumber[] }) {
  return (
    <span className="hc-pin-facts invisible group-data-[collapsed]/cover:visible" data-home-pin-facts="">
      {facts.map((x) => {
        const wide = [x.figure, x.words].filter(Boolean).join(' ') || x.value;
        const Icon = x.icon ? GLANCE_ICON[x.icon] : null;
        const chip = (
          <span className="hc-pin-chip" data-home-card-unread={x.unread ? '' : undefined}>
            {Icon ? <Icon aria-hidden className="hc-gf-i" strokeWidth={1.8} /> : null}
            <span className="hc-pin-short">{x.short}</span>
            <span className="hc-pin-wide">{wide}</span>
          </span>
        );
        const phone = x.key === 'days' || x.key === 'coming' || x.key === 'pay';
        const said = (
          <span key={x.key} className="hc-pin-fact" data-home-pin-fact={x.key} data-phone={phone ? '' : undefined}>
            {chip}
          </span>
        );
        if (!x.href) return said;
        const door = (
          <Link key={x.key} href={x.href} className="hc-pin-fact" data-home-pin-fact={x.key} data-phone={phone ? '' : undefined} aria-label={`${x.value} ${x.label}`}>
            {chip}
          </Link>
        );
        return x.key === 'plan' ? <BuyDoor key={x.key} instead={said}>{door}</BuyDoor> : door;
      })}
    </span>
  );
}
