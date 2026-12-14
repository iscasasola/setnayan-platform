'use client';

import { useContext, useId, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ChevronRight, Gift, Share, X } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { InSheet } from '@/app/_components/sheet';
import { useRiseClose } from '@/app/_components/rise/rise-screen';
import { ShopDoorScreen } from '@/app/vendor-dashboard/_components/shop-door-screen';
import { layerHolder } from '@/lib/use-back-closes';
import { routes } from '@/lib/routes';
import { BADGE_ART_H, BADGE_ART_W, badgeArtFit, type ShelfTile } from '@/lib/shop-badge-shelf';
import { verifiedV84Svg } from '@/lib/verified-v84-art';
import { SHARE_LATER, awardShareHref, awardStage, sealArtHref, type AwardArt, type AwardId, type AwardsModel, type AwardStage } from '@/lib/shop-awards';
import s from './awards.module.css';

/**
 * 🏆 THE AWARD PIECES (owner 14 Dec 2026: *"Dark stage, build the awards now"*; drawing
 * `build-sessions/2026-12-14-awards/awards.html`, frames 1–4).
 *
 *   · `FittedArt` — a v84 picture placed by its MEASURED art box (`badgeArtFit`, owner 18 Nov): the drawn badge fills
 *     its square, centred;
 *   · `AwardArtView` — any award's approved art, LIT when earned, UNLIT when not (the same file under one filter —
 *     `awards.module.css` `.unlit`); `BadgeArt` is the same for a shelf tile (the Toolkit's badge rows);
 *   · `AwardStageScreen` — THE ONE VIEW a tapped award opens, badge or seal, on the DARK stage (the dark set on one
 *     element, `.sn-dark-scope`). It replaces the three the badge row used to open (the award kit's badge full screen,
 *     the Verified full screen and the risen locked sheet — the couples' shop page keeps the kit's full screens).
 *     The big art starts unlit and lights up over Rise (700 ms) on Settle — opacity and scale only; Reduce Motion
 *     opens it already lit. Then: tier + name · what was achieved · one sentence · "It gave you · <date>" · the row
 *     of all tiers (a seal: the five seals) · Share. A tier not reached: big and unlit, what it takes, the progress,
 *     what it gives, and no Share ("You can share it once you earn it.").
 *
 * The stage opens through the ONE Shop door (`ShopDoorScreen`): risen full screen on a phone, the 440 right panel from
 * 701. 🔒 lib/shop-awards.test.ts · lib/shop-badge-shelf.test.ts (5, 7, 8) · lib/card-locked-medals.test.ts (5)
 */

/** A v84 picture placed by its measured art box: the drawn badge fills a `box` square, centred both ways. */
export function FittedArt({
  src,
  box,
  style,
  className,
  ...rest
}: {
  src: string;
  box: number;
  style?: CSSProperties;
  className?: string;
  loading?: 'lazy';
  'data-badge-img'?: string;
}) {
  const fit = badgeArtFit(src, box);
  return (
    <span className="relative block" style={{ width: box, height: box }} data-badge-art-box="">
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size static picture; next/image adds JS for nothing here */}
      <img
        src={src}
        width={BADGE_ART_W}
        height={BADGE_ART_H}
        decoding="async"
        alt=""
        className={className}
        style={
          fit
            ? { position: 'absolute', left: fit.left, top: fit.top, width: fit.width, maxWidth: 'none', height: 'auto', ...style }
            : { width: box, height: 'auto', ...style }
        }
        {...rest}
      />
    </span>
  );
}

/** Any award's approved art in a `box` square: lit, or the same art unlit. */
export function AwardArtView({ art, box, lit, uid }: { art: AwardArt; box: number; lit: boolean; uid: string }) {
  const look = lit ? undefined : s.unlit;
  if (art.kind === 'tier') return <FittedArt src={art.src} box={box} loading="lazy" className={look} data-badge-img={`${art.family}-${art.tier}`} />;
  if (art.kind === 'verified') {
    return (
      <span
        className={`block ${look ?? ''}`}
        style={{ width: box, height: box }}
        // trusted: the approved v84 art from a constant (lib/verified-v84-art.ts), never user text
        dangerouslySetInnerHTML={{ __html: verifiedV84Svg({ uid: `aw-${uid}`, size: box, word: box > 40 }) }}
        data-award-art="verified"
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the v84 seal art, served once and cached; next/image adds JS for nothing
    <img
      src={sealArtHref(art.seal, art.year)}
      width={box}
      height={box}
      alt=""
      loading="lazy"
      decoding="async"
      className={`block object-contain ${look ?? ''}`}
      style={{ width: box, height: box }}
      data-award-art={art.seal}
    />
  );
}

/** A shelf tile's picture (the Toolkit's badge rows): the tier reached, or Bronze unlit before it; Verified is the blue check. */
export function BadgeArt({ tile, size }: { tile: ShelfTile; size: number }) {
  const earned = tile.state === 'earned';
  // ONE visual size for every badge: the Verified check's (0.9 of the slot), so no badge reads smaller than another.
  const box = Math.round(size * 0.9);
  const art: AwardArt = tile.src && tile.family ? { kind: 'tier', family: tile.family, tier: tile.tier ?? 1, src: tile.src } : { kind: 'verified' };
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }} data-badge-art="" data-badge-lit={earned ? '' : undefined}>
      <AwardArtView art={art} box={box} lit={earned} uid={`row-${tile.key}`} />
    </span>
  );
}

/** Which award the stage shows: an id, and for a badge the tier (null = the one reached, else Bronze). */
export type AwardAt = { id: AwardId; tier: number | null };

/** The one view a tapped award opens — the dark stage, through the Shop door. */
export function AwardStageScreen({ model, at: first, shopName, onClose, onMove }: { model: AwardsModel; at: AwardAt; shopName: string; onClose: () => void; onMove?: (at: AwardAt) => void }) {
  const [at, setAt] = useState<AwardAt>(first);
  const stage = awardStage(model, at.id, at.tier);
  if (!stage) return null;
  const move = (next: AwardAt) => {
    setAt(next);
    onMove?.(next);
  };
  return (
    <ShopDoorScreen bare={stage.title} onClose={onClose} data="award-stage" fill>
      <StageBody stage={stage} shopName={shopName} onClose={onClose} onMove={move} />
    </ShopDoorScreen>
  );
}

function StageBody({ stage, shopName, onClose, onMove }: { stage: AwardStage; shopName: string; onClose: () => void; onMove: (at: AwardAt) => void }) {
  const hid = useId();
  const riseClose = useRiseClose();
  // On a phone the ✕ steps out as the rise's own close. In the 701+ panel the Sheet draws its own ✕ (one ✕, never two);
  // outside both (a lab), it goes back through the layer's entry.
  const inPanel = useContext(InSheet) && riseClose === null;
  const close = riseClose ?? (() => (layerHolder(window.history.state) ? window.history.back() : onClose()));
  const key = `${stage.id}-${stage.tier ?? 0}`;
  return (
    <div className={`${s.stage} sn-dark-scope flex min-h-full flex-1 flex-col overflow-y-auto bg-cream pb-[max(env(safe-area-inset-bottom),16px)] pt-[env(safe-area-inset-top)] text-ink`} data-award-stage={stage.id} data-award-lit={stage.lit ? '' : undefined} aria-labelledby={hid} role="region">
      <div className="flex h-14 items-center px-2">{inPanel ? null : <ActionButton tone="neutral" iconOnly icon={X} label="Close" onClick={close} />}</div>
      <div className="px-6 pt-1 text-center">
        <BigArt key={key} art={stage.art} lit={stage.lit} uid={key} />
        <div key={`w-${key}`} className={stage.lit ? s.words : undefined}>
          <p className="mt-5 text-sn-sm font-bold uppercase tracking-[0.09em] text-[rgb(var(--color-ink-3))]" data-award-eyebrow="">
            {stage.eyebrow}
          </p>
          <h2 id={hid} className="mt-1.5 text-sn-title font-extrabold leading-tight text-ink">
            {stage.title}
          </h2>
          <p className="mt-2 text-sn-lg font-semibold text-[rgb(var(--color-ink-2))]" data-award-line="">
            {stage.line}
          </p>
        </div>
        {stage.progress ? <Progress p={stage.progress} /> : null}
        <p className="mx-auto mt-2.5 max-w-xs text-sn-base leading-snug text-[rgb(var(--color-ink-3))]">{stage.sentence}</p>
      </div>
      {stage.reward ? (
        <div className="mx-4 mt-5 flex items-center gap-3 border-y border-ink/15 py-3.5" data-award-reward="">
          <Gift aria-hidden className="h-5 w-5 flex-none text-[rgb(var(--color-ink-3))]" strokeWidth={1.9} />
          <span className="min-w-0 flex-1">
            <small className="block text-sn-md text-[rgb(var(--color-ink-3))]">{stage.reward.label}</small>
            <b className="block text-sn-lg font-bold leading-tight">{stage.reward.value}</b>
          </span>
          {stage.lit ? (
            <Link href={`${routes.vendorDashboard.shop.promote()}#gifts`} className="sn-press inline-flex min-h-11 items-center gap-0.5 text-sn-base font-semibold text-[rgb(var(--color-link))]" data-award-gifts="">
              Your gifts
              <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2} />
            </Link>
          ) : null}
        </div>
      ) : null}
      <div className="pt-5">
        <p className="px-4 pb-3 text-sn-sm font-bold uppercase tracking-[0.09em] text-[rgb(var(--color-ink-3))]">{stage.row.label}</p>
        <ol className="flex gap-1 overflow-x-auto overscroll-x-contain px-3 [scrollbar-width:none]" data-award-row="">
          {stage.row.items.map((t) => (
            <li key={`${t.id}-${t.tier ?? 0}`} className="flex-none">
              <button
                type="button"
                onClick={() => onMove({ id: t.id, tier: t.tier })}
                aria-current={t.selected ? 'true' : undefined}
                className={`sn-press relative flex w-20 flex-col items-center rounded-lg px-0.5 pb-2.5 pt-2 text-center ${t.selected ? s.picked : ''}`}
                data-award-row-item={t.tier ?? t.id}
              >
                <AwardArtView art={t.art} box={56} lit={t.lit} uid={`row-${t.id}-${t.tier ?? 0}`} />
                <b className={`mt-1.5 text-sn-md leading-tight ${t.selected ? 'font-bold text-ink' : t.lit ? 'font-semibold text-ink' : 'font-medium text-[rgb(var(--color-ink-3))]'}`}>{t.name}</b>
                <small className="mt-0.5 text-sn-sm tabular-nums leading-tight text-[rgb(var(--color-ink-3))]">{t.req}</small>
                {t.next ? <em className="mt-0.5 text-sn-2xs font-bold uppercase not-italic tracking-[0.06em] text-[rgb(var(--color-mulberry-700))]">Next</em> : null}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="mt-auto px-4 pt-4">
        {stage.share ? (
          <SaveFileLink href={awardShareHref(stage.id, stage.kind === 'badge' ? stage.tier : null)} filename={`setnayan-${stage.id}${stage.tier ? `-${stage.tier}` : ''}.png`} className={actionButtonClass('brand', { main: true, extra: 'w-full' })} data-award-share="" aria-label={`Share ${stage.eyebrow} ${stage.title} from ${shopName}`}>
            <Share aria-hidden strokeWidth={1.9} />
            <span className="lbl">Share</span>
          </SaveFileLink>
        ) : (
          <p className="py-3 text-center text-sn-base text-[rgb(var(--color-ink-3))]" data-award-share-later="">
            {SHARE_LATER}
          </p>
        )}
      </div>
    </div>
  );
}

/** The big art: its own glow behind, the unlit copy, the lit copy over it — the lit copy fades in on Rise. */
function BigArt({ art, lit, uid }: { art: AwardArt; lit: boolean; uid: string }) {
  const BOX = 208;
  // The reveal plays from the first frame, once per award opened (the stage keys BigArt by award and tier) — never a lit
  // frame before it. With Reduce Motion the CSS drops it and the award is simply lit.
  return (
    <span className={`${s.big} ${lit ? s.play : ''}`} style={{ width: BOX, height: BOX }} data-lit={lit ? 'true' : 'false'} data-award-big="">
      <span className={`${s.layer} ${s.glow}`} aria-hidden>
        <AwardArtView art={art} box={BOX} lit uid={`${uid}-g`} />
      </span>
      <span className={s.layer} aria-hidden>
        <AwardArtView art={art} box={BOX} lit={false} uid={`${uid}-u`} />
      </span>
      <span className={`${s.layer} ${s.lit}`}>
        <AwardArtView art={art} box={BOX} lit uid={`${uid}-l`} />
      </span>
    </span>
  );
}

/** "12 to go" · "38 of 50" over the bar (scale only — the bar is the accent). */
export function Progress({ p }: { p: { have: number; need: number; toGo: string } }) {
  const f = p.need > 0 ? Math.max(0, Math.min(1, p.have / p.need)) : 0;
  return (
    <div className="mx-auto mt-3.5 max-w-[16rem] text-left" data-award-progress="">
      <div className={s.bar} aria-hidden>
        <i style={{ transform: `scaleX(${f})` }} />
      </div>
      <p className="mt-1.5 flex items-baseline justify-between text-sn-base">
        <b className="font-bold text-[rgb(var(--color-mulberry-700))]">{p.toGo}</b>
        <span className="tabular-nums text-[rgb(var(--color-ink-3))]">
          {new Intl.NumberFormat('en-PH').format(p.have)} of {new Intl.NumberFormat('en-PH').format(p.need)}
        </span>
      </p>
    </div>
  );
}
