import type { ReactNode } from 'react';
import { greetingWhen } from '@/app/[slug]/_lib/day-words';
import { HUB_TAB_ATTR, activeHubTab } from '@/app/[slug]/_lib/hub-tabs';
import { MakerDayPartStandIn, MakerPageStandIn } from '@/app/[slug]/_components/maker-fixed-parts';
import { MakerEmptyScene } from '@/app/[slug]/_components/maker-empty-scene';
import { MakerGuestScenes } from '@/app/[slug]/_components/maker-guest-scenes';
import { BLOCK_MARK_ATTR, blockOfCanvas } from '@/lib/block-looks';
import type { FixedStyleScene } from '@/lib/fixed-scene-styles';
import type { WidgetType } from '@/lib/invitation-widgets';
import { makerStagesPageOf, makerStagesPages } from '@/lib/maker-stage-filing';
import { MAKER_FIXED_PART, type MakerFixedKey } from '@/lib/maker-scene-list';
import { sceneStylesOn } from '@/lib/scene-styles';

/**
 * 🧪 THE MAKER LAB'S "THE DAY", AS PAGES (DEV-ONLY — `/dev/maker-lab/guest?phase=event&tabs=1`; production 404s the lab).
 *
 * The lab drew the Invitation's one long page for The Day, so none of the day's own parts could be picked there —
 * the announcements, the live hub, Happening now, the gallery, each guest's photos, the seat, the pass — and the
 * Camera had no page at all (2026-10-09: the toolbar for The Day could not be seen or pressed without a database).
 * This draws The Day the way the REAL Stages canvas files it (`app/[slug]/_components/site-body.tsx`):
 *
 *   · ONE group per page of the Maker's own list (`makerStagesPages('event')`), marked `data-hub-tab`, one shown at
 *     a time — the bridge's `hubTab` switches them exactly as on the real canvas (`hub-tab-dom.ts`);
 *   · each part on the page the ONE filing puts it on (`makerStagesPageOf` — never a list kept here);
 *   · the day's own parts are the canvas's own stand-ins (`MakerDayPartStandIn`, `MakerEmptyScene`,
 *     `MakerGuestScenes`), in the look picked (`styleOf`); a page nothing is filed on is its stand-in
 *     (`MakerPageStandIn` — the Camera), marked `data-stages-page` as the real canvas marks it.
 *
 * The cover, the programme, the venue and the dress code are the lab's own nodes, handed in (`given`).
 */
export function LabDayPages({
  tab,
  paged = true,
  draws,
  maker,
  tiles,
  mark,
  given,
  styleOf,
  galleryStyle,
  gallery,
}: {
  /** The address's `?tab=` — the first page when absent. */
  tab: string | undefined;
  /** False for a miniature (`?only=`): one part alone is asked for, so no page is hidden — as the real canvas, whose
   *  tabs are off whenever one scene is asked for (`site-body.tsx` `stagesCanvas`). */
  paged?: boolean;
  /** Does The Day draw this scene — in its list, or in one of the places off it? (`../guest/page.tsx` `dayDraws`: the page's own answer on the lab's drafted rows.) */
  draws: (type: WidgetType) => boolean;
  /** The Maker's canvas (`?editor=1`) — the only reader an empty scene's place is drawn for. */
  maker: boolean;
  /** The Day's own list, in the page's order (`labStageTiles`) — a scene the couple ticked onto The Day is in it. */
  tiles: readonly string[];
  mark: (key: string) => ReactNode;
  /** The lab's own nodes, by canvas key (`f:hero`, `w:schedule`, `w:venue_map`, `w:dress_code`, `f:entourage`). */
  given: Readonly<Record<string, ReactNode>>;
  /** The look a fixed part is drawn in (the lab's drafted `scene_styles`, a miniature's laid over). */
  styleOf: (part: FixedStyleScene) => string | null;
  galleryStyle: string | null;
  /** 🖼 `lab_pictures=1`: the lab's real gallery with its own drawn pictures (in place of the empty scene's place). */
  gallery?: ReactNode;
}) {
  const pages = makerStagesPages('event');
  const keys = pages.map((p) => p.key);
  const active = activeHubTab(tab, keys);
  const dayPart = (part: Exclude<FixedStyleScene, 'entourage'>): ReactNode => {
    const id = styleOf(part);
    /* 🧱 A day's part whose real block takes a look (`lib/block-looks.ts`): its mark right BEFORE the sample, inside
       the lab's own wrapper — as the real canvas puts it (`site-body.tsx` `sampleBlockMark`), so a look picked here
       lands on the block and not on the lab's padding. */
    const block = blockOfCanvas(`f:${part}`);
    return (
      <div className="border-t border-ink/10 px-4 py-8">
        {block ? <span hidden {...{ [BLOCK_MARK_ATTR]: block }} /> : null}
        <MakerDayPartStandIn part={part} styleId={id} styleName={sceneStylesOn(part, 'event', 'wedding').find((s) => s.id === id)?.name ?? null} />
      </div>
    );
  };
  /* The day's parts in the page's own order (`MAKER_STAGE_PAGES.event`, top to bottom). */
  const drawn: ReadonlyArray<readonly [string, ReactNode]> = [
    [
      'f:spotlight',
      <section key="spot" className="px-4 pt-6" data-lab-day="spotlight">
        <span className="flex items-center justify-between gap-4 rounded-2xl bg-cream/70 px-5 py-4 text-left shadow-sm">
          <span className="space-y-1">
            <span className="block font-mono text-[0.65rem] uppercase tracking-[0.2em] text-terracotta">Happening now</span>
            <span className="block font-serif text-lg text-ink">Watch the event live →</span>
          </span>
        </span>
      </section>,
    ],
    ['f:announcements', dayPart('announcements')],
    ['f:live_hub', dayPart('live_hub')],
    ['f:hero', given['f:hero']],
    ['w:schedule', given['w:schedule']],
    ['w:venue_map', given['w:venue_map']],
    ['w:dress_code', given['w:dress_code']],
    ['f:entourage', given['f:entourage']],
    [
      'w:our_photos',
      /* An empty scene's place: the Maker's canvas alone, as on the real page (`maker-empty-scene.tsx`). */
      /* 🖼 `lab_pictures=1`: the lab's real gallery (`gallery`), its pictures' effects tried here. */
      gallery ?? (maker ? (
        <div key="gallery" className="border-t border-ink/10 px-4 py-8" data-lab-scene="our_photos">
          <MakerEmptyScene type="our_photos" styleId={galleryStyle} />
        </div>
      ) : null),
    ],
    ['f:photos_of_you', dayPart('photos_of_you')],
    ['f:find_your_seat', dayPart('find_your_seat')],
    /* The guest's pass — the canvas's own stand-in, which draws its own marker. */
    /* 🧱 Its real block takes a look (`lib/block-looks.ts`): the block's mark first, then the Maker's marker, as the real
       canvas hands them (`site-body.tsx` `guestSceneMark`). */
    ['f:pass', <div key="pass" className="border-t border-ink/10 px-4 py-8"><MakerGuestScenes show={{ greeting: false, pass: true, rsvp: false }} when={greetingWhen('2026-12-12', 'day')} solemn={false} mark={(key) => <>{blockOfCanvas(key) ? <span hidden {...{ [BLOCK_MARK_ATTR]: blockOfCanvas(key) }} /> : null}{mark(key)}</>} /></div>],
  ];
  /* 👁 A SCENE THE COUPLE TICKED ONTO THE DAY ("What guests see" — the Message, the Love Story, the gallery…): The Day
     lists it, so it is drawn — after the day's own parts, on the page the one filing gives it. The lab drew a fixed
     set, so a ticked box showed nothing here. */
  const added = tiles.filter((k) => k.startsWith('w:') && !drawn.some(([d]) => d === k) && given[k]).map((k) => [k, given[k]] as const);
  const filled = new Set<string>();
  const byPage = new Map<string, ReactNode[]>();
  for (const [key, node] of [...drawn, ...added]) {
    if (!node) continue;
    /* 👁 A SCENE IS DRAWN ONLY WHERE THE DAY DRAWS IT — taken off The Day in the Maker or the table, it is gone here. */
    if (key.startsWith('w:') && !draws(key.slice(2) as WidgetType)) continue;
    /* 👁 A DAY PART THE COUPLE HID IS NOT DRAWN — the table's six fixed rows (`MAKER_FIXED_PART`: E-Gifts, the Entourage, the
       seat, Live, Photos of you). Its tile left the Day's list (`partsHiddenOn`), so its stand-in leaves the canvas, as on
       the real one (`site-body.tsx` `dayPartHere`). The lab drew these three whatever the table said (walk 2026-10-12). */
    if (key.startsWith('f:') && MAKER_FIXED_PART[key.slice(2) as MakerFixedKey] !== undefined && !tiles.includes(key)) continue;
    const page = makerStagesPageOf('event', key, keys);
    filled.add(page);
    byPage.set(page, [
      ...(byPage.get(page) ?? []),
      <div key={key} className="contents">
        {/* The pass draws its own marker; the March has none — the real page names it by its `#site-entourage` id alone. */}
        {key === 'f:pass' || key === 'f:entourage' ? null : mark(key)}
        {node}
      </div>,
    ]);
  }
  return (
    /* `pahina-in`: the mark the real page's one observer puts on a chapter once a guest has reached it
       (`pahina-motion.tsx`) — what a fixed block's timed Build in waits for (`lib/block-looks.ts`). The lab has no
       observer, so its pages are marked as reached: without it a block's Animate could never be seen here (M12). */
    <div className="sn-editorial pahina-in" data-lab-day-pages="">
      {keys.map((p) =>
        filled.has(p) ? (
          <div key={p} {...(paged ? { [HUB_TAB_ATTR]: p } : {})} hidden={paged && p !== active ? true : undefined}>
            {byPage.get(p)}
          </div>
        ) : paged ? (
          <div key={p} {...{ [HUB_TAB_ATTR]: p }} data-stages-page={p} hidden={p !== active ? true : undefined}>
            <MakerPageStandIn page={p} label={pages.find((x) => x.key === p)?.label ?? p} />
          </div>
        ) : null,
      )}
    </div>
  );
}
