import { DoorOpen, Eye, Info, MapPin, Truck } from 'lucide-react';
import { formatWallClock } from '@/lib/schedule-datetime-local';
import { formatCount } from '@/lib/format-number';
import { doorPoint } from '@/lib/seat-plan-engine';
import { frameHeight, frameLeft, frameTop, frameWidth } from '@/lib/supplier-cocktail-room';
import {
  mealsOf,
  supplierMapOf,
  supplierPlanOf,
  tableUnits,
  type Plan,
  type PlanObject,
} from '@/lib/supplier-seat-plan';
import { PlanPoster } from '@/app/_components/plan-poster';
import { ShopPill } from '@/app/vendor-dashboard/_components/kit';
import { PartList, PartNote, PartRow, PartSec, PartText, setTwo } from '@/app/vendor-dashboard/_components/set-two/parts';
import { ReadFailedBody } from '@/app/vendor-dashboard/_components/set-two/read-failed';
import { TheirEventPart } from '@/app/vendor-dashboard/_components/set-two/their-event-line';

const ROUTE = '/vendor-dashboard/clients/[eventId]/seat-plan';
const COLUMN = 'mx-auto w-full tab:max-w-5xl';

export type { Plan } from '@/lib/supplier-seat-plan';

const MEAL_LABELS: Record<string, string> = {
  beef: 'Beef',
  chicken: 'Chicken',
  fish: 'Fish',
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  kids: 'Kids',
  no_preference: 'No pref.',
  unspecified: 'Not specified yet',
};

/** ⏱ A schedule time is the venue wall clock — read its digits, never re-zone. */
function fmtWindowTime(iso: string | null): string | null {
  if (!iso) return null;
  return formatWallClock(iso) || null;
}

/**
 * 🏛 A mark drawn ON the map's edge (a door on the outermost wall, a booth against it) keeps its whole self on the map:
 * its centre is held `px` inside each edge, whatever the screen's width. The place on the plan is unchanged.
 */
const onMap = (pct: number, px: number) => `clamp(${px}px, ${pct}%, calc(100% - ${px}px))`;

/**
 * 🏛 Near a side a pin's name hangs inward, as the guest's map hangs a stall (`wayfinding-map.tsx`): its edge lines up
 * with the circle's, so the map's edge never cuts it. The circle itself stays on its spot.
 */
function pinNameHang(left: number): string {
  if (left < 18) return 'translate-x-[calc(50%_-_14px)]';
  if (left > 82) return '-translate-x-[calc(50%_-_14px)]';
  return '';
}

function PinMarker({ o, left, top }: { o: PlanObject; left: number; top: number }) {
  return (
    <div
      className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center ${o.is_mine ? 'z-10' : ''}`}
      // The circle stays whole at a side; the circle and its name stay whole at the top and the bottom.
      style={{ left: onMap(left, 14), top: onMap(top, 21) }}
      title={o.vendor_name ? `${o.label} · ${o.vendor_name}` : o.label}
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full border text-sn-2xs font-semibold shadow-sm ${
          o.is_mine
            ? 'border-transparent bg-sn-accent text-sn-on-accent shadow-[0_0_0_3px_var(--surface-soft)]'
            : 'border-[color:var(--m-line)] bg-[rgb(var(--sn-frame-bg))] text-[color:var(--m-slate-2)]'
        }`}
      >
        {o.is_mine ? 'YOU' : '•'}
      </span>
      <span
        data-pin-name=""
        className={`mt-0.5 max-w-24 truncate rounded bg-[rgb(var(--sn-frame-bg))] px-1 text-sn-3xs font-semibold leading-tight text-ink ${pinNameHang(left)}`}
      >
        {o.label}
      </span>
    </div>
  );
}



/**
 * The seat plan, built to the approved locked-parts frame d ("Seats, view only", 21 Nov 2026) and the set-two parity
 * table: the shipped words in the top block with the eye pill "View only", "You can look, not move.", your pins in the
 * accent (pin only — no tinted tables, decided 4), every landmark, the cocktail window under the map, and the tables
 * as rows with their covers. Drawn from the page's read (the lab draws it from fixtures).
 */
export function SeatPlanBody({ eventId, eventName, plan }: { eventId: string; eventName: string | null; plan: Plan }) {
  const placed = plan.tables.filter((t) => t.x !== null && t.y !== null);
  const totalSeated = plan.tables.reduce((n, t) => n + t.seated, 0);
  // A7-16: the engine's plan — its room (sized, or the default room), its doors on their walls, its tables.
  const drawn = supplierPlanOf(plan);
  // 🏛 U12: the frame (the hall AND the foyer), the venue parts, the dance floor's shape, each booth's footprint — the
  // hosts' drawing. Every place below is hall percent, put on the frame by L / T / Wd / Ht.
  const map = supplierMapOf(plan);
  const f = map.frame;
  const L = (x: number) => frameLeft(f, x);
  const T = (y: number) => frameTop(f, y);
  const Wd = (w: number) => frameWidth(f, w);
  const Ht = (h: number) => frameHeight(f, h);
  const box = (x: number, y: number, w: number, h: number) => ({ left: `${L(x)}%`, top: `${T(y)}%`, width: `${Wd(w)}%`, height: `${Ht(h)}%` });
  const parts = map.parts;
  const dance = map.dance;
  const seatedById = Object.fromEntries(placed.map((t) => [t.table_id, t.seated]));
  const doorAt = (id: string) => {
    const d = drawn.doors.find((x) => x.id === id);
    if (!d) return null;
    // The door sits ON its wall; its word pill is kept inside the frame so it is never clipped.
    const p = doorPoint(d);
    const inside = (v: number) => Math.min(92, Math.max(8, v));
    return { x: inside(p.x), y: inside(p.y) };
  };
  const entranceAt = doorAt('entrance');
  const serviceAt = doorAt('service');
  const units = tableUnits([...placed, ...plan.tables.filter((t) => t.x === null || t.y === null)]);
  const objects = plan.objects ?? [];
  const myPins = objects.filter((o) => o.is_mine);
  const cocktail = plan.cocktail;
  const cocktailWindow = cocktail?.window
    ? `${cocktail.window.label}${fmtWindowTime(cocktail.window.start_at) ? ` · ${fmtWindowTime(cocktail.window.start_at)}${fmtWindowTime(cocktail.window.end_at) ? `–${fmtWindowTime(cocktail.window.end_at)}` : ''}` : ''}`
    : null;
  const showMap = placed.length > 0 || cocktail !== null || objects.length > 0;

  return (
    <TheirEventPart
      column={COLUMN}
      mark="seat-plan"
      route={ROUTE}
      eventId={eventId}
      eventName={eventName}
      title="Seats"
      end={
        <ShopPill tone="action">
          <Eye aria-hidden className="h-3 w-3" />
          View only
        </ShopPill>
      }
      intro={
        <p>
          The hosts&rsquo; published floor plan — {plan.tables.length} tables, {formatCount(totalSeated)} guests
          seated. Counts only; guest names stay private.
        </p>
      }
    >
      {myPins.length > 0 ? (
        <PartNote tone="accent" icon={MapPin}>
          <strong>Your spot:</strong>{' '}
          {myPins
            .map((p) => `${p.label} — ${p.zone === 'cocktail' ? (cocktail?.label ?? 'cocktail area') : 'reception room'}`)
            .join(' · ')}
        </PartNote>
      ) : null}

      {/* Floor map — one blueprint: reception room + the cocktail/waiting area. 🏛 U12: framed on the hall AND the
          cocktail room, so a foyer below the hall and every booth in it are drawn whole; the six venue parts are drawn
          as the hosts' plan draws them (drawing `seat_plan_venue_parts_2026-12-05`). Read-only: nothing here moves. */}
      {/* (1) Each section's name just over the back wall, as the hosts' plan writes it — on its own line, so no booth,
          stage or table ever covers it. */}
      {showMap && parts && parts.sections.length > 0 ? (
        <div aria-hidden className="relative mx-3 mt-2 h-4 tab:mx-0" data-seat-plan-sections="">
          {parts.sections.map((sc) => (
            <span
              key={`sc-${sc.x0}`}
              data-seat-plan-part="section"
              className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap text-sn-3xs font-semibold uppercase tracking-wide text-ink/55"
              style={{ left: `${L((sc.x0 + sc.x1) / 2)}%` }}
            >
              {sc.name}
            </span>
          ))}
        </div>
      ) : null}
      {showMap ? (
        <div
          className={`relative mx-3 overflow-hidden rounded-[var(--m-r-md)] bg-[rgb(var(--sn-frame-bg))] shadow-[var(--sn-frame-shadow-tile)] tab:mx-0 ${
            parts && parts.sections.length > 0 ? 'mt-1' : 'mt-2'
          }`}
          style={{ aspectRatio: `${f.aspect}` }}
          data-seat-plan-map=""
          data-seat-plan-frame={f.minX < 0 || f.minY < 0 || f.maxX > 100 || f.maxY > 100 ? 'hall-and-room' : 'hall'}
        >
          {/* A7-16: the walls, doors and tables are the engine's own drawing — the hosts' picture, chairs filled as seated.
              It fills the hall's own box on the frame, so a room beside it never squeezes it. A table a free board left
              past the walls is drawn there (the frame holds it, as the A3 does), never cut at the hall's box. */}
          <div className="absolute" style={box(0, 0, 100, 100)} data-seat-plan-hall="">
            <PlanPoster plan={drawn} roomName="Reception room" seated={seatedById} className="absolute inset-0 h-full w-full overflow-visible text-ink/70" />
          </div>
          {/* (1) The hall's sections: a line at each divider (dashed open, solid closed); the names are over the map. */}
          {parts?.dividers.map((dv) => (
            <span
              key={dv.id}
              aria-hidden
              data-seat-plan-part="divider"
              data-divider-open={dv.open ? '' : undefined}
              className={`pointer-events-none absolute block -translate-x-1/2 border-l-2 border-ink/40 ${dv.open ? 'border-dashed' : 'border-solid'}`}
              style={{ left: `${L(dv.at)}%`, top: `${T(0)}%`, height: `${Ht(100)}%` }}
            />
          ))}
          <div
            className="absolute flex items-center justify-center rounded-[var(--m-r-sm)] bg-[color:var(--surface-soft)] text-sn-3xs font-bold uppercase tracking-wider text-[rgb(var(--color-link))]"
            style={box(plan.stage.x - plan.stage.w / 2, plan.stage.y - plan.stage.h / 2, plan.stage.w, plan.stage.h)}
          >
            Stage
          </div>
          {dance ? (
            // 💃 Venue part 4: a Round floor is a circle across its shorter side; a Raised one stands out and says its height.
            <div
              data-dance-shape={dance.round ? 'round' : 'rect'}
              data-dance-raised={dance.raiseM !== null ? '' : undefined}
              className={`absolute flex flex-col items-center justify-center text-sn-3xs font-bold uppercase tracking-wider text-[color:var(--m-slate-2)] [container-type:size] ${
                dance.round ? 'rounded-full' : 'rounded-[var(--m-r-sm)]'
              } ${dance.raiseM !== null ? 'border-2 border-[color:var(--m-line)] bg-[color:var(--surface-soft)] shadow-[var(--sn-frame-shadow-tile)]' : 'border border-dashed border-[color:var(--m-line)]'}`}
              style={box(dance.x, dance.y, dance.w, dance.h)}
            >
              {/* The words fit the floor as drawn, as the hosts' plan words it: a phone's small floor says "Dance", a
                  roomy one the whole name and its height — never words spilling over the tables beside it. */}
              <span data-dance-words="short" className="[@container(min-width:96px)]:hidden">
                Dance
              </span>
              <span data-dance-words="long" className="hidden [@container(min-width:96px)]:inline">
                Dance floor
              </span>
              {dance.raiseM !== null ? (
                <span data-dance-words="raised" className="hidden font-semibold normal-case tracking-normal [@container(min-width:96px)]:inline">
                  Raised {dance.raiseM} m
                </span>
              ) : null}
            </div>
          ) : null}
          {entranceAt ? (
            <span
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-1.5 py-0.5 text-sn-3xs font-bold ${setTwo.mapPill}`}
              style={{ left: `${L(entranceAt.x)}%`, top: `${T(entranceAt.y)}%` }}
            >
              Entrance
            </span>
          ) : null}
          {serviceAt ? (
            <span
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgb(var(--color-ok))] px-1.5 py-0.5 text-sn-3xs font-bold text-[rgb(var(--sn-frame-bg))]"
              style={{ left: `${L(serviceAt.x)}%`, top: `${T(serviceAt.y)}%` }}
            >
              Service
            </span>
          ) : null}
          {cocktail ? (
            <div
              className="absolute flex items-start justify-start rounded-[var(--m-r-md)] border-2 border-dashed border-sn-accent/60 bg-[color:var(--surface-soft)] p-1.5 text-sn-3xs font-bold uppercase tracking-wider text-sn-accent"
              style={box(cocktail.x - cocktail.w / 2, cocktail.y - cocktail.h / 2, cocktail.w, cocktail.h)}
            >
              {cocktail.label}
            </div>
          ) : null}
          {/* (5) Tunnels, as the hosts' plan draws them (`venue-parts-layer.tsx`, drawing v4): two side walls, a rib every
              metre, the roof's dashed ridge down its length — clearly not a door; its name and size run along it once
              the drawn walk is long enough to hold them. */}
          {parts?.tunnels.map((t) => (
            <div
              key={t.id}
              aria-hidden
              data-seat-plan-part="tunnel"
              className="pointer-events-none absolute bg-terracotta/[0.1] [container-type:size]"
              style={box(t.x, t.y, t.w, t.h)}
            >
              <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${t.w} ${t.h}`} preserveAspectRatio="none">
                {Array.from({ length: Math.max(0, Math.ceil(t.lengthM) - 1) }, (_, i) => (i + 1) / t.lengthM).map((at) =>
                  t.along === 'y' ? (
                    <line key={at} data-tunnel-rib="" x1={0} y1={at * t.h} x2={t.w} y2={at * t.h} vectorEffect="non-scaling-stroke" strokeWidth={1} className="stroke-ink/25" />
                  ) : (
                    <line key={at} data-tunnel-rib="" x1={at * t.w} y1={0} x2={at * t.w} y2={t.h} vectorEffect="non-scaling-stroke" strokeWidth={1} className="stroke-ink/25" />
                  ),
                )}
                {t.along === 'y' ? (
                  <>
                    <line x1={0} y1={0} x2={0} y2={t.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className="stroke-ink/70" />
                    <line x1={t.w} y1={0} x2={t.w} y2={t.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className="stroke-ink/70" />
                    <line x1={t.w / 2} y1={0} x2={t.w / 2} y2={t.h} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="4 3" className="stroke-ink/50" />
                  </>
                ) : (
                  <>
                    <line x1={0} y1={0} x2={t.w} y2={0} vectorEffect="non-scaling-stroke" strokeWidth={3} className="stroke-ink/70" />
                    <line x1={0} y1={t.h} x2={t.w} y2={t.h} vectorEffect="non-scaling-stroke" strokeWidth={3} className="stroke-ink/70" />
                    <line x1={0} y1={t.h / 2} x2={t.w} y2={t.h / 2} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="4 3" className="stroke-ink/50" />
                  </>
                )}
              </svg>
              {/* The size is a second line under the word, so the label is as long as its longer line and stays inside
                  the walk (beside the word it ran ~93 px — past an 87 px tunnel and under its door's mark). */}
              <span className="absolute inset-0 flex items-center justify-center">
                <span
                  className={`hidden flex-col items-center whitespace-nowrap rounded-sm bg-[rgb(var(--sn-frame-bg))] px-1 text-sn-3xs font-semibold uppercase leading-tight tracking-wide text-terracotta ${
                    t.along === 'y' ? '-rotate-90 [@container(min-height:48px)]:flex' : '[@container(min-width:48px)]:flex'
                  }`}
                >
                  <span>Tunnel</span>
                  <span
                    data-tunnel-size=""
                    className={`hidden normal-case tabular-nums text-ink/70 ${
                      t.along === 'y' ? '[@container(min-height:72px)_and_(min-width:28px)]:block' : '[@container(min-width:72px)_and_(min-height:28px)]:block'
                    }`}
                  >
                    {`${t.widthM} × ${t.lengthM} m`}
                  </span>
                </span>
              </span>
            </div>
          ))}
          {/* (3) Standing tables, coffee tables and loose chairs — each at its own kind's size. Drawn, never a seat. */}
          {parts?.pieces.map((pc) => (
            <span
              key={pc.id}
              aria-hidden
              title={pc.label}
              data-seat-plan-part="piece"
              data-floor-piece={pc.kind}
              className={`pointer-events-none absolute block min-h-1.5 min-w-1.5 -translate-x-1/2 -translate-y-1/2 border-2 border-ink/30 bg-[rgb(var(--sn-frame-bg))] ${
                pc.shape === 'round' ? 'rounded-full' : pc.kind === 'chair' ? 'rounded-sm border-t-4' : 'rounded-sm'
              }`}
              style={{ left: `${L(pc.x)}%`, top: `${T(pc.y)}%`, width: `${Wd(pc.w)}%`, height: `${Ht(pc.h)}%` }}
            />
          ))}
          {/* Each booth's footprint — the couple's size and shape (round is one size across), under its pin. */}
          {objects.map((o) => {
            const fp = map.booths[o.object_id];
            return fp ? (
              <span
                key={`fp-${o.object_id}`}
                aria-hidden
                data-seat-plan-booth-shape={fp.shape}
                className={`pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2 border border-ink/25 bg-[color:var(--m-paper-2)] ${
                  fp.shape === 'round' ? 'rounded-full' : 'rounded-sm'
                }`}
                style={{ left: `${L(o.x)}%`, top: `${T(o.y)}%`, width: `${Wd(fp.w)}%`, height: `${Ht(fp.h)}%` }}
              />
            ) : null;
          })}
          {/* (2) Every door, on its wall at its width — a Main door in the accent, a Service door in ink, its mark on it.
              Over the other suppliers' booth pins (z-[5]), as the hosts' plan keeps every door on top: a caterer's
              Service door is never hidden under the LED wall's pin. Only this supplier's own pin (z-10) is above it.
              A door on the outermost wall keeps its whole bar on the map, as its mark does (`onMap`). */}
          {parts?.doors.map((d) => {
            const main = d.kind === 'main';
            const Icon = main ? DoorOpen : Truck;
            return (
              <span key={d.id} className="contents">
                <span
                  aria-hidden
                  data-seat-plan-part="door"
                  data-door-kind={d.kind}
                  className={`pointer-events-none absolute z-[5] block ${main ? 'bg-sn-accent' : 'bg-ink/60'}`}
                  style={
                    d.horizontal
                      ? { left: `${L(d.x - d.span / 2)}%`, top: onMap(T(d.y), 2), width: `${Wd(d.span)}%`, height: 4, transform: 'translateY(-50%)' }
                      : { left: onMap(L(d.x), 2), top: `${T(d.y - d.span / 2)}%`, height: `${Ht(d.span)}%`, width: 4, transform: 'translateX(-50%)' }
                  }
                />
                <span
                  role="img"
                  aria-label={main ? 'Main door' : 'Service door'}
                  title={main ? 'Main door' : 'Service door'}
                  data-door-chip=""
                  className="absolute z-[5] inline-flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[color:var(--m-line)] bg-[rgb(var(--sn-frame-bg))] p-0.5"
                  style={{ left: onMap(L(d.x), 10), top: onMap(T(d.y), 10) }}
                >
                  <Icon aria-hidden className={`h-3 w-3 ${main ? 'text-sn-accent' : 'text-ink/60'}`} />
                </span>
              </span>
            );
          })}
          {/* (6) The truss overhead: a frame of two chords, see-through, drawn over the tables that stand under it. */}
          {parts?.trusses.map((t) => (
            <div key={t.id} aria-hidden data-seat-plan-part="truss" className="pointer-events-none absolute [container-type:size]" style={box(t.x, t.y, t.w, t.h)}>
              <div className="absolute inset-0 border-2 border-ink/45" />
              <div className="absolute inset-[6%] border border-ink/25" />
              <span className="absolute bottom-0 left-0 hidden whitespace-nowrap rounded-sm bg-[rgb(var(--sn-frame-bg))] px-1 text-sn-3xs font-semibold text-ink/70 [@container(min-width:72px)]:inline">
                Truss
              </span>
            </div>
          ))}
          {objects.map((o) => (
            <PinMarker key={o.object_id} o={o} left={L(o.x)} top={T(o.y)} />
          ))}
        </div>
      ) : null}

      <PartNote icon={Info}>You can look, not move. Tables stay where the hosts put them.</PartNote>

      {cocktailWindow ? (
        <PartText>
          <strong>{cocktail?.label}</strong> · live during {cocktailWindow}
        </PartText>
      ) : null}

      {/* The tables, as rows — the same row as every list */}
      <PartSec>{plan.dietary_included ? 'Covers per table' : 'Tables'}</PartSec>
      {plan.dietary_included &&
      units.some((u) => {
        const seated = u.members.reduce((n, m) => n + m.src.seated, 0);
        const meals = mealsOf(u.members.map((m) => m.src));
        return meals !== null && Object.values(meals).reduce((n, v) => n + v, 0) < seated;
      }) ? (
        // A7-17: the covers add up to fewer than "seated" on some tables — say why, so the caterer does not plate short.
        <PartNote icon={Info}>
          Covers leave out seated guests the hosts did not count for you, so a table&rsquo;s covers can be fewer than its seated guests.
        </PartNote>
      ) : null}
      <PartList>
        {units.map((u) => {
          const members = u.members.map((m) => m.src);
          const seated = members.reduce((n, m) => n + m.seated, 0);
          const meals = plan.dietary_included ? mealsOf(members) : null;
          const joined = u.isLinked && members.length > 1 ? ` · ${members.map((m) => m.label).join(' & ')}` : '';
          const notPlaced = members.every((m) => m.x === null || m.y === null) ? ' · not placed on the map yet' : '';
          return (
            <PartRow
              key={u.key}
              title={u.label}
              sub={`${formatCount(seated)} of ${formatCount(u.capacity)} seated${notPlaced}${joined}`}
              end={
                meals ? (
                  <span className="flex max-w-[55%] flex-wrap justify-end gap-1">
                    {Object.entries(meals)
                      .sort((a, b) => b[1] - a[1])
                      .map(([pref, n]) => (
                        <ShopPill key={pref}>
                          {MEAL_LABELS[pref] ?? pref} · {n}
                        </ShopPill>
                      ))}
                  </span>
                ) : null
              }
            />
          );
        })}
      </PartList>
    </TheirEventPart>
  );
}

/** The plan could not be read (Honest state · new): the shell and the title stay, and say so. */
export function SeatPlanReadFailed({ eventId, eventName }: { eventId: string; eventName: string | null }) {
  return (
    <TheirEventPart column={COLUMN} mark="seat-plan" route={ROUTE} eventId={eventId} eventName={eventName} title="Seats">
      <ReadFailedBody mark="seat-plan">We couldn&rsquo;t load the hosts&rsquo; floor plan right now.</ReadFailedBody>
    </TheirEventPart>
  );
}
/** The hosts haven't shared the seats yet: the page stays where it is and says so. */
export function SeatPlanNotShared({ eventId, eventName }: { eventId: string; eventName: string | null }) {
  return (
    <TheirEventPart column={COLUMN} mark="seat-plan" route={ROUTE} eventId={eventId} eventName={eventName} title="Seats">
      <PartText>The hosts haven&rsquo;t shared the seats yet. They show here once they do.</PartText>
    </TheirEventPart>
  );
}
