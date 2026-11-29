'use client';

import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Award, Check, Eye, Globe, Image as ImageIcon, Images, MapPin, Pencil, Sparkles, Star, Store, Share } from 'lucide-react';
import { RowIcon } from '../../_components/row-icon';
import { Fold } from '@/app/_components/fold';
import { Badge } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';
import { PaidMark } from '@/app/_components/paid-mark';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { useToast } from '@/app/_components/toast/toast-provider';
import { ActionButton } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { formatCount } from '@/lib/format-number';
import {
  MICROSITE_ABOUT_MAX,
  MICROSITE_ACCENTS,
  MICROSITE_DEFAULT_ACCENT_KEY,
  MICROSITE_FEATURED_EDITORIALS_MAX,
  MICROSITE_FEATURED_SERVICES_MAX,
  accentFromPickedHex,
  resolveMicrositeAccent,
} from '@/lib/vendor-microsite';
import {
  changedParts,
  draftEntries,
  draftLine,
  pruneDraft,
  withDraft,
  type PageSaved,
} from '@/lib/supplier-page-draft';
import { DatesRow } from '../../customers/_components/dates-row';
import { ThumbRow } from '@/components/thumb-row';
import { SupplierThumbRow } from '../../_components/supplier-thumb-row';
import { applyVendorPageDraft } from '../../actions';
import { setShopPublished } from '../actions';
import { usePageDraft } from './use-page-draft';
import { ShopBadgePill } from '@/app/_components/shop-badge-pill';
import { DemoOnlyMarker } from '@/app/_components/sample-marker';
import type { ShopBadge } from '@/lib/shop-badges';
import type { PagePlanLine } from '../page-data';
import { shareShopLink } from '@/lib/share-shop-link';
import { findFairHits } from '@/lib/fair-presentation';
import type { ClaimWord } from '@/lib/service-card-checks';
import { FairNote } from '@/app/_components/fair-note';
import { reviewsEmptyHereLine, shopReviewTotalsLine, type ShopReviewTotals } from '@/lib/shop-review-totals';

/* 🎨 THE ONE COLOUR PICKER — the Mood Board's sheet, the same one every Studio colour opens
   (`lib/every-studio-colour-opens-the-one-picker.test.ts`). Loaded on the first press of the Look circle, so Your
   page's first load carries none of it. */
const ColourPickerSheet = dynamic(
  () => import('@/app/dashboard/[eventId]/studio/mood-board/_components/colour-picker-sheet').then((m) => m.ColourPickerSheet),
  { ssr: false },
);

/**
 * YOUR PAGE — the page as couples see it on top, then one row per part in the order they scroll (simpler supplier
 * dashboard step 5 · prototype moment 7, `SCREENS.page`):
 *
 *   details · cover · about · services shown · photos and videos · reviews · where you work · badges · Look ◆ ·
 *   your own web address · auto-reply · what each plan adds        thumb: View my page · Apply
 *
 * 🔑 EDITS ARE A DRAFT; APPLY PUBLISHES. Every part below changes the draft (`usePageDraft` — the supplier's own
 * browser, one key per shop) and the face on top shows it at once; nothing reaches couples until Apply, which posts
 * the whole draft ONCE (`applyVendorPageDraft`: the same per-part rules as the old instant saves, all or nothing).
 * The old editor (`shop/_components/website-editor.tsx`) saved every tap the moment it was made — a half-finished
 * page was live while the supplier was still choosing.
 *
 * Parts that are not page curation keep their own save, as they did: your web address (a domain is DNS work, not a
 * draft), auto-reply (it answers messages, it is not on the page), and the details rows (they go to Your details).
 * ◆ marks a plan's part and never blocks: every control works for every plan, and Apply is where a plan is asked.
 */
export type PageClientData = {
  vendorId: string;
  businessName: string;
  publicPath: string | null;
  displayHost: string;
  live: boolean;
  /** 🧪 `vendor_profiles.is_demo` — the shop's page shows publicly marked "(DEMO ONLY)" (owner 2026-11-06); the card
   *  that stands for that page here says so too. */
  isDemo?: boolean;
  /** 🏪 Show my page now (owner 2026-11-02) — `null`/absent: the switch is not drawn. */
  showBeforeVerified?: { offer: boolean; shown: boolean } | null;
  visible: boolean;
  isVerified: boolean;
  kindWord: string | null;
  whereLine: string;
  yearsLabel: string | null;
  rating: number | null;
  reviewCount: number | null;
  /** ⭐ `readShopReviewTotals` — "No reviews yet" only when couples' AND guests' are both zero (walkthrough 29 Nov, item 2). */
  reviewTotals: ShopReviewTotals | null;
  saved: PageSaved;
  services: { key: string; label: string }[];
  portfolio: { key: string; url: string }[];
  photoCount: number;
  videoCount: number;
  reviews: { id: string; label: string }[] | null;
  stories: { id: string; label: string }[] | null;
  personalizeAsks: boolean;
  proAsks: boolean;
  /** Your own web address's ◆ — its own cap (`customWebsiteName`, Solo+ since 2026-11-04), not the Pro page parts'. */
  addressAsks: boolean;
  /** The first plan with your own web address, from the plan table ("Solo"). */
  addressPlan: string;
  /** The plan the Pro-page parts name (`TIER_LABEL[firstPlanWith(premiumPage)]`), never typed. */
  proPartsPlan: string;
  /** The plan the personal parts name (`TIER_LABEL[FIRST_PAID_SIZE]`), never typed. */
  personalizePlan: string;
  storeShell: boolean;
  plans: PagePlanLine[];
  /** 🏅 Awards and badges — the pills couples see, composed by `lib/shop-badges.ts` from today's reads. */
  badges: { summary: string; pills: ShopBadge[] };
  /** 🚫 The claim words this shop may not use — About's live fair-presentation note. Absent/`null` = unread. */
  fairWords?: ClaimWord[] | null;
};

export function PageParts({
  d,
  domainBody,
  reviewsBody,
}: {
  d: PageClientData;
  /** Your own web address — the shipped DomainManager (its own saves). */
  domainBody: ReactNode;
  /** 💬 The reviews with their reply form, read + reply in place (`review-replies.tsx`, server-drawn). */
  reviewsBody: ReactNode;
}) {
  const toast = useToast();
  // 💬 A link to ONE review (`#reply_<id>` — Today's and the Answers Desk's "Open the review") lands on its reply box:
  // open the Reviews and stories fold through its own anchor, then bring that box into view. Nothing else moves.
  useEffect(() => {
    const hash = window.location.hash;
    if (!/^#reply_[\w-]+$/.test(hash)) return;
    window.history.replaceState(null, '', '#reviews');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    const t = setTimeout(() => {
      const box = document.getElementById(hash.slice(1));
      box?.scrollIntoView({ block: 'center' });
      box?.focus({ preventScroll: true });
    }, 750); // the fold opens at --sn-pill-dur (700 ms)
    return () => clearTimeout(t);
  }, []);
  const { draft, setDraft, clear, ready } = usePageDraft(d.vendorId, d.saved);
  const shown = useMemo(() => withDraft(d.saved, draft), [d.saved, draft]);
  const line = draftLine(draft, d.saved);
  // 🚫 FAIR PRESENTATION ON ABOUT (owner 2026-11-08): the note under the paragraph, live; Apply waits while it is open.
  // Pure, over the list the page read — typing costs no request. `applyVendorPageDraft` asks again.
  const aboutFair = findFairHits([{ field: 'about', value: shown.about }], { words: d.fairWords ?? null });
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  const change = useCallback(
    (part: Partial<PageSaved>) => setDraft((cur) => pruneDraft({ ...cur, ...part }, d.saved)),
    [setDraft, d.saved],
  );

  const apply = () => {
    const entries = draftEntries(draft, d.saved);
    if (entries.length === 0) return;
    const fd = new FormData();
    for (const [k, v] of entries) fd.append(k, v);
    setStatus('Applying to your page…');
    start(async () => {
      const res = await applyVendorPageDraft(null, fd);
      if (!res.ok) {
        setStatus(res.error);
        toast.error(res.error);
        return;
      }
      clear();
      setStatus(null);
      toast.success(d.live ? 'Your page is updated — couples see it now.' : 'Saved — couples see it once Setnayan lists your shop.');
    });
  };

  const share = async () => {
    if (!d.publicPath) return;
    // One implementation of "share the shop's link" (lib/share-shop-link.ts, THE ONE BUILD A3 W4).
    const outcome = await shareShopLink(`${window.location.origin}${d.publicPath}`, d.businessName);
    if (outcome === 'copied') toast.success('Link copied.');
  };

  const cover = shown.hero ? d.portfolio.find((p) => p.key === shown.hero)?.url : d.portfolio[0]?.url;
  const accent = resolveMicrositeAccent(shown.accent || MICROSITE_DEFAULT_ACCENT_KEY);
  const [picking, setPicking] = useState(false);
  const ratingLine =
    d.rating === null
      ? null
      : d.reviewCount
        ? `${d.rating.toFixed(1)} ★ · ${formatCount(d.reviewCount)}`
        : shopReviewTotalsLine(d.reviewTotals);
  const diamond = (on: boolean) => (on ? ' · ◆' : '');

  return (
    <>
      {/* ── The page as couples see it ─────────────────────────────────── */}
      <div className="sn-glass-bare overflow-hidden rounded-2xl" data-page-face="">
        <div
          className="relative flex h-[132px] items-end bg-cover bg-center px-3.5 py-2.5"
          style={{
            backgroundImage: cover
              ? `linear-gradient(to top, rgb(0 0 0 / 0.55), transparent 60%), url(${JSON.stringify(cover)})`
              : `linear-gradient(160deg, ${accent?.swatch ?? 'rgb(var(--color-terracotta))'}, rgb(var(--color-ink) / 0.75))`,
          }}
        >
          <span className="truncate text-lg font-semibold text-white">{d.businessName}</span>
        </div>
        <div className="flex items-center gap-2 px-3.5 py-2.5">
          <span className="min-w-0 flex-1 truncate text-sm text-[color:var(--m-slate-2)]">
            {[ratingLine, d.kindWord].filter(Boolean).join(' · ')}
          </span>
          {d.isDemo ? <DemoOnlyMarker align="end" /> : null}
          <Badge tone={d.live ? 'ok' : 'quiet'} data="page-live">
            {d.live ? 'Couples can see it' : 'Not shown yet'}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2 px-3.5 pb-3.5">
          {d.publicPath && d.visible ? (
            <ActionButton tone="neutral" icon={Eye} label="View my page" href={d.publicPath} target="_blank" className="min-h-11" />
          ) : (
            <ActionButton tone="neutral" icon={Eye} label="View my page" waiting className="min-h-11" />
          )}
          <ActionButton tone="neutral" icon={Share} label="Share my page" onClick={share} waiting={!d.publicPath || !d.live} className="min-h-11" />
        </div>
        {d.showBeforeVerified?.offer ? (
          <ShowBeforeVerifiedRow shown={d.showBeforeVerified.shown} />
        ) : !d.live ? (
          <p className="border-t border-[color:var(--m-line)] px-3.5 py-2.5 text-[13px] text-[color:var(--m-slate-2)]">
            {/* Ruling 2026-11-16 (18): the page is open to anyone with the link before verification; Find waits for it. */}
            Anyone with the link can open it now. Your shop shows in Find once Setnayan checks your documents.
          </p>
        ) : null}
      </div>

      {line || status ? (
        <p className="text-[13.5px] font-medium text-ink" data-page-status="" aria-live="polite">
          {pending || status ? status : `${line} — not on your page until you Apply`}
        </p>
      ) : null}

      <p className="sn-eye pt-1">Tap a part to change it</p>
      <div className="divide-y divide-[color:var(--m-line)]" data-page-parts="" data-tour="shop-page-list" data-ready={ready ? '' : undefined}>
        <DatesRow
          data="page-details"
          tour="shop-details-row"
          lead={<RowIcon icon={Pencil} />}
          title="Your details"
          line="Name and logo · what you do · where · contact · documents"
          href="/vendor-dashboard/profile"
        />

        <Fold anchor="cover" data="page-cover" lead={<RowIcon icon={ImageIcon} />} title={`Cover photo${diamond(d.proAsks)}`} line={shown.hero ? 'Your pick' : 'Automatic — your first photo'}>
          <div className="space-y-2 pb-4">
            {d.proAsks ? <PlanAsk plan={d.proPartsPlan} /> : null}
            {d.portfolio.length === 0 ? (
              <DatesRow data="page-cover-empty" title="No photos yet" line="Add photos to your collections first" href="/vendor-dashboard/collections" />
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                <PickTile selected={shown.hero === ''} onClick={() => change({ hero: '' })} label="Automatic" />
                {d.portfolio.map((p) => (
                  <PickTile key={p.key} selected={shown.hero === p.key} onClick={() => change({ hero: p.key })} photo={p.url} label="Use as cover" />
                ))}
              </div>
            )}
          </div>
        </Fold>

        <Fold anchor="about" data="page-about" lead={<RowIcon icon={Pencil} />} title={`About${diamond(d.personalizeAsks)}`} line={shown.about ? shown.about.split(/(?<=[.!?])\s/)[0] : 'One paragraph · optional'}>
          <div className="space-y-2 pb-4">
            {d.personalizeAsks ? <PlanAsk plan={d.personalizePlan} /> : null}
            <textarea
              value={shown.about}
              onChange={(e) => change({ about: e.target.value })}
              maxLength={MICROSITE_ABOUT_MAX}
              rows={4}
              placeholder="Two or three sentences on who you are and the couples you work with."
              className="input-field w-full"
              aria-label="About"
            />
            <p className="text-xs tabular-nums text-[color:var(--m-slate-2)]">
              {formatCount(shown.about.length)}/{formatCount(MICROSITE_ABOUT_MAX)}
            </p>
            <FairNote hits={aboutFair} field="about" />
          </div>
        </Fold>

        <Fold
          anchor="services"
          lead={<RowIcon icon={Store} />}
          data="page-services"
          title={`Services shown first${diamond(d.personalizeAsks)}`}
          line={`${formatCount(shown.services.length)} of ${formatCount(Math.min(MICROSITE_FEATURED_SERVICES_MAX, d.services.length))} picked`}
        >
          <div className="pb-4">
            {d.services.length === 0 ? (
              <DatesRow data="page-services-empty" title="Nothing to pick yet" line="Add what you do first" href="/vendor-dashboard/profile#what" />
            ) : (
              d.services.map((s) => {
                const on = shown.services.includes(s.key);
                const full = !on && shown.services.length >= MICROSITE_FEATURED_SERVICES_MAX;
                return (
                  <SwitchRow
                    key={s.key}
                    title={s.label}
                    on={on}
                    disabled={full}
                    note={full ? `Up to ${MICROSITE_FEATURED_SERVICES_MAX}` : undefined}
                    onToggle={() =>
                      change({ services: on ? shown.services.filter((x) => x !== s.key) : [...shown.services, s.key] })
                    }
                  />
                );
              })
            )}
          </div>
        </Fold>

        <Fold
          anchor="photos"
          lead={<RowIcon icon={Images} />}
          data="page-photos"
          title="Photos and videos"
          line={`${formatCount(d.photoCount)} photos · ${formatCount(d.videoCount)} videos · from your collections`}
          aside={
            <Badge tone={shown.sections.portfolio ? 'ok' : 'quiet'} data="page-photos">
              {shown.sections.portfolio ? 'Shown' : 'Hidden'}
            </Badge>
          }
        >
          <div className="pb-4">
            <SwitchRow
              title="Show them on my page"
              on={shown.sections.portfolio}
              onToggle={() => change({ sections: { ...shown.sections, portfolio: !shown.sections.portfolio } })}
            />
            <DatesRow data="page-photos-pick" title="Pick from your collections" line="Add · take out · Instagram" href="/vendor-dashboard/collections" />
          </div>
        </Fold>

        <Fold anchor="reviews" data="page-reviews" lead={<RowIcon icon={Star} />} title="Reviews and stories" line={ratingLine ?? 'Could not be read just now'}>
          <div className="space-y-1 pb-4">
            <p className="pt-1 text-[13px] font-semibold text-ink">Pinned at the top{diamond(d.proAsks)}</p>
            {d.proAsks ? <PlanAsk plan={d.proPartsPlan} /> : null}
            {d.reviews === null ? (
              <p role="alert" className="text-sm text-[rgb(var(--color-warn))]">Your reviews could not be read just now — not the same as none.</p>
            ) : d.reviews.length === 0 ? (
              <p className="text-sm text-[color:var(--m-slate-2)]">{reviewsEmptyHereLine(d.reviewTotals, 'No reviews yet.', 'only a couple’s review can be pinned')}</p>
            ) : (
              <PickMenu
                label="Pinned review"
                value={shown.pin || '__none'}
                options={[{ key: '__none', label: 'None — newest first' }, ...d.reviews.map((r) => ({ key: r.id, label: r.label }))]}
                onPick={(k) => change({ pin: k === '__none' ? '' : k })}
                dataAttr="data-page-pin"
                className="min-h-11 w-full"
              />
            )}
            <SwitchRow
              title="Who trusts you"
              line="The shops that recommend you"
              on={shown.sections.trusted_by}
              onToggle={() => change({ sections: { ...shown.sections, trusted_by: !shown.sections.trusted_by } })}
            />
            <SwitchRow
              title="Stories"
              line="Weddings you worked on, as their couples told them"
              on={shown.sections.editorials}
              onToggle={() => change({ sections: { ...shown.sections, editorials: !shown.sections.editorials } })}
            />
            {d.stories && d.stories.length > 0 ? (
              <PickMenu
                label="Stories shown first"
                value={null}
                buttonText={`Shown first${diamond(d.proAsks)} · ${formatCount(shown.stories.length)} of ${formatCount(Math.min(MICROSITE_FEATURED_EDITORIALS_MAX, d.stories.length))}`}
                options={d.stories.map((s) => ({ key: s.id, label: s.label }))}
                picked={shown.stories}
                onPick={(k) =>
                  change({
                    stories: shown.stories.includes(k)
                      ? shown.stories.filter((x) => x !== k)
                      : shown.stories.length >= MICROSITE_FEATURED_EDITORIALS_MAX
                        ? shown.stories
                        : [...shown.stories, k],
                  })
                }
                dataAttr="data-page-stories"
                className="min-h-11 w-full"
              />
            ) : null}
            {/* 💬 Reply in place (owner 2026-11-06, "ONE HOME FOR EVERY PROMOTE TOOL") — was a "Reply to a review" row
                that jumped to /vendor-dashboard/reviews, which now forwards here. */}
            {reviewsBody}
          </div>
        </Fold>

        <DatesRow data="page-where" lead={<RowIcon icon={MapPin} />} title="Where you work" line={d.whereLine} href="/vendor-dashboard/profile#where" />

        {/* 🏅 THE PILLS COUPLES SEE (owner 2026-11-06, "ONE HOME FOR EVERY PROMOTE TOOL": Page keeps the badge pills
            only; the one tracker — bars, next badge, the action that moves each — is Analytics › Your badges). */}
        <Fold anchor="badges" data="page-badges" lead={<RowIcon icon={Award} />} title="Awards and badges" line={d.badges.summary}>
          {d.badges.pills.length > 0 ? (
            <div className="flex flex-wrap gap-2 pb-4 pt-1" data-badge-pills="">
              {d.badges.pills.map((b) => (
                <ShopBadgePill key={b.key} badge={b} size="sm" />
              ))}
            </div>
          ) : (
            <p className="pb-4 pt-1 text-[13.5px] text-[color:var(--m-slate-2)]" data-badge-pills="none">
              They show here by themselves as you earn them.
            </p>
          )}
        </Fold>

        <Fold
          anchor="look"
          data="page-look"
          title={`Look${diamond(d.personalizeAsks)}`}
          line={accent.custom ? `${accent.label} · ${accent.swatch}` : accent.label}
          leadPress={
            /* The circle is its OWN press (owner 2026-10-23: "press the color circle will show color picker we have
               designed") — beside the row's head, never inside it, so the row still opens and shuts on its own press. */
            <button
              type="button"
              data-page-look-circle=""
              aria-haspopup="dialog"
              aria-expanded={picking}
              aria-label={`Your colour: ${accent.label} — pick a colour`}
              onClick={() => setPicking(true)}
              className="sn-press sn-press-ring flex h-11 w-11 flex-none items-center justify-center rounded-full"
            >
              <span aria-hidden className="h-9 w-9 rounded-full border border-ink/10" style={{ background: accent.swatch }} />
            </button>
          }
        >
          <div className="space-y-2 pb-4">
            {d.personalizeAsks ? <PlanAsk plan={d.personalizePlan} /> : null}
            <PickMenu
              label="Your colour"
              value={shown.accent || MICROSITE_DEFAULT_ACCENT_KEY}
              options={[
                ...MICROSITE_ACCENTS.map((a) => ({
                  key: a.key,
                  label: a.label,
                  preview: <span aria-hidden className="inline-block h-4 w-4 rounded-full" style={{ background: a.swatch }} />,
                })),
                /* The shop's own colour, picked with the circle — one more row, so the dropdown says what is chosen. */
                ...(accent.custom
                  ? [
                      {
                        key: accent.key,
                        label: accent.label,
                        hint: accent.swatch,
                        preview: <span aria-hidden className="inline-block h-4 w-4 rounded-full" style={{ background: accent.swatch }} />,
                      },
                    ]
                  : []),
              ]}
              onPick={(k) => change({ accent: k === MICROSITE_DEFAULT_ACCENT_KEY ? '' : k })}
              dataAttr="data-page-accent"
              className="min-h-11 w-full"
            />
          </div>
        </Fold>
        {picking ? (
          <ColourPickerSheet
            title="Your colour"
            job="Buttons, links and marks on your page"
            current={accent.swatch.toUpperCase()}
            onPick={(hex) => {
              setPicking(false);
              change({ accent: accentFromPickedHex(hex) });
            }}
            onClose={() => setPicking(false)}
          />
        ) : null}

        <Fold
          anchor="domain"
          lead={<RowIcon icon={Globe} />}
          data="page-domain"
          title={`Your web address${diamond(d.addressAsks)}`}
          line={d.publicPath ? `${d.displayHost}${d.publicPath}` : 'Name your shop first'}
        >
          {/* 💳 Your OWN web address is a ◆ plan item (owner 2026-10-15, DECISION_LOG "SIX OWNER ANSWERS" (3); Solo+
              since 2026-11-04) — the flag-aware question on its own cap (`addressAsks` = customWebsiteName);
              `addVendorDomain` asks it again. */}
          {d.addressAsks ? <PlanAsk plan={d.addressPlan} when={`adding your own address asks for ${d.addressPlan}`} /> : null}
          <div className="pb-4">{domainBody}</div>
        </Fold>

        {d.storeShell ? null : (
          <Fold anchor="plans" data="page-plans" lead={<RowIcon icon={Sparkles} />} title="What each plan adds" line={d.plans.map((p) => (p.pro ? `${p.plan} ◆` : p.plan)).join(' · ')}>
            <div className="pb-4">
              {d.plans.map((p) => (
                <DatesRow key={p.plan} data={`page-plan-${p.plan.toLowerCase()}`} title={p.pro ? `◆ ${p.plan}` : p.plan} line={p.line} />
              ))}
              <DatesRow data="page-plans-see" title="See plans" href="/vendor-dashboard/subscription" />
            </div>
          </Fold>
        )}
      </div>

      {/* The ONE row (owner 2026-10-22): 👁 View my page · ✓ Apply — two rounds at the right, Apply last, grey while nothing changed. */}
      <SupplierThumbRow
        name="page"
        label="Your page"
        row={
          <ThumbRow
            name="page"
            right={[
              d.publicPath && d.visible
                ? { icon: Eye, label: 'View my page', href: d.publicPath, target: '_blank' }
                : { icon: Eye, label: 'View my page', waiting: true },
            ]}
            action={{
              icon: Check,
              label: pending ? 'Applying…' : 'Apply',
              onClick: apply,
              // 🚫 Apply waits while About's note is open AND About is in this Apply (a stored About is only noted —
              // the server checks About only when it is posted, so an unrelated change is never held by it).
              waiting:
                pending ||
                changedParts(draft, d.saved).length === 0 ||
                (aboutFair.length > 0 && changedParts(draft, d.saved).includes('about')),
            }}
          />
        }
      />
    </>
  );
}

/** ◆ — a plan's part. Information, never a lock: the control works, and Apply is where the plan is asked. */
function PlanAsk({ plan, when }: { plan: string; when?: string }) {
  // `when` — a part with its own save (not the page's Apply) says which press asks for the plan.
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--m-slate-2)]">
      <PaidMark state="try" label={when ? `Part of ${plan} — ${when}` : `Part of ${plan} — try it here; Apply asks for ${plan}`} text={plan.toUpperCase()} size="xs" />
      {when ? `Part of ${plan} — ${when}.` : `Part of ${plan}. Try it here — Apply asks for the plan.`}
    </p>
  );
}

function SwitchRow({
  title,
  line,
  note,
  on,
  disabled,
  onToggle,
}: {
  title: string;
  line?: string;
  note?: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex min-h-[56px] items-center gap-3 border-t border-[color:var(--m-line)] py-2 first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-ink">{title}</span>
        {line || note ? <span className="block text-[13px] text-[color:var(--m-slate-2)]">{note ?? line}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={title}
        disabled={disabled}
        onClick={onToggle}
        className={SWITCH_BUTTON}
      >
        <SwitchTrack on={on} />
      </button>
    </div>
  );
}

function PickTile({
  selected,
  onClick,
  photo,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  photo?: string;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={`sn-press relative flex aspect-[4/3] min-h-11 items-center justify-center overflow-hidden rounded-lg border-2 ${selected ? 'border-sn-accent' : 'border-ink/10'}`}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="h-full w-full object-cover" />
      ) : (
        <span className="text-xs text-[color:var(--m-slate-2)]">{label}</span>
      )}
      {selected ? (
        <span aria-hidden className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-sn-accent text-sn-on-accent">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      ) : null}
    </button>
  );
}

/**
 * 🏪 SHOW MY PAGE NOW — before Setnayan verifies the shop, while bookings are closed (owner 2026-11-02; the gate is
 * `selfPublishedLive`, lib/own-shop-preview.ts). The house switch, saved in place (a save never resets the screen).
 * Couples can open the page at its address; it is not listed in the marketplace, and nothing on it can be booked.
 */
function ShowBeforeVerifiedRow({ shown }: { shown: boolean }) {
  const [on, setOn] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const toggle = () => {
    const next = !on;
    setError(null);
    start(async () => {
      const res = await setShopPublished(next);
      if (res.ok) setOn(res.shown);
      else setError(res.error);
    });
  };
  return (
    <div className="border-t border-[color:var(--m-line)] px-3.5 py-2" data-show-before-verified={on ? 'on' : 'off'}>
      <div className="flex min-h-[56px] items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-ink">Show my page now</span>
          <span className="block text-[13px] text-[color:var(--m-slate-2)]">
            {on
              ? 'Couples can open it at your address. Your Verified badge comes when Setnayan approves your documents.'
              : 'Couples can open it at your address before you are verified. Bookings open later.'}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Show my page now"
          disabled={pending}
          onClick={toggle}
          className={SWITCH_BUTTON}
        >
          <SwitchTrack on={on} />
        </button>
      </div>
      {error ? (
        <p role="status" className="pb-1 text-[13px] text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
