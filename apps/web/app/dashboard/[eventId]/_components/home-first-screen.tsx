import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { PapicHomeCard } from './papic-home-card';
import { HomeHubCard } from './home-cards/home-hub-card';
import { HomeLiveCard } from './home-cards/home-live-card';
import { HomeMusicCard } from './home-cards/home-music-card';
import { HomeBoothCard } from './home-cards/home-booth-card';
import { HomePlannerCard } from './home-cards/home-planner-card';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import type { PapicCardPhase } from '@/lib/papic-home-card';

import { ArrowRight, BookOpen, Camera, ChevronDown, Clapperboard, Gem, Music, Plus, QrCode, Radio, Sparkles, type LucideIcon } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { aiStatus, dayPapicView, type DayPapicFace, type HomeNext, type HomeService, type HomeServiceKey, type PaidRow, type PapicRowDoors } from '@/lib/home-first-screen';
import type { HomeCover } from '@/lib/home-cover';
import type { HomeCoverWords } from '@/lib/home-cover-words';
import { HomeCoverBand, type HomeSettingsLink } from './home-cover-band';
import { TodayNoticeTop } from './event-notice-top';
import type { LogoTileFace } from '@/lib/logo-tile';
import { HomeDateFinder } from './home-date-finder';
import type { HomeControlInput } from './home-control-faces';
import { HomeTodayList } from './home-todo-list';
import { NOTHING_HELD, buildEventToday, eventDayRows, eventTodayNumbers, eventTodayPlanFacts, type EventToday, type EventTodayAsk, type EventTodayDone, type EventTodayPlan } from '@/lib/event-today';
import type { PutOffRecord } from '@/lib/today-put-off';
import { manilaToday } from '@/lib/chat-cards';
import { IapPapicSheet } from '@/app/_components/iap/iap-papic-sheet';
import { IapLiveWatchSheet } from '@/app/_components/iap/iap-live-watch-sheet';
import { SERVICE_NAMES } from '@/lib/service-names';
import { OUR_SERVICE_PARTS } from '@/lib/our-services';
import { PapicSeePhotos } from '../studio/papic/_components/papic-see-photos';
import { ServiceGlanceRow } from '@/app/_components/service-glance';
import { routes } from '@/lib/routes';
import { seePhotosWord } from '@/lib/papic-glance';
import type { PoolRung } from '@/lib/papic-pool-rungs';
import { SWITCH_ON_LABEL, type SwitchOnNeed } from '@/lib/event-needs';
import { switchOnNeed } from '../switch-on-actions';
import { BuyDoor } from './closed-controls';

/** 📷 What Home hands Papic's card: its head switch, and the camera settings it opens under itself (owner 2026-10-26). */
export type PapicCardInput = {
  phase: PapicCardPhase | null;
  thankYouHref: string | null;
  settings: ReactNode;
  /** The head switch beside the › — closed and open (owner 2026-10-26): Papic on/off, or "Let everybody shoot now" once Papic is on (owner 2026-10-30, `PapicHeadControl`). */
  headControl?: ReactNode;
  /** The line under the card's title — since 2026-11-20 the ONE state line (`papicGuestCamerasLines().now`); null = the brand line. */
  headLine?: ReactNode;
  /** The state line for each line the head's switch says (`papicGuestCamerasLines().byHead`, 2026-11-20). */
  lineFor?: Record<string, string> | null;
  /** 🔢 Total · Taken · Remaining on the card's face (owner 2026-10-26) — the pot Home already read. */
  counts?: { total: number | null; left: number | null } | null;
  /** "Add photos" on the face — the main button (`MemoriesAddPhotosButton`, 2026-11-20); null = not offered. */
  add?: ReactNode;
  /** "Add more" on the face — the one buy sheet for this platform; null = not offered. */
  buy?: ReactNode;
  /** Open on arrival — a save's outcome or a purchase error is said inside the risen settings. */
  defaultOpen?: boolean;
  /** 📷 The chapter Papic shoots into (owner 2026-11-01) — `PapicChapterRow`, the risen settings' first row; null = not drawn. */
  chapter?: ReactNode;
};

/** Where each service in the "Your services" row goes — `href:` literals, for the port-controls scan. */
function serviceHref(key: HomeServiceKey, eventId: string, status: string): string {
  const doors: ReadonlyArray<{ key: HomeServiceKey; href: string }> = [
    // A viewer with no Papic card (the couple's card is on Today): Papic's photos, in Memories (the page is gone).
    { key: 'papic', href: `/dashboard/${eventId}/memories` },
    // Setnayan AI with no paid row: ON (`aiStatus(true)`) opens its work, in Suppliers (DECISION_LOG 2026-10-29), not a
    // sales page; "Try it", a comeback price or "—" opens Event services with the AI choice ready (L6, R2).
    {
      key: 'ai',
      href: status === aiStatus(true) ? routes.dashboard.vendors.index(eventId) : routes.dashboard.eventServices(eventId, 'ai'),
    },
    { key: 'nikah', href: `/dashboard/${eventId}/nikah` },
  ];
  return doors.find((d) => d.key === key)?.href ?? `/dashboard/${eventId}`;
}

/* The menu's own glyphs for each service (`lib/customer-menu.ts` EVENT_MENU_ICONS); ◆ Pro wears the gem. */
const SERVICE_ICON: Record<HomeServiceKey, LucideIcon> = {
  papic: Camera,
  ai: Sparkles,
  live: Radio,
  music: Music,
  booth: Clapperboard,
  hub: Gem,
  nikah: BookOpen,
};

/**
 * ☑ TODAY — THE TO-DO LIST ONLY (owner 1 Dec 2026, *"Approve it"* on Fable's drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/index.html` T1–T4, DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD
 * DRAWING APPROVED; 14 RULINGS RETIRED BY NAME", drawn to the seven answers of "OWNER — THE SIMPLER EVENT DASHBOARD: ALL
 * 7 RECOMMENDATIONS ACCEPTED"). Top to bottom, and nothing else:
 *
 *   the name strip (eyebrow · names · ⚙ Event settings) and ONE frosted panel of five facts (3 Dec 2026, "TODAY, PLANNED
 *   SIMPLY") — days left · guests coming · amount to pay (`eventTodayNumbers`), then next on the schedule · your plan
 *   (`eventTodayPlanFacts`), each a door; a failed read says "Couldn't read", never 0
 *   → "Needs you today · N": the shipped one list (`lib/event-today.ts`), by urgency, the old Now strip's item its
 *     first row; on the event day Go live and Open the video booth are rows; what was done today stays, greyed, until
 *     midnight; "You're done for today" once all is done.
 *
 * 🚚 THE BOARD LEFT TODAY (retired with the drawing: "HOME IS THE EVENT'S CONTROL CENTER", "HOME SERVICES ARE WIDGETS",
 * "WHO'S HERE ON HOME", the Prints line, "EVENT HOME: FRAMES ONLY WHERE YOU ACT"): Guests · Budget · Schedule ·
 * Suppliers · Event Hub, Who's here, Prints, Your services, Event services and the Memories line are no longer drawn
 * here. Their information stays — as the numbers, as rows, or on their own tab — and their parts are NOT deleted: the
 * Hub's Tools draw the services, Prints and Event services (`YourServices` below stays exported for it).
 *
 * ⚠ `control.budget === null` means the viewer may not see the budget (a delegate without budget access): "to pay" is
 * ABSENT, not "—". A money read that failed arrives as 'unread' and is SAID.
 */
export type HomeFirstScreenProps = {
  eventId: string;
  cover: HomeCoverWords;
  /** The shipped picker's ONE thing to do (`pickHomeNext`) — its setup step is a row of the list. */
  next: HomeNext;
  /** 🎛 Every fact the list and the number line word, already read (`composeHomeControl`). */
  control: HomeControlInput;
  /**
   * ☀ THE ONE LIST'S OWN FACTS (owner 20 Nov 2026, Event Today, Focus shape): every ask that waits on the hosts, already
   * read and worded as a row (`asks`), the shipped answer that goes inside each open card (`bodies`, by row key), THIS
   * PERSON'S "Do it tomorrow" records on this event (`putOffs`; null = they could not be read — then nothing is held
   * off), Manila's day, and ✓ what was finished today (`done`; null = it could not be read — said). Absent = no asks,
   * no records (a lab).
   */
  todayList?: { asks?: readonly EventTodayAsk[]; bodies?: Record<string, ReactNode>; putOffs: readonly PutOffRecord[] | null; todayIso: string; inviteNames?: readonly string[]; done?: readonly EventTodayDone[] | null; firstRun?: readonly EventTodayAsk[]; closed?: boolean };
  /** Schedule isn't shared with this person, so the plan stays out and the list says it is not open to them. */
  scheduleClosed?: boolean;
  /** The event's services (`homeServices`) — read here only for the event day's two rows (Go live · Open the video booth). */
  services: HomeService[];
  /** 📅 Today is the event day: Go live and Open the video booth become rows (answer 5). */
  isDay?: boolean;
  /**
   * ⚙ EVENT SETTINGS ON THE NAME STRIP (owner 2026-10-29, *"keep it there"*): the strip ends with Today's ⚙, at rest and
   * pinned. Only the couple (they change the event's own facts); absent = none (a helper, the labs that do not ask for it).
   */
  eventSettings?: boolean;
  /**
   * 🪪 A HELPER'S ⚙ (owner 2026-10-31, DECISION_LOG "A HELPER SEES THEIR OWN ACCESS AS THE FIRST ROW OF HOME ⚙ EVENT
   * SETTINGS"): a coordinator or limited helper gets the same ⚙, whose sheet holds only "Your access", read-only. Never
   * the Date Finder (the date is the hosts' to change). Ignored when `eventSettings` is on.
   */
  helperSettings?: boolean;
  /** The Home lab's Event Settings rows, already drawn on its fixture (`/dev/home-lab`); absent = read at the press. */
  eventSettingsRows?: ReactNode;
  /** 🔗 `?settings=1` — the address opens the Event Settings sheet with the page (`HomeSettingsLink`). */
  eventSettingsLink?: HomeSettingsLink;
  /** 📅 `?date=find` — the address opens the Date Finder with the page (the days number's door from elsewhere). */
  dateFinderOpen?: boolean;
  /** 🖼 The Event Hub's main background under the name (`lib/home-cover.ts`); null = today's colour. */
  ground?: HomeCover | null;
  /** 🪪 The logo tile's face beside the names (owner 3 Dec 2026, `lib/logo-tile.ts`); absent = no tile. */
  logo?: LogoTileFace | null;
  /**
   * ⭐ YOUR PLAN, the panel's last fact (owner 3 Dec 2026, "TODAY, PLANNED SIMPLY"): the held plan from the ONE reader
   * (`readEventPlanHeld` — "Free Event" with none paid; null = the read failed) and the plan screen it opens (null = no
   * door: the iPhone app where Apple does not sell). Absent = no plan fact (the loading screen, a lab that leaves it).
   */
  plan?: EventTodayPlan | null;
  /**
   * 🚪 WHAT THIS EVENT NEEDS (owner 2026-10-08, Level 1 — `lib/event-needs.ts`). Absent = every need on. A need that is
   * off is ABSENT, never greyed: no guest list → no "coming" number and the One QR row in its place. `switchOn` = the
   * needs that are off, for the ONE "Switch on more" row.
   */
  needs?: { guestList: boolean; suppliers: boolean; hubDetails: boolean; switchOn: SwitchOnNeed[] } | null;
  /**
   * 🍎 ONLY IN THE IPHONE APP, WHERE APPLE SELLS (`getIapGate().iap`, the page's `appleFacts`): the Apple rows — Papic's
   * Buy more, the Thank-You Video, Live Watch — stay under the list. App Review must find the door to what Apple sells
   * (3.1.1); the web's Your services moved to Hub › Tools (answer 5), but no ruling moves this door. Absent / null on
   * the web — nothing changes there.
   */
  apple?: HomeAppleRows;
  /** 🎨 Papic's credits left, for the Apple Buy more sheet's "You have N" — with `apple` only. */
  papicLeft?: number | null;
  /**
   * ☀ THE ONE TODAY LIST, already composed by the Today reader (`composeEventToday`, lib/event-today-read.server.ts) —
   * the very list whose count My Home shows as "N need you". Absent (the labs) = built here from the props above.
   */
  today?: EventToday;
};

export function HomeFirstScreen({
  eventId,
  cover,
  control,
  todayList,
  scheduleClosed = false,
  services,
  isDay = false,
  eventSettings = false,
  helperSettings = false,
  eventSettingsRows,
  eventSettingsLink,
  dateFinderOpen = false,
  ground = null,
  plan = null,
  logo = null,
  needs = null,
  apple = null,
  papicLeft = null,
  today,
}: HomeFirstScreenProps) {
  const noList = needs?.guestList === false;
  // ☀ The event's Today as ONE list (owner 20 Nov 2026), by urgency — and since 1 Dec nothing is held out of it for a
  // strip (`NOTHING_HELD`): the old Now item is simply its first row. This person's put-offs sit under "Tomorrow".
  const list = today ?? buildEventToday({
    control,
    today: NOTHING_HELD,
    asks: todayList?.asks,
    putOffs: todayList ? todayList.putOffs : [],
    todayIso: todayList?.todayIso ?? manilaToday(),
    inviteNames: todayList?.inviteNames,
    day: eventDayRows({ eventId, services, isDay, liveController: liveStudioRoamEnabled() }),
    done: todayList ? todayList.done : undefined,
    firstRun: todayList?.firstRun,
  });
  return (
    /* 🖥 ONE COLUMN AT EVERY WIDTH (drawing, desktop: "Today is one 720 px column: the mast and the list") — the
       system's reading column (`max-w-3xl`, the-columns-are-the-system.test.ts), never a width of its own. */
    <section data-home-first-screen aria-label="Today" className="mx-auto flex w-full max-w-3xl flex-col gap-3">
      {/* 🎴 THE NAME STRIP + ONE NUMBER LINE (answers 1 · 2): the card's information kept (20 Nov, "the information there
          is vital"), in one line instead of three blocks. It still wears the Event Hub's main background and pins. */}
      <HomeCoverBand cover={cover} ground={ground} settingsFor={eventSettings || helperSettings ? eventId : undefined} settingsHelper={!eventSettings && helperSettings} settingsRows={eventSettingsRows} settingsLink={eventSettingsLink}
        facts={eventTodayPlanFacts(control, plan)}
        numbers={eventTodayNumbers(control)}
        logo={logo ? { eventId, face: logo } : null}
      />

      {/* 🔔 TODAY'S TOP NOTICES, UNDER THE BAND (owner's screenshot, 10 Dec 2026): the layout's slot stands down on
          Today and they draw here, in the page column — never above the full-bleed band, which cut them. */}
      <div data-home-notice-top="" className="contents">
        <TodayNoticeTop />
      </div>

      <div data-home-column className="flex w-full flex-col gap-3">
        {/* ☀ NEEDS YOU TODAY — the one list: urgency order, tap opens in place, drag right its page, drag left "Do it
            tomorrow" per person, red never put off; done rows greyed at the end until midnight. */}
        <HomeTodayList eventId={eventId} today={list} bodies={todayList?.bodies} closed={todayList?.closed || scheduleClosed} />

        {/* 🍎 The app's Apple rows (App Review's door to what Apple sells) — only where Apple sells; none on the web. */}
        {apple ? <YourServices eventId={eventId} services={[]} apple={apple} papicLeft={papicLeft} /> : null}

        {/* 🚪 ONE QR FOR EVERYONE — where an event has no guest list, the QR IS the way in
            (owner 2026-10-08; prototype frame 2, its words). Opens the GUESTS' one link + QR (Guests › Invite,
            `ShareLinkPanel`) — never `/event-qr`, which is the CREW's device-pairing code (`setnayan://crew-pair`).
            Held by `lib/dashboard-doors-resolve.test.ts`. */}
        {noList ? (
          <Link href={`/dashboard/${eventId}/guests/invite`} className="home-card flex items-center gap-3" data-home-one-qr="">
            <QrCode aria-hidden className="h-12 w-12 shrink-0 text-ink" strokeWidth={1.5} />
            <span className="min-w-0">
              <span className="block font-semibold">One QR for everyone</span>
              <span className="home-s block">Anyone with the link gets in. Share it, print it, stick it on the door.</span>
            </span>
          </Link>
        ) : null}

        {/* 📅 The days number's Date Finder, in place — the couple's (who change the date); a helper's opens Event Details. */}
        {eventSettings ? <HomeDateFinder eventId={eventId} openAtFirst={dateFinderOpen} /> : null}

        {/* 🚪 SWITCH ON MORE — the ONE row that keeps what this event left off (owner 2026-10-08:
            "the rest stays off but can be switched on later from Home's quick setup"). It unfolds in
            place; each switch writes its need and lands on the shipped setup for it. */}
        {needs && needs.switchOn.length > 0 ? (
          <details className="home-card group" data-home-switch-on="" data-tour="home-switch-on">
            <summary className="flex cursor-pointer list-none items-center gap-2">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">Switch on more</span>
                <span className="home-s block">{needs.switchOn.map((k) => SWITCH_ON_LABEL[k]).join(' · ')}</span>
              </span>
              <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-ink/50 transition-transform group-open:rotate-180" strokeWidth={1.9} />
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {needs.switchOn.map((k) => (
                <form key={k} action={switchOnNeed.bind(null, eventId, k)} className="contents">
                  <ActionButton
                    type="submit"
                    tone="neutral"
                    icon={<Plus aria-hidden="true" strokeWidth={1.9} />}
                    label={SWITCH_ON_LABEL[k]}
                    data-testid={`home-switch-on-${k}`}
                  />
                </form>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    </section>
  );
}


/**
 * 🍎 THE IPHONE APP SELLS THROUGH APPLE HERE (owner 2026-10-18; prototype `in_app_purchase_screens_2026-10-17_fable.html`
 * frames 2 · 11). Set ONLY when the page's `getIapGate().iap` is true. Then "Your services" carries Papic (Buy more →
 * Apple), the Thank-You Video and Live Watch (Activate → Apple, or "On" once owned, whichever side paid).
 */
export type HomeAppleRows = {
  papic: { status: string; buy: boolean; open?: string | null } | null;
  liveWatch: { status: string; owned: boolean; askReady: boolean; goLive?: string | null } | null;
  /** 🍎 The Thank-You Video (owner 2026-10-23) — its page opens here and its one pay step is Apple's sheet. */
  thankYou?: { status: string; owned: boolean; open: string } | null;
} | null;

/**
 * ⑥ YOUR SERVICES — compact, one line each; never the one that is Next. Its own component since More
 * left the event bar (owner 22 Oct 2026, "Yes remove more"): the services live HERE, so Home draws this
 * list in every phase — the first screen, the event-day console and after the day — never a second copy.
 * `id="your-services"` is the address a "your services" door scrolls to.
 */
export function YourServices({
  eventId,
  services,
  apple = null,
  papicLeft,
  papicSizes = null,
  cards = false,
  eventServices = null,
}: {
  eventId: string;
  services: HomeService[];
  apple?: HomeAppleRows;
  papicLeft: number | null;
  papicSizes?: PoolRung[] | null;
  /**
   * 🧩 EVERY SERVICE AS A WIDGET (owner 2026-10-23, `home_service_widgets_2026-10-23.html`): each row becomes the card
   * that grows in place, drawn by the server behind the row it replaces (streamed — the first paint is today's row).
   * The couple's alone (the controls write as the couple); a coordinator and the app keep the rows.
   */
  cards?: boolean;
  /**
   * 🛒 THE DOOR ON TODAY (owner 2026-11-23, Event services v5 frame 12): one "Event services" row at the END of Your
   * services, tagged New — the plan and the photos left — opening the one place to buy for the event. Null = not drawn.
   */
  eventServices?: string | null;
}) {
  if (!(services.length > 0 || eventServices || apple?.papic || apple?.liveWatch || apple?.thankYou)) return null;
  /* 🧱 Frames only where you act (owner 2026-11-01): Your services is a heading plus plain rows with dividers — the
     row's own control is its frame — closed off from what is above by a divider. */
  return (
    <nav aria-label="Your services" id="your-services" data-home-services className="hc-ruled flex flex-col">
      <p className="home-k2 !mt-1" data-tour="home-services">Your services</p>
      <div className="home-svc hc-plain-list">
        {apple?.papic ? (
          <AppleServiceRow
            marker="papic"
            name={SERVICE_NAMES.papic.plain}
            brand={SERVICE_NAMES.papic.brand}
            icon={<Camera aria-hidden strokeWidth={1.9} />}
            status={apple.papic.status}
            href={apple.papic.open ?? null}
            action={apple.papic.buy ? <IapPapicSheet eventId={eventId} left={papicLeft} /> : null}
          />
        ) : null}
        {apple?.thankYou ? (
          <AppleServiceRow
            marker="thank-you"
            name={OUR_SERVICE_PARTS.papic?.name ?? ''}
            brand={SERVICE_NAMES.papic.plain}
            icon={<Clapperboard aria-hidden strokeWidth={1.9} />}
            status={apple.thankYou.status}
            href={apple.thankYou.open}
            action={
              apple.thankYou.owned ? null : (
                <ActionButton tone="brand" icon={<Plus aria-hidden="true" strokeWidth={1.9} />} label="Add" href={apple.thankYou.open} />
              )
            }
          />
        ) : null}
        {apple?.liveWatch ? (
          <AppleServiceRow
            marker="live-watch"
            name={SERVICE_NAMES['live-studio'].plain}
            brand={SERVICE_NAMES['live-studio'].brand}
            icon={<Radio aria-hidden strokeWidth={1.9} />}
            status={apple.liveWatch.status}
            action={
              apple.liveWatch.owned ? (
                apple.liveWatch.goLive ? (
                  <ActionButton tone="neutral" icon={<ArrowRight aria-hidden="true" strokeWidth={1.9} />} label="Go live" href={apple.liveWatch.goLive} />
                ) : null
              ) : (
                <IapLiveWatchSheet eventId={eventId} askReady={apple.liveWatch.askReady} />
              )
            }
          />
        ) : null}
        {services.map((svc, i) => {
          const Icon = SERVICE_ICON[svc.key];
          if (svc.key === 'papic' && svc.papic) {
            return <PapicServiceRow key={svc.key} eventId={eventId} svc={svc} doors={svc.papic} left={papicLeft} sizes={papicSizes} />;
          }
          if (svc.key === 'hub' && svc.hub) {
            /* 💎 The Event Hub, right after Papic — its Pro folded in as the card's ◆ line (owner 2026-10-23). */
            const row = (
              <ServiceGlanceRow
                href={`/dashboard/${eventId}/launch`}
                name={svc.name}
                icon={<Icon aria-hidden strokeWidth={1.9} />}
                mood="plain"
                pct={0}
                meter={false}
                line={{ lead: svc.status }}
                meterLabel=""
                marker={{ 'data-home-service': 'hub' }}
              />
            );
            return cards ? (
              <Suspense key={svc.key} fallback={row}>
                <HomeHubCard eventId={eventId} name={svc.name} pro={svc.hub.pro} />
              </Suspense>
            ) : (
              <span key={svc.key} className="contents">
                {row}
              </span>
            );
          }
          if (svc.paid) {
            /* 🧾 "Not added" heads the slim lines once (prototype: owned rows, then Not added). */
            const firstSlim = svc.paid.state === 'add' && services[i - 1]?.paid?.state !== 'add';
            const row = (
              <PaidServiceRow
                key={svc.key}
                svc={svc}
                row={svc.paid}
                glyph={Icon}
                heading={firstSlim}
              />
            );
            /* ✨ Setnayan AI not added, on a phone (owner-approved 2026-10-24): a half tile — "Not added · Try it" — that
               opens its page; the slim line from md up. */
            if (cards && svc.key === 'ai' && svc.paid.state === 'add') {
              return (
                <span key={svc.key} className="contents">
                  <div className="hc-svc-wrap md:hidden" data-home-service-tile="ai">
                    <Link href={svc.paid.href} className="hc-tile hc-svc-tile" data-home-service="ai" data-home-paid="add">
                      <span className="hc-lab">{svc.brand ?? svc.name}</span>
                      <span className="hc-big">
                        <small>Not added</small>
                      </span>
                      <span className="hc-sm">Try it</span>
                    </Link>
                    <span className="hc-tiny-slot">
                      <ActionButton tone="brand" icon={<Plus aria-hidden="true" strokeWidth={1.9} />} label="Try it" href={svc.paid.href} />
                    </span>
                  </div>
                  <div className="hidden md:contents">{row}</div>
                </span>
              );
            }
            /* 🧩 The service's own card, streamed behind its row (the row is the first paint). */
            const card = cards ? paidCard(eventId, svc, svc.paid) : null;
            return card ? (
              <Suspense key={svc.key} fallback={row}>
                {card}
              </Suspense>
            ) : (
              row
            );
          }
          const tile = (
            <Link key={svc.key} href={serviceHref(svc.key, eventId, svc.status)} data-home-service={svc.key} className="home-tile">
              <span className="home-t">
                <Icon aria-hidden strokeWidth={1.9} />
                <span className="truncate">{svc.name}</span>
              </span>
              {/* The Setnayan name, small under the plain one (owner d17). */}
              {svc.brand ? <span className="block truncate text-[11px] text-ink/50">{svc.brand}</span> : null}
              <span className="block truncate text-[12.5px] text-ink/60">{svc.status}</span>
            </Link>
          );
          // Setnayan AI not switched on opens Event services: a door to buy.
          return svc.key === 'ai' && svc.status !== aiStatus(true) ? <BuyDoor key={svc.key}>{tile}</BuyDoor> : tile;
        })}
        {/* 🛒 Event services — the LAST row, tagged New (v5 drawing `12-today-proposed`: "one new row at the end"). */}
        {eventServices ? (
          <BuyDoor>
          <ServiceGlanceRow
            href={routes.dashboard.eventServices(eventId)}
            name="Event services"
            tag="New"
            icon={<Gem aria-hidden strokeWidth={1.9} />}
            mood="plain"
            pct={0}
            meter={false}
            line={{ lead: eventServices }}
            meterLabel=""
            marker={{ 'data-home-service': 'event-services' }}
          />
          </BuyDoor>
        ) : null}
      </div>
    </nav>
  );
}

/**
 * 📷 THE ONE PAPIC CARD (owner 2026-10-26) — Today draws it before the day, the console's Papic slot on the day, Your
 * services after it: one component, so the three can never say two things about one pot.
 */
/**
 * 📷 THE ONE PAPIC CARD, wherever it is drawn — Memories since 2026-11-08 (THE ONE BUILD: *"Papic + Thank You into
 * Memories"*), FIRST on that page since 2026-11-20 (the Papic block, its settings risen full screen).
 */
export function PapicCard({
  card,
  name = SERVICE_NAMES.papic.plain,
  brand = SERVICE_NAMES.papic.brand,
  marker = { 'data-memories-papic': '' },
}: {
  card: PapicCardInput;
  name?: string;
  brand?: string;
  marker?: Record<string, string>;
}) {
  return (
    <PapicHomeCard
      name={name}
      brand={brand}
      icon={<Camera aria-hidden strokeWidth={1.9} />}
      phase={card.phase}
      thankYouHref={card.thankYouHref}
      settings={card.settings}
      headControl={card.headControl ?? null}
      headLine={card.headLine ?? null}
      lineFor={card.lineFor ?? null}
      counts={card.counts ?? null}
      add={card.add ?? null}
      buy={card.buy ?? null}
      chapter={card.chapter ?? null}
      defaultOpen={card.defaultOpen ?? false}
      marker={marker}
    />
  );
}

/**
 * 🎨 PAPIC'S ROW — the service glance at Home size (owner "approve all",
 * 2026-10-14; prototype `renderHome()`): name · the status line with its dot ·
 * the meter · Buy more (the sheet) · See N photos (opens the event's Memories tab, 2026-10-23).
 * (NEVER TWICE retired with the Next card, owner-approved 2026-10-24: the Today line only points, so the plan Home sets
 * no `whileNext` and Buy more always shows; the lab still draws the old mark.)
 */
function PapicServiceRow({
  eventId,
  svc,
  doors,
  left,
  sizes,
  cardHref = null,
}: {
  eventId: string;
  svc: HomeService;
  doors: PapicRowDoors;
  left: number | null;
  sizes: PoolRung[] | null;
  /** 📷 Where the couple's Papic CARD is (Memories, `papicCardHref`) — the row then opens it; null = Memories' grid. */
  cardHref?: string | null;
}) {
  const photos = typeof doors.glance.result === 'number' && doors.glance.result > 0 ? doors.glance.result : null;
  const acts =
    doors.buy || photos ? (
      <>
        {/* 🛒 One place to buy (owner 2026-11-23): "Buy more" opens Event services with the photo sizes ready. */}
        {doors.buy ? (
          doors.whileNext?.buy ? (
            /* NEVER TWICE, only while the card that offers it is on screen (walk-b6 F1). */
            <span data-while-next="" className="contents">
              <ActionButton tone="brand" icon={<Plus aria-hidden strokeWidth={1.9} />} label="Buy more" href={routes.dashboard.eventServices(eventId, 'photos')} data-web-only="" />
            </span>
          ) : (
            <ActionButton tone="brand" icon={<Plus aria-hidden strokeWidth={1.9} />} label="Buy more" href={routes.dashboard.eventServices(eventId, 'photos')} data-web-only="" />
          )
        ) : null}
        {/* The photos live on the event bar's Memories tab now (owner 2026-10-23) — the door opens it. */}
        {photos ? <PapicSeePhotos tone="neutral" label={seePhotosWord(photos)} href={`/dashboard/${eventId}/memories`} /> : null}
      </>
    ) : null;
  const line = doors.whileNext?.tail ? { ...doors.line, tailWhileNext: true } : doors.line;
  return (
    <ServiceGlanceRow
      // The couple's row on the day opens their Papic card in Memories (`cardHref`, 2026-11-08); a coordinator's (no
      // card — the settings write as the couple): Papic's photos, in Memories. The Papic page is gone (2026-10-26).
      href={cardHref ?? `/dashboard/${eventId}/memories`}
      name={svc.name}
      brand={svc.brand}
      icon={<Camera aria-hidden strokeWidth={1.9} />}
      mood={doors.glance.mood}
      pct={doors.glance.pct}
      line={line}
      meterLabel="Credits left"
      actions={acts}
      marker={{ 'data-home-service': 'papic' }}
    />
  );
}

/**
 * 📷 PAPIC ON THE EVENT DAY (owner 22 Oct 2026, "Fix both") — Home › Your services' OWN Papic row on
 * the event-day console, beside the Live photo wall card. Not a new card: the face is picked by
 * `dayPapicFace` (lib/home-first-screen.ts) and the row is `PapicServiceRow` / the same plain door
 * Your services draws. In the store shell `homeServices` builds no Papic entry, so this draws nothing
 * there — exactly as Your services (the iPhone app shows no paid row, App Review 3.1.1).
 */
export function DayPapicRow({
  eventId,
  face,
  svc,
  left,
  sizes = null,
  cardHref = null,
}: {
  eventId: string;
  face: DayPapicFace;
  svc: HomeService | undefined;
  left: number | null;
  sizes?: PoolRung[] | null;
  /** 📷 The couple's Papic card in Memories (`papicCardHref`) — the day's Papic line jumps to it (2026-11-08). */
  cardHref?: string | null;
}) {
  const view = dayPapicView(face, svc, eventId);
  if (view.kind === 'hidden' || !svc) return null;
  const body =
    view.kind === 'row' ? (
      <PapicServiceRow eventId={eventId} svc={svc} doors={view.doors} left={left} sizes={sizes} cardHref={cardHref} />
    ) : view.kind === 'say' ? (
      <ServiceGlanceRow
        href={view.href}
        name={svc.name}
        brand={svc.brand}
        icon={<Camera aria-hidden strokeWidth={1.9} />}
        mood="plain"
        pct={0}
        meter={view.meter}
        line={{ lead: view.words }}
        meterLabel=""
        actions={
          view.door ? (
            <ActionButton tone="brand" icon={<Plus aria-hidden="true" strokeWidth={1.9} />} label={view.door.label} href={view.door.href} />
          ) : undefined
        }
        marker={{ 'data-home-service': 'papic', 'data-day-papic-face': view.face }}
      />
    ) : (
      <Link href={view.href} data-home-service="papic" data-day-papic-face="plain" className="home-tile">
        <span className="home-t">
          <Camera aria-hidden strokeWidth={1.9} />
          <span className="truncate">{svc.name}</span>
        </span>
        {svc.brand ? <span className="block truncate text-[11px] text-ink/50">{svc.brand}</span> : null}
        <span className="block truncate text-[12.5px] text-ink/60">{view.status}</span>
      </Link>
    );
  return (
    <nav aria-label={svc.name} data-day-papic="" className="home-svc">
      {body}
    </nav>
  );
}

/**
 * 🧩 WHICH PAID SERVICE GROWS INTO A CARD (owner 2026-10-23, `home_service_widgets_2026-10-23.html`): the ones that
 * are the couple's — Planner, Live stream (where the controller exists), Music — and the Video booth, which also
 * records free. "Payment sent" and "Not added" stay the shipped rows (nothing to control yet).
 */
function paidCard(eventId: string, svc: HomeService, row: PaidRow): ReactNode {
  const named = { eventId, name: svc.name, brand: svc.brand };
  if (svc.key === 'ai' && row.state === 'owned') return <HomePlannerCard {...named} />;
  if (svc.key === 'live' && row.state === 'owned' && liveStudioRoamEnabled()) return <HomeLiveCard {...named} />;
  if (svc.key === 'music' && row.state === 'owned') return <HomeMusicCard {...named} />;
  if (svc.key === 'booth' && (row.state === 'owned' || row.state === 'open')) return <HomeBoothCard {...named} owned={row.state === 'owned'} />;
  return null;
}

/**
 * 🧾 A PAID ROW (owner 2026-10-14 🧾 + ✅; prototype `rowFull` / `rowSlim`) — the shipped service
 * glance, never a new card. Owned: name · brand · "On" (Event Pro: "Pro on · …") and the
 * main door where it is another page; waiting for approval: the dashed words; not added: the SLIM
 * line — its catalogue price under the name and **Add**, which opens the service's own page,
 * where the shipped purchase already lives. No meter: only Papic has a true total.
 */
function PaidServiceRow({ svc, row, glyph: Glyph, heading }: { svc: HomeService; row: PaidRow; glyph: LucideIcon; heading: boolean }) {
  const marker = { 'data-home-service': svc.key, 'data-home-paid': row.state };
  if (row.state === 'add') {
    return (
      <>
        {heading ? <p className="home-k2 home-svc-k">Not added</p> : null}
        <ServiceGlanceRow
          href={row.href}
          name={svc.name}
          brand={svc.brand}
          icon={<Glyph aria-hidden strokeWidth={1.9} />}
          mood="plain"
          pct={0}
          line={row.line}
          meterLabel=""
          slim={row.price ?? ''}
          actions={<ActionButton tone="brand" icon={<Plus aria-hidden="true" strokeWidth={1.9} />} label={svc.key === 'ai' ? 'Try it' : 'Add'} href={row.href} />}
          marker={marker}
        />
      </>
    );
  }
  const mood = row.state === 'owned' ? 'ok' : row.state === 'pending' ? 'wait' : 'plain';
  return (
    <ServiceGlanceRow
      href={row.href}
      name={svc.name}
      brand={svc.brand}
      icon={<Glyph aria-hidden strokeWidth={1.9} />}
      mood={mood}
      pct={0}
      meter={false}
      line={row.line}
      meterLabel=""
      actions={row.door ? <ActionButton tone="neutral" icon={<ArrowRight aria-hidden="true" strokeWidth={1.9} />} label={row.door.label} href={row.door.href} /> : undefined}
      marker={marker}
    />
  );
}

/**
 * 🍎 A service row in the iPhone app when Apple sells it — the plain tile's
 * words (name · brand · status) with its ONE control in place (prototype frame
 * 2), and no link: the controller pages are still web-only in the app.
 */
function AppleServiceRow({
  marker,
  name,
  brand,
  icon,
  status,
  action,
  href = null,
}: {
  marker: string;
  name: string;
  brand: string;
  icon: ReactNode;
  status: string;
  action: ReactNode;
  /** 🍎 The service's own page, where the app opens it (version 1.1) — the words open it; the button stays beside. */
  href?: string | null;
}) {
  /* 📐 THE LIST'S OWN ROW SHAPE (owner's phone, 2 Dec 2026: "Your services" crushed into a 24 px column): the glyph in
     the list's icon column · the name over ONE quiet line (`brand · state`) · the one control at the right. Its own
     flex row — never the plain tile's grid (`.home-svc > .home-tile` in today-website.css skips this row). `!flex`:
     `.home-tile` (globals.css) sets `display: block` outside Tailwind's layers, and would stack the row. */
  const words = (
    <span className="grid min-w-0">
      <span className="truncate text-sn-lg font-semibold leading-snug text-ink">{name}</span>
      <span className="truncate text-sn-md text-ink/60" data-home-apple-line="">
        {brand && brand !== name ? `${brand} · ${status}` : status}
      </span>
    </span>
  );
  return (
    <div data-home-service={marker} data-home-apple-row="" className="home-tile !flex min-h-16 w-full items-center gap-3">
      <span aria-hidden data-home-apple-icon="" className="grid h-6 w-6 shrink-0 place-items-center text-ink/60 [&>svg]:h-5 [&>svg]:w-5">
        {icon}
      </span>
      {href ? (
        <Link href={href} data-home-apple-open="" className="flex min-h-11 min-w-0 flex-1 items-center self-stretch">
          {words}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center">{words}</span>
      )}
      {action ? <span className="shrink-0">{action}</span> : null}
    </div>
  );
}
