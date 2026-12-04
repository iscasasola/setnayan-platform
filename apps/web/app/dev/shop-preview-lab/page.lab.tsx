/**
 * /dev/shop-preview-lab — the team banner a shop's owner and helpers see on their own page before couples can
 * (lib/own-shop-preview.ts, owner 23 Oct 2026), with no sign-in and no database. DEV-ONLY: production builds 404
 * this route first thing. It draws the REAL `TeamPreviewBanner` under the shop page's own header, and the REAL
 * bare-root not-found a stranger gets instead.
 *
 *   ?reason=documents|in_review|listing|demo   which banner (default: demo — SetnaProd's state)
 *   ?view=stranger                             the not-found page a stranger gets for the same address
 *   ?view=inspiration                          🔗🖼 Services (each card's looks strip) + the Inspiration section (2026-10-30)
 *   ?view=photos[&owner=1][&state=fail]       📸 photos by service — the service names + the Portfolio row (owner 2026-11-14)
 *   ?view=card                                 🃏 one full card — tap it: the Service card grown (Build 5 Lane C)
 *   ?view=card&about=1                         📝 …with the card's description and video link (Card Maker part 2)
 *   ?view=card&work=1|unread                   🃏📸 …with the photos of the events booked on it inside Events (record flag ON)
 *   ?events=N                                  the shop's badge pills under its name, as the page draws them
 *                                              (`lib/shop-badges.ts`: Verified · the step N reached · ★ 4.8 from 31)
 */
import { cardInListOf, type CardInList } from '@/lib/card-in-list';
import type { SupplierStanding } from '@/lib/supplier-standing';
import type { DepositStep } from '@/lib/deposit-pay-step';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Wordmark } from '@/app/_components/brand-marks';
import { TeamPreviewBanner } from '@/app/v/[slug]/_components/team-preview-banner';
import SlugNotFound from '@/app/[slug]/not-found';
import { TEAM_PREVIEW_COPY, type ShopPreviewReason } from '@/lib/own-shop-preview';
import { ShopBadgePill } from '@/app/_components/shop-badge-pill';
import { shopBadges } from '@/lib/shop-badges';
import { ServicesGallery } from '@/app/v/[slug]/_components/services-gallery';
import { ShopInspirationSection } from '@/app/v/[slug]/_components/shop-inspiration-section';
import { GrownOwnerLab } from './grown-owner-lab';
import { publicBadgeView } from '@/lib/public-badges';
import { PhotosByServiceLab } from './photos-by-service-lab';
import { LAB_GROWN_CARD, LAB_INSPIRATION_CARDS, LAB_INSPIRATION_TILES } from './inspiration-lab-fixture';
import { LAB_COUPLE_EVENT_WORK } from '../card-albums-lab-fixture/fixture';

export default async function ShopPreviewLabPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; view?: string; events?: string; work?: string; owner?: string; state?: string; verified?: string; about?: string; list?: string }>;
}) {
  if (process.env.NODE_ENV === 'production') notFound();
  const sp = await searchParams;
  if (sp.view === 'stranger') return <SlugNotFound />;
  if (sp.view === 'photos') {
    /* 📸 Photos by service (owner 2026-11-14): the gallery's service names (Ⓐ) + the Portfolio row (Ⓑ), on fixtures. */
    return (
      <main className="min-h-dvh bg-cream" data-lab-photos-by-service="">
        <article className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          <PhotosByServiceLab owner={sp.owner === '1'} fail={sp.state === 'fail'} />
        </article>
      </main>
    );
  }
  if (sp.view === 'card') {
    /* 🃏 The shop page's Services with ONE full card and the details flag ON — tap it and it grows (Build 5 Lane C). */
    return (
      <main className="min-h-dvh bg-cream" data-lab-grown-card="">
        <article className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
          <ServicesGallery
            groups={[
              {
                key: 'bar',
                label: 'Bar & drinks',
                // 🃏📸 &work=1 — the photos of the events booked on this card, inside Events (record flag ON) · &work=unread — the refusal said.
                cards: [sp.about === '1' ? { ...LAB_GROWN_CARD, about: 'Our bar comes to you: two bartenders, a lit mobile bar and a drinks menu we write with you.', videoLink: 'https://www.youtube.com/watch?v=sample' } : sp.work === '1' ? { ...LAB_GROWN_CARD, eventWork: LAB_COUPLE_EVENT_WORK } : sp.work === 'unread' ? { ...LAB_GROWN_CARD, eventWork: null } : LAB_GROWN_CARD],
              },
            ]}
            detailsEnabled
            inquireMode={sp.list ? 'anchor' : 'focus'}
            shopName="Bloom & Co."
            // 🛍 S6 · &list=add|new|asked|quote|pay|booked|unread — the card as a couple whose list holds this shop.
            inList={sp.list ? { view: labCardInList(sp.list), eventId: 'lab-event', vendorProfileId: 'lab-shop' } : null}
          />
        </article>
      </main>
    );
  }
  if (sp.view === 'card-owner') {
    /* 🃏 The shop's OWN grown card (ruling 5970) — hide per card, 👁 Couple view, the card's opens. One photo and one
       event line start hidden, so the greyed "Hidden on this card" is on screen. */
    return (
      <main className="min-h-dvh bg-cream" data-lab-grown-owner="">
        <GrownOwnerLab card={LAB_GROWN_CARD} hidden={['photo:r2://lab/g2.jpg', 'event:Debut|Aug 2026|100–199 pax#1']} />
      </main>
    );
  }
  if (sp.view === 'card-badges') {
    /* 🏅 J6 — the grown card as a COUPLE sees it, badges from the one adapter (lib/public-badges.ts) with the only fact
       that has a source today: the shop is verified (&verified=0 — an unverified shop: no check, no medal). */
    const view = publicBadgeView({ verified: sp.verified !== '0' });
    return (
      <main className="min-h-dvh bg-cream" data-lab-card-badges="">
        <GrownOwnerLab card={LAB_GROWN_CARD} hidden={[]} badges={view} asOwner={false} />
      </main>
    );
  }
  if (sp.view === 'inspiration') {
    /* 🔗🖼 The shop page's Services (each card with its looks strip) + the Inspiration section, on lab data — the REAL
       components the page mounts (owner 2026-10-30, "connected four ways"). */
    return (
      <main className="min-h-dvh bg-cream" data-lab-inspiration="">
        <article className="mx-auto w-full max-w-3xl px-4 sm:px-6">
          <section className="space-y-6 border-b border-ink/10 py-8">
            <header className="space-y-1">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/55">Services &amp; pricing</h2>
              <p className="text-sm text-ink/65">Starting prices set by Bloom &amp; Co. Final quotes happen in chat.</p>
            </header>
            <ServicesGallery groups={[{ key: 'florist', label: 'Flowers & styling', cards: LAB_INSPIRATION_CARDS }]} />
          </section>
          <ShopInspirationSection tiles={LAB_INSPIRATION_TILES} shopName="Bloom & Co." />
        </article>
      </main>
    );
  }
  const reason: ShopPreviewReason =
    sp.reason && sp.reason in TEAM_PREVIEW_COPY ? (sp.reason as ShopPreviewReason) : 'demo';

  return (
    <main className="min-h-dvh bg-cream">
      <header className="border-b border-ink/5">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center text-ink">
            <Wordmark size={22} />
          </Link>
        </div>
      </header>
      <TeamPreviewBanner reason={reason} />
      {/* Stand-in for the shop's own page under the band — the band is the change, not this. */}
      <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-terracotta/15 text-xl font-semibold text-terracotta-700">
            SP
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink">SetnaProd</h1>
            <p className="mt-1 text-sm text-ink/60">Pabati · Metro Manila</p>
            {sp.events !== undefined ? (
              <div className="mt-2 flex flex-wrap gap-2" data-lab-shop-pills="">
                {shopBadges({
                  verified: true,
                  completedEvents: Number(sp.events) || 0,
                  trusted: { trusted_avg_rating: 4.8, trusted_review_count: 31 },
                  inBusinessSinceYear: null,
                  awards: [],
                  nowYear: 2026,
                }).map((b) => (
                  <ShopBadgePill key={b.key} badge={b} className="w-fit" />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="mt-8 h-48 rounded-2xl bg-ink/[0.06]" />
      </article>
    </main>
  );
}

/** S6 · the card's in-list box over fixtures, through the REAL rule (`cardInListOf`). */
function labCardInList(state: string): CardInList | 'unread' {
  if (state === 'unread') return 'unread';
  const row = { vendorId: 'lab-ev', status: 'considering', lockRequestState: 'none' as const, threadId: null as string | null, planGroupId: 'bar' };
  const quoted = { segments: [{ kind: 'stage', stage: 'quoted', amountPhp: 45000 }] } as unknown as SupplierStanding;
  const base = { eventId: 'lab-event', standing: null as SupplierStanding | null, depositStep: null as DepositStep | null, category: { tile: 'bar', label: 'Bar & drinks', others: 3 }, starOn: false };
  if (state === 'add') return cardInListOf({ ...base, row: null });
  if (state === 'asked') return cardInListOf({ ...base, row: { ...row, threadId: 'lab-t' } });
  if (state === 'quote') return cardInListOf({ ...base, row: { ...row, threadId: 'lab-t' }, standing: quoted, starOn: true });
  if (state === 'pay') return cardInListOf({ ...base, row: { ...row, status: 'contracted', threadId: 'lab-t' }, depositStep: 'due' });
  if (state === 'booked') return cardInListOf({ ...base, row: { ...row, status: 'deposit_paid', threadId: 'lab-t' } });
  return cardInListOf({ ...base, row });
}
