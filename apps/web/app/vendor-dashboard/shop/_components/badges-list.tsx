'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Gift } from 'lucide-react';
import { routes } from '@/lib/routes';
import { formatCount } from '@/lib/format-number';
import { ToolFail } from '@/app/vendor-dashboard/_components/tool-page';
import { ShopDoorScreen } from '@/app/vendor-dashboard/_components/shop-door-screen';
import { awardsOnShop, type Award, type AwardsModel } from '@/lib/shop-awards';
import { AwardArtView, AwardStageScreen, Progress, type AwardAt } from './shop-badge-row';

/**
 * 🏆 YOUR AWARDS (owner 14 Dec 2026, *"Dark stage, build the awards now"*; drawing
 * `build-sessions/2026-12-14-awards/awards.html`, frames 0 and 1). ONE screen for the badges AND the seals:
 *   · "N of M earned" (said honestly when a part could not be read);
 *   · Next to earn — the shelf's closest goal, its progress and its reward;
 *   · Badges (N of 5) and Seals (N of 5): earned = lit, not yet = the same shape unlit; a tap opens the dark stage
 *     (`AwardStageScreen`); a yearly seal shows its date;
 *   · "Choose what shows on your Shop" — the Toolkit's shipped badge picker (`BadgesShelf`), in the Shop door.
 * `AwardsCard` is the Shop tab's small card (frame 0). The page reads once (`readShopAwards`) and hands the model here;
 * the supplier lab mounts the same list on fixtures. `null` = the badges could not be read (said, never "0 earned").
 */
export function AwardsList({ model, shopName, picker, open }: { model: AwardsModel | null; shopName: string; picker: ReactNode; open: AwardAt | null }) {
  const [at, setAt] = useState<AwardAt | null>(open);
  const [picking, setPicking] = useState(false);
  if (!model) {
    return <ToolFail title="Couldn’t load your badges" line="Nothing is lost — try again in a moment." retryHref={routes.vendorDashboard.shop.badges()} data="awards" />;
  }
  // The stage's address follows it (`?award=` · `&tier=`), so a reload or a shared link opens the same award.
  const mark = (next: AwardAt | null) => {
    const url = new URL(window.location.href);
    url.searchParams.delete('award');
    url.searchParams.delete('tier');
    if (next) {
      url.searchParams.set('award', next.id);
      if (next.tier) url.searchParams.set('tier', String(next.tier));
    }
    window.history.replaceState(window.history.state, '', url);
  };
  const openAt = (next: AwardAt) => {
    setAt(next);
    mark(next);
  };
  const badgesEarned = model.badges.filter((b) => b.lit).length;
  const sealsEarned = model.seals.filter((b) => b.lit).length;
  return (
    // The approved badge pictures carry a wide clear edge; clipped here, it cannot make the page wider than the phone.
    <div className="-mx-4 overflow-x-clip px-4 sm:mx-0 sm:px-0" data-awards-page="">
      <p className="mb-4 mt-1 flex items-baseline gap-2" data-awards-earned={model.complete ? '' : 'partial'}>
        <b className="text-sn-title font-extrabold tabular-nums leading-none text-ink">{formatCount(model.earned)}</b>
        <span className="text-sn-lg text-[rgb(var(--color-ink-3))]">{model.complete ? `of ${formatCount(model.total)} earned` : 'earned so far · some couldn’t load'}</span>
      </p>

      {model.next ? (
        <button type="button" onClick={() => openAt({ id: model.next!.id, tier: model.next!.tier })} className="sn-frame sn-press flex w-full items-start gap-3.5 p-4 text-left" data-awards-next={model.next.id}>
          <AwardArtView art={model.next.art} box={84} lit={false} uid="next" />
          <span className="min-w-0 flex-1">
            <span className="block text-sn-sm font-bold uppercase tracking-[0.09em] text-[rgb(var(--color-ink-3))]">Next to earn</span>
            <b className="mb-2.5 mt-0.5 block text-sn-xl font-bold leading-tight text-ink">
              {model.next.tierName} · {model.next.name}
            </b>
            <Progress p={{ have: model.next.have, need: model.next.need, toGo: `${formatCount(model.next.toGo)} to go` }} />
            <span className="mt-2.5 flex items-center gap-2 border-t border-ink/10 pt-2.5 text-sn-base text-[rgb(var(--color-ink-2))]">
              <Gift aria-hidden className="h-5 w-5 flex-none text-[rgb(var(--color-ink-3))]" strokeWidth={1.9} />
              <span>
                Gives you <b className="font-bold text-ink">{model.next.gives}</b>
              </span>
            </span>
          </span>
        </button>
      ) : null}

      <Grid title="Badges" earned={badgesEarned} items={model.badges} onOpen={openAt} data="badges" />
      <Grid title="Seals" earned={sealsEarned} items={model.seals} onOpen={openAt} data="seals" />

      <button type="button" onClick={() => setPicking(true)} className="sn-press mt-7 flex min-h-11 w-full items-center gap-1 border-t border-ink/10 pt-3.5 text-left text-sn-lg font-semibold text-[rgb(var(--color-link))]" data-awards-pick="">
        Choose what shows on your Shop
        <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2} />
      </button>

      {at ? (
        <AwardStageScreen
          model={model}
          at={at}
          shopName={shopName}
          onMove={mark}
          onClose={() => {
            setAt(null);
            mark(null);
          }}
        />
      ) : null}
      {picking ? (
        <ShopDoorScreen title="On your Shop" line="The badges on your Shop tab’s Badges card." onClose={() => setPicking(false)} data="awards-pick">
          <div className="px-4 pb-6 pt-2">{picker}</div>
        </ShopDoorScreen>
      ) : null}
    </div>
  );
}

function Grid({ title, earned, items, onOpen, data }: { title: string; earned: number; items: Award[]; onOpen: (at: AwardAt) => void; data: string }) {
  return (
    <section aria-label={title} data-awards-grid={data}>
      <div className="mb-2.5 mt-6 flex items-baseline justify-between">
        <h2 className="text-sn-2xl font-bold text-ink">{title}</h2>
        <span className="text-sn-lg tabular-nums text-[rgb(var(--color-ink-3))]">
          {formatCount(earned)} of {formatCount(items.length)}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-5">
        {items.map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => onOpen({ id: a.id, tier: null })} className="sn-press flex w-full min-w-0 flex-col items-center rounded-lg pb-1 text-center" data-award={a.id} data-award-state={a.read === 'ok' ? (a.lit ? 'lit' : 'unlit') : a.read} aria-label={`${a.name} · ${a.caption}`}>
              <AwardArtView art={a.art} box={88} lit={a.lit} uid={`grid-${a.id}`} />
              <b className={`mt-2 text-sn-base leading-tight ${a.lit ? 'font-semibold text-ink' : 'font-medium text-[rgb(var(--color-ink-3))]'}`}>{a.name}</b>
              <small className={`mt-0.5 text-sn-md leading-tight ${a.read === 'unread' ? 'font-semibold text-[rgb(var(--color-warn))]' : 'text-[rgb(var(--color-ink-3))]'}`}>{a.caption}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 🏪 The Shop tab's small card (frame 0): "Awards · N of M earned · See all", the earned art small, what is next. */
export function AwardsCard({ model, picked = null }: { model: AwardsModel | null; /** The shop's own pick (`store_layout.badges`); null = never picked, or unread: every earned badge. */ picked?: readonly string[] | null }) {
  const lit = model ? awardsOnShop(model, picked) : [];
  return (
    <Link href={routes.vendorDashboard.shop.badges()} className="sn-frame sn-press block p-4" data-shop-awards="">
      <span className="flex items-start justify-between gap-3">
        <span>
          <b className="block text-sn-2xl font-bold leading-tight text-ink">Badges</b>
          {model ? (
            <span className="mt-0.5 block text-sn-lg text-[rgb(var(--color-ink-3))]">
              <b className="tabular-nums text-ink">{formatCount(model.earned)}</b> {model.complete ? `of ${formatCount(model.total)} earned` : 'earned so far'}
            </span>
          ) : (
            <span className="mt-0.5 block text-sn-base font-semibold text-[rgb(var(--color-warn))]" data-shop-awards-unread="">
              Couldn’t load your badges just now.
            </span>
          )}
        </span>
        <span className="inline-flex min-h-11 items-center gap-0.5 text-sn-base font-semibold text-[rgb(var(--color-link))]">
          See all
          <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2} />
        </span>
      </span>
      {lit.length > 0 ? (
        <span className="my-3.5 flex flex-wrap gap-2.5" data-shop-awards-art="">
          {lit.map((a) => (
            <AwardArtView key={a.id} art={a.art} box={44} lit uid={`card-${a.id}`} />
          ))}
        </span>
      ) : null}
      {model?.next ? (
        <span className="flex items-start gap-2 border-t border-ink/10 pt-3 text-sn-lg leading-snug text-[rgb(var(--color-ink-2))]" data-shop-awards-next="">
          <Gift aria-hidden className="mt-0.5 h-5 w-5 flex-none text-[rgb(var(--color-ink-3))]" strokeWidth={1.9} />
          <span>{model.next.line}</span>
        </span>
      ) : null}
    </Link>
  );
}
