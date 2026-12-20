/**
 * 👟 THE ONE SHOE DRAWING — a pair's side view, drawn from `ShoeFigureSpec` (lib/shoe-config.ts) and nothing else, so
 * every place that shows a design shows the same shoe. A flat 2D drawing in layers: the foot's outline behind, the
 * heel, the sole, the upper, its material, then the strap and the embellishment on top.
 *
 * The shoe keeps its real colours in light and dark (those are the colours being ordered); only the lines and the
 * foot's outline follow the theme (shoe-designer.module.css). No hooks: it draws on the server too.
 */
import type { ShoeFigureSpec } from '@/lib/shoe-config';
import css from './shoe-designer.module.css';

const W = 320;
const H = 220;
const GROUND = 186;
/** The ball of the foot, the front of the heel seat, the back of the shoe. */
const BALL = 112;
const SEAT = 212;
const BACK = 268;
const TOE_X: Record<ShoeFigureSpec['toe'], number> = { pointed: 26, almond: 38, round: 48, square: 50, peep: 42, open: 44 };

const n = (v: number) => Math.round(v * 10) / 10;

export function ShoeFigure({ spec, title, idBase = 'shoe' }: { spec: ShoeFigureSpec; title: string; idBase?: string }) {
  const closed = spec.build === 'laced' || spec.build === 'slip_on';
  const sole = spec.line === 'men' ? 5 : 3;
  const base = GROUND - sole * 2;
  /** The top of the sole at x: flat to the ball, then it climbs to the heel seat. */
  const footY = (x: number) => {
    if (x <= BALL) return base;
    if (x >= SEAT) return base - spec.lift;
    const t = (x - BALL) / (SEAT - BALL);
    return base - spec.lift * t * t * (3 - 2 * t);
  };
  const toeX = TOE_X[spec.toe] + (closed ? 4 : 0);
  const along = (from: number, to: number, dy = 0) => {
    const out: string[] = [];
    const step = from < to ? 8 : -8;
    for (let x = from; from < to ? x < to : x > to; x += step) out.push(`${n(x)},${n(footY(x) + dy)}`);
    out.push(`${n(to)},${n(footY(to) + dy)}`);
    return out.join(' L ');
  };
  const at = (x: number, up: number) => `${n(x)},${n(footY(x) - up)}`;

  const seatY = footY(BACK) + sole;
  const heel =
    spec.heelShape === 'wedge'
      ? `M ${BALL},${GROUND} L ${along(BALL, BACK, sole)} L ${BACK},${GROUND} Z`
      : spec.heelShape === 'block'
        ? `M ${SEAT + 8},${n(seatY)} L ${BACK + 1},${n(seatY)} L ${BACK - 1},${GROUND} L ${SEAT + 20},${GROUND} Z`
        : spec.heelShape === 'stiletto'
          ? `M ${SEAT + 14},${n(seatY)} L ${BACK + 1},${n(seatY)} L ${BACK - 3},${GROUND} L ${BACK - 9},${GROUND} Q ${SEAT + 32},${n(seatY + (GROUND - seatY) * 0.35)} ${SEAT + 14},${n(seatY)} Z`
          : `M ${SEAT + 4},${n(seatY)} L ${BACK + 1},${n(seatY)} L ${BACK + 1},${GROUND} L ${SEAT + 4},${GROUND} Z`;

  const toeTop = base - (spec.toe === 'pointed' ? 17 : closed ? 26 : 22);
  const toeFront = spec.toe === 'square' ? `M ${toeX},${base} L ${toeX},${n(toeTop + 6)} Q ${toeX + 1},${toeTop} ${toeX + 26},${n(toeTop - 2)}` : `M ${toeX},${base} C ${toeX - 2},${n(base - 12)} ${toeX + 12},${toeTop} ${toeX + 34},${n(toeTop - 2)}`;
  const open = spec.strap === 'slingback';
  const upper =
    spec.build === 'sandal'
      ? null
      : closed
        ? // Men's and boys' shoes: a closed upper that climbs the instep to an opening at the ankle.
          `${toeFront} C 110,${n(toeTop - 8)} 132,${n(footY(150) - 34)} ${at(158, 40)} Q ${at(190, 34)} ${at(BACK - 4, 48)} Q ${at(BACK + 5, 22)} ${at(BACK + 1, 0)} L ${along(BACK, toeX)} Z`
        : open
          ? // A slingback is cut away at the back: the upper ends at the waist and the strap carries on.
            `${toeFront} C 104,${n(toeTop - 6)} 114,${n(base - 30)} 120,${n(base - 30)} Q ${at(136, 12)} ${at(176, 15)} L ${at(182, 0)} L ${along(176, toeX)} Z`
          : `${toeFront} C 104,${n(toeTop - 6)} 114,${n(base - 30)} 120,${n(base - 30)} Q ${at(136, 10)} ${at(160, 13)} L ${at(214, 17)} Q ${at(250, 20)} ${at(BACK - 3, 45)} Q ${at(BACK + 5, 20)} ${at(BACK + 1, 0)} L ${along(BACK, toeX)} Z`;
  const toeBand = `M 70,${base} L 75,${n(base - 15)} Q 88,${n(base - 22)} 102,${n(base - 16)} L 106,${base} Z`;
  const counter = `M ${at(238, 0)} L ${at(241, 22)} Q ${at(256, 32)} ${at(BACK - 2, 38)} Q ${at(BACK + 5, 18)} ${at(BACK + 1, 0)} Z`;
  const pieces = upper ? [upper] : open ? [toeBand] : [toeBand, counter];

  // The foot's outline: what a strap holds on to. Closed shoes hide the foot, so they draw none.
  const foot = closed ? null : `M 226,34 C 226,96 ${at(206, 46)} ${at(172, 36)} L 122,${n(base - 26)} L 62,${n(base - 12)} Q 48,${n(base - 8)} 52,${base} L ${along(52, BACK)} Q ${at(BACK + 6, 26)} ${at(BACK - 4, 62)} L 262,34 Z`;

  const ankleY = footY(BACK) - 62;
  const ankle = `M ${BACK - 3},${n(ankleY + 2)} Q 246,${n(ankleY - 5)} 223,${n(ankleY + 4)}`;
  const backRise = spec.build === 'sandal' && open ? null : `M ${BACK - 3},${n(footY(BACK) - (spec.build === 'sandal' ? 38 : 45))} L ${BACK - 3},${n(ankleY + 2)}`;
  const throatY = spec.build === 'sandal' ? base - 20 : base - 30;
  const throatX = spec.build === 'sandal' ? 90 : 120;
  const straps: string[] = [];
  if (spec.strap === 'ankle' || spec.strap === 't_strap') {
    straps.push(ankle);
    if (backRise) straps.push(backRise);
  }
  if (spec.strap === 't_strap') straps.push(`M ${throatX},${n(throatY)} Q ${at(176, 50)} 224,${n(ankleY + 3)}`);
  if (spec.strap === 'slingback') straps.push(`M ${at(178, 14)} Q ${at(232, 30)} ${at(BACK + 1, 34)}`);
  if (spec.strap === 'across') straps.push(`M ${at(150, 12)} Q ${at(172, 56)} ${at(202, 16)}`);

  // Where an embellishment sits: on the toe box (the toe band of a sandal).
  const vx = spec.build === 'sandal' ? 88 : toeX + 46;
  const vy = spec.build === 'sandal' ? base - 15 : toeTop + 6;
  const fill = `${idBase}-fill`;
  const clip = `${idBase}-clip`;
  const lace = `${idBase}-lace`;

  return (
    <svg className={css.figure} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} data-shoe-figure={spec.type} data-shoe-heel={spec.heelShape}>
      <defs>
        <clipPath id={clip}>
          {pieces.map((d) => (
            <path key={d} d={d} />
          ))}
        </clipPath>
        <pattern id={lace} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle className={css.laceRing} cx="6" cy="6" r="4.2" />
          <circle className={css.laceDot} cx="6" cy="6" r="1.1" />
          <circle className={css.laceDot} cx="0" cy="0" r="1.1" />
          <circle className={css.laceDot} cx="12" cy="12" r="1.1" />
        </pattern>
        {spec.material === 'satin' || spec.material === 'leather' ? (
          <linearGradient id={fill} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0.2" className={css.sheenOff} />
            <stop offset={spec.material === 'satin' ? '0.45' : '0.5'} className={spec.material === 'satin' ? css.sheenSoft : css.sheenHard} />
            <stop offset={spec.material === 'satin' ? '0.75' : '0.58'} className={css.sheenOff} />
          </linearGradient>
        ) : spec.material === 'velvet' ? (
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.25" className={css.shadeOff} />
            <stop offset="1" className={css.shadeDeep} />
          </linearGradient>
        ) : spec.material === 'suede' ? (
          <pattern id={fill} width="4" height="4" patternUnits="userSpaceOnUse">
            <circle className={css.nap} cx="1" cy="1" r="0.6" />
            <circle className={css.nap} cx="3" cy="3" r="0.6" />
          </pattern>
        ) : spec.material === 'glitter' ? (
          <pattern id={fill} width="10" height="10" patternUnits="userSpaceOnUse">
            <circle className={css.sparkle} cx="2" cy="2" r="0.9" />
            <circle className={css.sparkle} cx="7" cy="5" r="1.1" />
            <circle className={css.sparkle} cx="4" cy="8" r="0.7" />
            <circle className={css.nap} cx="8" cy="1" r="0.8" />
            <circle className={css.nap} cx="1" cy="6" r="0.8" />
          </pattern>
        ) : null}
      </defs>

      {/* A child's pair is drawn smaller, standing on the same ground. */}
      <g transform={spec.line === 'kids' ? `translate(${W * 0.11} ${GROUND * 0.22}) scale(0.78)` : undefined}>
      <ellipse className={css.floor} cx={W / 2} cy={GROUND + 4} rx="132" ry="7" />
      {foot ? <path className={css.foot} d={foot} /> : null}

      <g data-shoe-layer="heel">
        <path d={heel} fill={spec.line === 'women' || spec.type === 'mary_jane' ? spec.hex : spec.soleHex} />
        <path className={css.heelShade} d={heel} />
      </g>
      <path data-shoe-layer="sole" d={`M ${along(toeX, BACK, sole)}`} fill="none" stroke={spec.soleHex} strokeWidth={sole * 2} strokeLinecap="round" strokeLinejoin="round" />
      <path className={css.soleEdge} d={`M ${along(toeX, BACK, sole * 2)}`} />

      <g data-shoe-layer="upper">
        {pieces.map((d) => (
          <path key={d} d={d} fill={spec.hex} />
        ))}
        <g clipPath={`url(#${clip})`}>
          {spec.material === 'lace' ? <rect width={W} height={H} fill={`url(#${lace})`} /> : <rect width={W} height={H} fill={`url(#${fill})`} />}
          {spec.embellishment === 'lace_overlay' ? <rect data-shoe-embellishment="lace_overlay" width={spec.build === 'sandal' ? W : 150} height={H} fill={`url(#${lace})`} /> : null}
        </g>
        {pieces.map((d) => (
          <path key={d} className={css.edge} d={d} />
        ))}
        {spec.toe === 'peep' && upper ? <ellipse className={css.peep} cx={toeX + 5} cy={base - 6} rx="6" ry="4.5" /> : null}
      </g>

      {closed ? (
        <g data-shoe-layer="detail" className={css.seam}>
          {spec.type === 'oxford' ? <path d={`M ${toeX + 38},${n(toeTop - 3)} Q ${toeX + 46},${n(base - 12)} ${toeX + 40},${base}`} /> : null}
          {spec.type === 'derby' ? <path d={`M ${at(146, 36)} Q ${at(150, 14)} ${at(178, 2)}`} /> : null}
          {spec.build === 'laced'
            ? [0, 1, 2, 3].map((i) => <path key={i} className={css.laceTie} d={`M ${n(126 + i * 9)},${n(footY(150) - 27 - i * 3.4)} l 9,7`} />)
            : null}
          {spec.type === 'loafer' || spec.type === 'kids_loafer' ? <path className={css.band} d={`M ${at(120, 24)} L ${at(146, 38)}`} stroke={spec.hex} /> : null}
          {spec.type === 'monk_strap' ? (
            <>
              <path className={css.band} d={`M ${at(128, 30)} Q ${at(152, 30)} ${at(176, 10)}`} stroke={spec.hex} />
              <rect className={css.metal} x={n(168)} y={n(footY(172) - 22)} width="11" height="11" rx="2" />
            </>
          ) : null}
        </g>
      ) : null}

      {straps.length ? (
        <g data-shoe-layer="strap" data-shoe-strap={spec.strap}>
          {straps.map((d) => (
            <path key={d} className={css.strap} d={d} stroke={spec.hex} />
          ))}
          {straps.map((d) => (
            <path key={`${d}-e`} className={css.strapEdge} d={d} />
          ))}
          {spec.strap === 'ankle' || spec.strap === 't_strap' ? <circle className={css.metal} cx="236" cy={n(ankleY - 1)} r="3" /> : null}
        </g>
      ) : null}

      {spec.embellishment === 'crystals' ? (
        <g data-shoe-embellishment="crystals">
          {[[0, 0, 5], [-9, 3, 3.4], [9, 3, 3.4], [-4, -6, 3], [5, -6, 3]].map(([dx, dy, r]) => (
            <rect key={`${dx}-${dy}`} className={css.gem} x={n(vx + dx! - r!)} y={n(vy + dy! - r!)} width={r! * 2} height={r! * 2} transform={`rotate(45 ${n(vx + dx!)} ${n(vy + dy!)})`} />
          ))}
        </g>
      ) : null}
      {spec.embellishment === 'pearls' ? (
        <g data-shoe-embellishment="pearls">
          {[-16, -8, 0, 8, 16].map((dx) => (
            <circle key={dx} className={css.pearl} cx={n(vx + dx)} cy={n(vy + Math.abs(dx) * 0.12)} r="3.2" />
          ))}
        </g>
      ) : null}
      {spec.embellishment === 'bow' ? (
        <g data-shoe-embellishment="bow">
          <path className={css.trim} d={`M ${n(vx)},${n(vy)} l -15,-8 v 16 Z M ${n(vx)},${n(vy)} l 15,-8 v 16 Z`} fill={spec.hex} />
          <circle className={css.trim} cx={n(vx)} cy={n(vy)} r="3.4" fill={spec.hex} />
        </g>
      ) : null}
      {spec.embellishment === 'buckle' ? (
        <g data-shoe-embellishment="buckle">
          <rect className={css.metal} x={n(vx - 8)} y={n(vy - 7)} width="16" height="14" rx="2.5" />
          <path className={css.metal} d={`M ${n(vx)},${n(vy - 7)} v 14`} />
        </g>
      ) : null}
      {spec.embellishment === 'embroidery' ? (
        <g data-shoe-embellishment="embroidery" className={css.thread}>
          <path d={`M ${n(vx - 20)},${n(vy + 4)} q 10,-12 20,-4 q 10,8 20,-4`} />
          {[-12, 0, 12].map((dx) => (
            <circle key={dx} cx={n(vx + dx)} cy={n(vy - 3 + (dx === 0 ? 4 : 0))} r="1.8" />
          ))}
        </g>
      ) : null}
      </g>
    </svg>
  );
}
