import Link from 'next/link';
import { EVENT_HUB_PLAN_NAME, EVENT_HUB_PLAN_WORD } from '@/lib/event-plans';
import { Eye, EyeOff, Pencil, Trash2 } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import {
  FREE_MOMENT_CAP,
  LOVE_STORY_CHAPTER_LABEL,
  LOVE_STORY_CHAPTER_PROMPT,
  formatMomentDate,
  groupByChapter,
  sortMoments,
  loveStoryScenes,
  mayAddMoment,
  momentHasBothVoices,
  momentReadLine,
  type LoveStoryMoment,
} from '@/lib/love-story-moments';
import { AddMomentLabel, MomentSheet } from './moment-sheet';
import { LoveStoryProLine } from './love-story-pro-line';
import { HubDraftField } from '../../_components/hub-draft-field';
import { PaidMark } from '@/app/_components/paid-mark';
import { paidMarkLabel } from '@/lib/paid-mark';
import { InMakerReturnTo } from './in-maker-return-to';
import { formatCount } from '@/lib/format-number';
import { MomentOrderCards } from './moment-order-cards-lazy';
import { SafeForm } from '@/app/dashboard/[eventId]/_components/safe-form';
import { actionButtonClass } from '@/components/action-button-class';

/**
 * OUR LOVE STORY — THE SCRAPBOOK (Event Hub Maker Phase 7).
 *
 * Structure from `prototypes/our_love_story_scrapbook_2026-09-25.html`, top to
 * bottom: the bar (Pick from our events · Show it on our Event Hub · Open in
 * Event Hub Maker ↗) → the masthead "Our Love Story" with the couple's names,
 * three stats and the ONE theme line → the years strip / rail → the book, one
 * chapter at a time, each moment a page, each empty chapter a gentle prompt →
 * "On our Event Hub", the moments as the scenes guests will meet.
 *
 * 🎨 NO THEME PICKER (owner 2026-09-25: *"The do not have to pick since it the
 * theme is found on the Event Hub Maker"*). The book wears the event's theme
 * through `--ls-*` custom properties the page sets from the registry, and says
 * so in one line with a link to where the theme IS chosen.
 * `the-love-story-reaches-the-pixels.test.ts` holds that.
 *
 * Presentational: every fact arrives resolved from the page, so a test can
 * render it. The one action is passed in bound.
 */
export type LoveStoryBookProps = {
  /** 🧭 The guided first login's Love Story (`?run=1`): the moment sheet's run shape, and the dock's add button carries
      the run's step-8 anchor (`story-add`). */
  run?: boolean;
  eventId: string;
  names: string;
  partners: readonly string[];
  eyebrow: string;
  moments: readonly LoveStoryMoment[];
  since: number | null;
  daysToTheDay: number | null;
  themeName: string;
  motionLabel: string;
  makerHref: string;
  guestHref: string | null;
  ownsPro: boolean;
  /** 💎 Pro is usable because it is being TRIED (no Event Pro yet) — Apply asks. */
  tryingPro?: boolean;
  storeShell: boolean;
  /**
   * 🍎 The iPhone app where Apple sells Pro at Apply (`getIapGate().iap`): Pro is TRIED there as on the web, so the
   * ◆ mark says so — never a price or a link (those keep `storeShell`). Absent = false.
   */
  appleIap?: boolean;
  proHref: string;
  proPrice: string | null;
  /** The plan read failed (Add 45): every Pro line says "We couldn't check your plan" instead of selling. */
  planUnread?: boolean;
  /** `?pro=` from a refused write — the line is drawn at the top. */
  refused: 'stories' | 'photos' | null;
  /** Is the Love Story section itself off the Event Hub (widget mode hidden)? */
  sectionHidden: boolean;
  mediaUrls: Readonly<Record<string, string>>;
  /** Photos that were picked from ANOTHER event: ref → that event's name ('' when it could not be read). */
  photoFrom?: Readonly<Record<string, string>>;
  action: (formData: FormData) => void | Promise<void>;
  /** The "Pick from our events" block, drawn by the page (it reads other events). */
  pickSlot: React.ReactNode;
  /**
   * Drawn as Love Story's PAGE inside the Event Hub Maker (owner 2026-09-25:
   * the made-once items are pages in the Maker's body). The links that lead to
   * the Maker, or away to the guest page, are not drawn there — the Maker is
   * where it is, and "As guests see it" is the page's own switch.
   */
  inMaker?: boolean;
  /**
   * 🧭 The new Maker's Studio (`stagesStudio`, the one Maker since 2026-10-25): the moments as cards
   * on top — photo · year · title · first line · grip — dragged into the
   * couple's own order (`MomentOrderCards`, owner 2026-10-06/07).
   */
  studio?: boolean;
};

const eye = 'font-mono text-[0.66rem] uppercase tracking-[0.24em] text-[color:var(--ls-muted)]';

function chapterYears(moments: readonly LoveStoryMoment[]): string {
  const years = moments.map((m) => m.date?.y).filter((y): y is number => typeof y === 'number');
  if (years.length === 0) return '';
  const lo = Math.min(...years);
  const hi = Math.max(...years);
  return lo === hi ? String(lo) : `${lo}–${hi}`;
}

export function LoveStoryBook(p: LoveStoryBookProps) {
  const chapters = groupByChapter(p.moments);
  const scenes = loveStoryScenes({ moments: p.moments });
  const canAdd = mayAddMoment(p.moments.length, p.ownsPro);
  const sheetProps = {
    action: p.action,
    moments: p.moments,
    partners: p.partners,
    ownsPro: p.ownsPro,
    storeShell: p.storeShell,
    proHref: p.proHref,
    proPrice: p.proPrice,
    planUnread: p.planUnread,
    eventId: p.eventId,
    mediaUrls: p.mediaUrls,
    run: p.run === true,
  };
  const proLine = <LoveStoryProLine storeShell={p.storeShell} href={p.proHref} price={p.proPrice} planUnread={p.planUnread} />;
  /* `opensFor="add"` on ONE of the two add buttons (the foot's) — the Maker's
     panel asks it to open under a chapter (`love-story-open.ts`). */
  const addButton = (opensFor?: string) => canAdd ? (
    <MomentSheet
      {...sheetProps}
      trigger={<AddMomentLabel />}
      triggerClassName={actionButtonClass('brand', { main: true })}
      opensFor={opensFor}
      {/* 🧭 The guided first login's "Add a moment" stop (step 8) rings the dock's add, never the chapter's. */}
      {...(opensFor ? {} : { tour: 'story-add' })}
    />
  ) : (
    <div data-love-story-cap="reached">
      {/* E-13: no "free stories" count is stated from a failed plan read — the plan-unread line alone. */}
      {p.planUnread ? null : (
        <p className="text-[13px] text-[color:var(--ls-muted)]">
          {formatCount(FREE_MOMENT_CAP)} of {formatCount(FREE_MOMENT_CAP)} free stories told
        </p>
      )}
      {proLine}
    </div>
  );
  let chapterNo = 0;

  /* ✋ STUDIO (the new Maker, `stagesStudio`, the one Maker since 2026-10-25) — the prototype's screen IS the cards:
     one band per moment, opened in place, dragged into the couple's own order, + Add a moment. */
  return (
    <>
    {p.studio ? (
    <MomentOrderCards
      action={p.action}
      moments={sortMoments(p.moments)}
      mediaUrls={p.mediaUrls}
      photoFrom={p.photoFrom}
      sheet={sheetProps}
      add={canAdd ? { can: true } : { can: false, line: proLine }}
    />
    ) : (
    <div className="-mx-4 bg-[color:var(--ls-canvas)] px-4 pb-24 text-[color:var(--ls-ink)] sm:-mx-6 sm:px-6 lg:rounded-md">
      {/* ── THE BAR ── */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--ls-rule)] py-4">
        <div>
          <p className={eye}>{p.eyebrow}</p>
          <p className="font-pahina text-lg">Our Love Story</p>
        </div>
        <nav aria-label="Love Story actions" className="flex flex-wrap items-center gap-2 text-[13px]">
          <a href="#pick" className="inline-flex min-h-11 items-center rounded-full px-3 ring-1 ring-inset ring-[color:var(--ls-rule)] hover:bg-black/5">
            Pick from our events
          </a>
          <a href="#on-our-event-hub" className="inline-flex min-h-11 items-center rounded-full px-3 ring-1 ring-inset ring-[color:var(--ls-rule)] hover:bg-black/5">
            Show it on our Event Hub
          </a>
          {p.inMaker ? null : (
            <Link href={p.makerHref} className="inline-flex min-h-11 items-center rounded-full px-3 text-[color:var(--ls-heading)] hover:bg-black/5 dark:hover:bg-white/10">
              Open in Event Hub Maker ↗
            </Link>
          )}
        </nav>
      </header>

      {/* ── THE MASTHEAD ── */}
      <section aria-labelledby="love-story-title" className="py-10 text-center sm:py-14">
        <h1 id="love-story-title" className="font-pahina text-5xl font-light tracking-tight sm:text-6xl">
          Our <i className="text-[color:var(--ls-heading)]">Love Story</i>
        </h1>
        <p className="mt-3 font-pahina text-xl text-[color:var(--ls-muted)]">{p.names}</p>
        <dl className="mx-auto mt-6 flex max-w-md justify-center gap-8">
          <div>
            <dd className="font-pahina text-3xl">{p.moments.length}</dd>
            <dt className={eye}>{p.moments.length === 1 ? 'moment' : 'moments'}</dt>
          </div>
          {p.since ? (
            <div>
              <dd className="font-pahina text-3xl">{p.since}</dd>
              <dt className={eye}>since</dt>
            </div>
          ) : null}
          {p.daysToTheDay !== null && p.daysToTheDay >= 0 ? (
            <div>
              <dd className="font-pahina text-3xl">{p.daysToTheDay}</dd>
              <dt className={eye}>days to the day</dt>
            </div>
          ) : null}
        </dl>
        {/* The ONE theme line — never a picker. */}
        <p data-love-story-theme-line className="mt-6 flex flex-wrap items-center justify-center gap-x-2 text-[14px]">
          <span className={eye}>Theme</span>
          <b className="font-medium">{p.themeName}</b>
          {/* In the Maker: the name only — never "change it over there" (owner rule: no go-edit-elsewhere). */}
          {p.inMaker ? null : <span aria-hidden>·</span>}
          {p.inMaker ? null : (
            <Link
              href={`${p.makerHref}?tool=details&item=theme`}
              className="text-[color:var(--ls-heading)] underline decoration-1 underline-offset-4"
            >
              Change in Event Hub Maker ↗
            </Link>
          )}
          <InfoTip label="About the theme" align="center">
            Our Love Story wears the theme your Event Hub already has — its colours and motion. Themes are chosen in
            the Event Hub Maker&rsquo;s Details, not here.
          </InfoTip>
        </p>
        {/* The prototype's phone dock, placed IN the page rather than pinned:
            the phone already stacks the moment strip and the nav at the foot,
            and a third pinned bar slid under them (harness, 2026-09-25). */}
        {p.refused ? null : <div className="mt-6 flex justify-center">{addButton()}</div>}
        {p.refused ? (
          <div role="status" data-love-story-refused={p.refused} className="mx-auto mt-6 max-w-md">
            <p className="text-[14px]">
              {p.refused === 'photos'
                ? p.storeShell
                  ? /* 🍎 The iPhone app names no paid extra (lib/store-shell.ts). */
                    'Your words are free. Photos are not included in the app.'
                  : 'Your words are free — photos come with Event Pro.'
                : `Your first ${FREE_MOMENT_CAP} stories are free.`}
            </p>
            <div className="flex justify-center">{proLine}</div>
          </div>
        ) : null}
      </section>

      {/* ── YEARS STRIP (phone / tablet) ── */}
      <nav aria-label="Chapters" className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto bg-[color:var(--ls-canvas)] px-4 py-2 lg:hidden">
        {chapters.map(({ chapter, moments }) => (
          <a
            key={chapter}
            href={`#ch-${chapter}`}
            className="shrink-0 rounded-full px-3 py-1 text-[13px] text-[color:var(--ls-muted)] ring-1 ring-inset ring-[color:var(--ls-rule)]"
          >
            {chapterYears(moments) || LOVE_STORY_CHAPTER_LABEL[chapter]}
          </a>
        ))}
      </nav>

      <div className="mx-auto flex max-w-5xl gap-10">
        {/* ── DESKTOP RAIL ── */}
        <aside aria-label="Timeline" className="sticky top-6 hidden h-fit w-48 shrink-0 lg:block">
          <ol className="space-y-3 border-l border-[color:var(--ls-rule)] pl-4">
            {chapters.map(({ chapter, moments }) => (
              <li key={chapter}>
                <a href={`#ch-${chapter}`} className="block">
                  <span className="font-pahina text-lg">{chapterYears(moments) || '—'}</span>
                  <small className={`block ${eye}`}>{LOVE_STORY_CHAPTER_LABEL[chapter]}</small>
                </a>
              </li>
            ))}
          </ol>
        </aside>

        {/* ── THE BOOK ── */}
        <div className="min-w-0 flex-1 space-y-16">
          {chapters.map(({ chapter, moments }) => {
            const numbered = chapter !== 'before';
            if (numbered) chapterNo += 1;
            return (
              <section key={chapter} id={`ch-${chapter}`} data-love-story-chapter={chapter} className="scroll-mt-16">
                <header className="mb-6">
                  <p className={`${eye} text-[color:var(--ls-heading)]`}>
                    {numbered ? `Chapter ${chapterNo}` : 'Before us · optional'}
                  </p>
                  <h2 className="mt-1 font-pahina text-3xl font-light sm:text-4xl">
                    {LOVE_STORY_CHAPTER_LABEL[chapter]}
                  </h2>
                </header>
                {moments.length === 0 ? (
                  <p className="border-l-2 border-[color:var(--ls-rule)] pl-4 font-pahina text-lg italic text-[color:var(--ls-muted)]">
                    {LOVE_STORY_CHAPTER_PROMPT[chapter]}
                  </p>
                ) : (
                  <ol className="space-y-10">
                    {moments.map((m) => (
                      <li key={m.id} id={`moment-${m.id}`} data-moment={m.id} className="scroll-mt-20">
                        <article className={m.hidden ? 'opacity-60' : undefined}>
                          {(m.media ?? []).length > 0 ? (
                            <div className="mb-4 grid grid-cols-2 gap-2">
                              {(m.media ?? []).map((ref) =>
                                p.mediaUrls[ref] ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    key={ref}
                                    src={p.mediaUrls[ref]}
                                    alt=""
                                    className="aspect-[4/5] w-full rounded-md object-cover shadow-md"
                                  />
                                ) : null,
                              )}
                            </div>
                          ) : null}
                          <p className="flex flex-wrap items-baseline gap-x-3">
                            <b className="font-pahina text-lg font-medium">{formatMomentDate(m.date) || 'Undated'}</b>
                            {m.place ? <span className="text-[14px] text-[color:var(--ls-muted)]">{m.place}</span> : null}
                          </p>
                          {m.title ? <h3 data-moment-title-shown="" className="mt-2 font-pahina text-2xl font-medium">{m.title}</h3> : null}
                          <p className="mt-2 max-w-prose whitespace-pre-line font-pahina text-2xl font-light leading-snug">
                            {/* 🗣 Only the voices that wrote, named; none, the line told together (owner 2026-10-17). */}
                            {momentReadLine(m, sheetProps.partners)}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[color:var(--ls-muted)]">
                            {/* "Added by" hides once both voices are written — the names say who wrote what. */}
                            {m.added_by && !momentHasBothVoices(m) ? <span>Added by {m.added_by}</span> : null}
                            {(m.media ?? []).length === 0 ? <span>words only</span> : null}
                            {m.hidden ? <span>Off the Event Hub</span> : null}
                            <MomentSheet
                              {...sheetProps}
                              moment={m}
                              opensFor={m.id}
                              trigger={
                                <>
                                  <Pencil aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} /> Edit
                                </>
                              }
                              triggerClassName="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 hover:bg-black/5 dark:hover:bg-white/10"
                            />
                            <SafeForm action={p.action}>
                              <HubDraftField />
                              <InMakerReturnTo />
                              <input type="hidden" name="intent" value="arrange" />
                              <input type="hidden" name="id" value={m.id} />
                              {m.hidden ? null : <input type="hidden" name="hidden" value="on" />}
                              <button type="submit" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 hover:bg-black/5 dark:hover:bg-white/10">
                                {m.hidden ? (
                                  <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                                ) : (
                                  <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                                )}
                                {m.hidden ? 'Show on the Event Hub' : 'Keep off the Event Hub'}
                              </button>
                            </SafeForm>
                            <SafeForm action={p.action}>
                              <HubDraftField />
                              <InMakerReturnTo />
                              <input type="hidden" name="intent" value="delete" />
                              <input type="hidden" name="id" value={m.id} />
                              <button type="submit" className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 hover:bg-black/5 dark:hover:bg-white/10">
                                <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} /> Remove
                              </button>
                            </SafeForm>
                          </div>
                        </article>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[color:var(--ls-rule)] pt-6">
            {/* E-13 (Add 45): a failed plan read states no free limit and no ownership — the plan-unread line and
                its retry stand where the limit sentence goes. */}
            {p.planUnread ? (canAdd ? proLine : null) : (
            <p className="text-[14px] text-[color:var(--ls-muted)]">
              {p.tryingPro && (!p.storeShell || p.appleIap) ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  {`Up to ${FREE_MOMENT_CAP} stories, in your words, are free. More, and photos:`}
                  <PaidMark state="try" word={EVENT_HUB_PLAN_WORD} label={paidMarkLabel('try', EVENT_HUB_PLAN_NAME)} size="xs" />
                </span>
              ) : p.ownsPro
                ? 'Add as many moments as you like, with your photos.'
                : `Up to ${FREE_MOMENT_CAP} stories, in your words, are free.`}
            </p>
            )}
            {addButton('add')}
          </div>

          {p.pickSlot}

          {/* ── ON OUR EVENT HUB — the moments as scenes ── */}
          <section id="on-our-event-hub" aria-labelledby="on-hub-title" className="scroll-mt-16 border-t border-[color:var(--ls-rule)] pt-10">
            <p className={eye}>Your moments, as scenes</p>
            <h2 id="on-hub-title" className="mt-1 font-pahina text-3xl font-light">
              On our <i className="text-[color:var(--ls-heading)]">Event Hub</i>
            </h2>
            <p className="mt-2 text-[14px] text-[color:var(--ls-muted)]">
              {scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} from {p.moments.length}{' '}
              {p.moments.length === 1 ? 'moment' : 'moments'} · on the Invitation · Theme {p.themeName} · Motion{' '}
              {p.motionLabel}
            </p>
            {p.sectionHidden ? (
              <p role="status" className="mt-3 text-[14px]">
                Your Love Story section is switched off on the Event Hub —{' '}
                {p.inMaker ? (
                  'turn it on from its scene on the Invitation'
                ) : (
                  <Link href={p.makerHref} className="text-[color:var(--ls-heading)] underline underline-offset-4">
                    turn it on in the Event Hub Maker
                  </Link>
                )}
                .
              </p>
            ) : null}
            <ol className="mt-6 flex gap-4 overflow-x-auto pb-2">
              {scenes.map((s, i) => (
                <li key={s.id} data-scene={s.id} className="w-56 shrink-0">
                  <div className="flex aspect-[4/5] flex-col justify-end bg-[color:var(--ls-surface)] p-4 shadow-md">
                    <p className={eye}>
                      {s.when ? `${s.when} · ` : ''}
                      {s.chapterLabel}
                    </p>
                    <p className="mt-2 line-clamp-5 font-pahina text-lg leading-snug">{s.line}</p>
                  </div>
                  <p className="mt-2 text-[12px] text-[color:var(--ls-muted)]">
                    Scene {i + 1} · {s.media.length ? 'photo + words' : 'words only'}
                  </p>
                </li>
              ))}
              {scenes.length === 0 ? (
                <li className="text-[14px] text-[color:var(--ls-muted)]">A scene appears here the moment you add one.</li>
              ) : null}
            </ol>
            {p.guestHref && !p.inMaker ? (
              <p className="mt-4">
                <Link href={p.guestHref} className="text-[14px] text-[color:var(--ls-heading)] underline underline-offset-4">
                  See it on your Invitation ↗
                </Link>
              </p>
            ) : null}
          </section>
        </div>
      </div>

    </div>
    )}
    </>
  );
}
