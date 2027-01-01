import type { ReactNode } from 'react';
import { Globe, ListChecks, MapPin, MessageSquareWarning, Pencil, Phone, Wallet } from 'lucide-react';
import { routes } from '@/lib/routes';
import { RowIcon } from '../../_components/row-icon';
import { ToolPin } from '@/app/vendor-dashboard/_components/tool-page';
import { Fold } from '@/app/_components/fold';
import { Badge } from '@/app/_components/badge';
import { detailsLine, DETAILS_CHECKLIST_KEYS, type DetailsKey } from '@/lib/supplier-details';
import { ProfileChecklistEditor } from '../../shop/_components/profile-checklist-editor';
import { VenueMatchCard } from '../../shop/_components/venue-match-card';
import { VenueTypeCard } from '../../shop/_components/venue-type-card';
import { asksVenueType } from '@/lib/vendor-venue-type';
import { CORRECTIONS_ARE_ASKED_BY, DETAILS_ARE_THE_OWNERS, MATCHES_ARE_SET_BY, OWNER_ONLY_DETAIL, OWNERS_SEAT, PAY_IS_SET_BY, SWITCHES_ARE_SET_BY, type ShopPageSeat } from '@/lib/shop-page-editor';
import { PublicLineCard } from '../../shop/_components/public-line-card';
import { SuggestedCoverageCard } from '../../shop/_components/suggested-coverage-card';
import { VisibilityCard } from '../../shop/_components/visibility-card';
import { ReadFailedNote } from '../../_components/set-two/read-failed';
import { RequestCorrectionCard } from '../../shop/_components/request-correction-card';
import { CouldNotLoad } from '../../shop/_components/could-not-load';
import { ShopSegments } from '../../shop/_components/shop-segments';
import { detailsFigures } from '@/lib/shop-section-figures';
import { DatesRow } from '../../customers/_components/dates-row';
import { formatLongDate } from '@/lib/format-date';
import { formatCount } from '@/lib/format-number';
import { SupplierThumbRow } from '../../_components/supplier-thumb-row';
import { OpenFoldButton } from '../../_components/open-fold-button';
import { updateBusinessStartDate } from '../../actions';
import type { DetailsData } from '../details-data';
import { ON_SETNAYAN_SINCE_LABEL, onSetnayanSinceLine } from '@/lib/in-business-since';
import { DeepSearchCard, deepSearchFoldLine } from './deep-search-card';
import { setupLine, type SetupView } from '@/lib/supplier-setup';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * YOUR DETAILS — the form, as ONE list (simpler supplier dashboard step 5 · prototype moment 6, `SCREENS.details`).
 *
 *   "4 of 6 done · left: documents · how clients pay you" + the bar, then one row per thing a couple and Setnayan
 *   need, in this order: Name and logo · What you do · Where you work · Contact · About · Your documents · How
 *   clients pay you · Something wrong?   Thumb: "Add what is left" opens the first one still open.
 *
 * 🔑 EVERY FOLD IS A SHIPPED EDITOR, MOUNTED — NOT REDRAWN. The rows inside are `ProfileChecklistEditor`'s
 * close-save rows (each saves itself when it closes), handed only THAT fold's checklist keys; the cards are the ones
 * My Shop's Profile tile held; the papers moved to the Shop ⚙ (2026-10-31); the money is the payment surface, embedded; Where you
 * work is the Branch tile's panel. A fold opens by link: `#docs`, `#pay`, `#where` … (the shared `Fold` anchor).
 *
 * About is the page's own paragraph — it is written on Your page (one place, one draft), so here it is a row that
 * goes there, never a second editor of the same words.
 *
 * Server component: every value arrives read (`details-data.ts`); the editors are client components with their
 * own shipped server actions.
 */
export function DetailsScreen({
  d,
  live,
  payBody,
  branchBody,
  gearBody = null,
  seat = OWNERS_SEAT,
}: {
  d: DetailsData;
  /**
   * 🔢 THE ONE "N OF 6" (walk W1-B10): Today's "Get your shop live" six (`shopSetupView`) — the headline, the bar and
   * the strip's "steps done" all draw it. `null` = a verified shop (Today counts nothing then, so neither does this);
   * `'unread'` = the steps could not be read (said, never guessed). Absent = the dev lab, which draws its fixture's
   * own details count.
   */
  live?: SetupView | null | 'unread';
  /** ⚙ The Shop ⚙'s rows — `shopGearBodyAlways` on the real page. */
  gearBody?: ReactNode | null;
  /** The payment surface, embedded (a server component with its own actions) — the lab hands in a stand-in. */
  payBody: ReactNode;
  /** Where you work's body — `BranchPanel` on the real page (async, store-shell aware). */
  branchBody: ReactNode;
  /** Who is looking (`lib/shop-page-edit.server.ts`); absent (a lab) = the owner. */
  seat?: ShopPageSeat;
}) {
  const p = d.progress;
  const row = (k: DetailsKey) => p.rows.find((r) => r.key === k)!;
  const items = (k: keyof typeof DETAILS_CHECKLIST_KEYS) =>
    d.checklist.filter((i) => DETAILS_CHECKLIST_KEYS[k].includes(i.key));
  const badge = (k: DetailsKey) => {
    const b = row(k).badge;
    return (
      <Badge tone={b.tone} data={`details-${k}`}>
        {b.word}
      </Badge>
    );
  };
  const steps = live && live !== 'unread' ? live : null;
  const count = steps ? { done: steps.done, of: steps.of } : live === undefined ? { done: p.done, of: p.of } : null;
  const pct = count ? Math.round((count.done / count.of) * 100) : 0;
  // 🎁 Frame B4: a shop from Setnayan's own invite reads "2 of 6 done · from your invite" until it is all in.
  const line = steps
    ? d.fromInvite && steps.done < steps.of
      ? `${formatCount(steps.done)} of ${formatCount(steps.of)} done · from your invite`
      : setupLine(steps)
    : live === null
      ? p.left.length > 0
        ? `Verified · left: ${p.left.map((r) => r.leftWord).join(' · ')}`
        : 'Verified · everything is in'
      : live === 'unread'
        ? 'Your steps could not be counted just now'
        : d.fromInvite && p.done < p.of
          ? `${formatCount(p.done)} of ${formatCount(p.of)} done · from your invite`
          : detailsLine(p);
  const head = line.split(' · ')[0] ?? line;
  const rest = line.slice(head.length);
  // Each service by its taxonomy name (`details-data.ts` → `serviceNames`), never its key — Build 5 F5.
  const services = d.serviceNames;
  // 🏷 Rows that change by request (owner 2026-10-29) and the asks already waiting — the ask card's own inputs.
  const asks = { requestOnly: d.requestOnly, pending: d.openCorrections.map((r) => r.field_key) };

  return (
    <>
      <section className="mx-auto w-full max-w-3xl space-y-4 px-4 pb-32 sm:px-6" data-supplier-details="">
        {/* ‹ + the title, the one pinned row (final check B18). Risen from the avatar, the layer's head names it instead. */}
        <ToolPin route="/vendor-dashboard/profile" inPlace title="Your details" />
        <ShopSegments on="details" figures={detailsFigures({ verified: d.isVerified, docsIn: d.verifyMeasured ? d.docsIn : null, docsTotal: d.docsTotal, done: count ? count.done : null, of: count ? count.of : null, steps: live !== null, papers: seat.owned })} gearBody={gearBody} />
        <div>
          <p className="text-[15px] text-ink" data-details-line="" aria-live="polite">
            {seat.manages ? (
              <>
                <b className="font-semibold">{head}</b>
                {rest}
              </>
            ) : (
              (seat.why ?? DETAILS_ARE_THE_OWNERS)
            )}
          </p>
          {count && seat.manages ? (
            <div
              className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink/10"
              role="meter"
              aria-label={steps ? 'Get your shop live' : 'Your details'}
              aria-valuemin={0}
              aria-valuemax={count.of}
              aria-valuenow={count.done}
            >
              <span
                className="block h-full rounded-full bg-sn-accent transition-[width] duration-500 ease-out motion-reduce:transition-none"
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : null}
        </div>

        <div className="divide-y divide-ink/10" data-details-list="">
          <Fold
            anchor="name"
            lead={<RowIcon icon={Pencil} />}
            data="details-name"
            title="Name and logo"
            line={d.fromInvite && !d.hasLogo ? `${d.businessName} · add a logo` : d.businessName}
            aside={badge('name')}
          >
            <div className="space-y-3 pb-4">
              {d.logoUnavailable ? <CouldNotLoad what="your logo" /> : null}
              <ProfileChecklistEditor
                items={items('name')}
                data={d.profileFields}
                isVerified={d.isVerified}
                showProgress={false}
                asks={asks}
                ownerOnly={!seat.owned}
                mayAsk={seat.manages}
              />
              {/* 🗓 "Since" is two lines (owner 2026-10-29, v13 note 1): "In business since" is the row above (their own
                  year, editable, shown on their page); "On Setnayan since" is HERE, read-only — the month the shop
                  opened on Setnayan. An unread stamp says so, never a date. */}
              <DatesRow
                data="details-on-setnayan-since"
                title={ON_SETNAYAN_SINCE_LABEL}
                line="When your shop opened here"
                end={<span className="shrink-0 text-sm text-ink/60">{onSetnayanSinceLine(d.onSetnayanSince) ?? 'Couldn’t be read just now'}</span>}
              />
              {/* The exact start date (optional) — moved from My Shop's Profile tile with its own Save. */}
              {!seat.owned ? (
                <DatesRow
                  data="details-start-date"
                  wrap
                  title="Business start date"
                  line={OWNER_ONLY_DETAIL}
                  end={<span className="shrink-0 text-sm text-ink/60">{d.businessStartDate ? formatLongDate(d.businessStartDate) : 'Not set'}</span>}
                />
              ) : (
              <NotThroughForm action={updateBusinessStartDate} savedWords="Saved" className="pt-1">
                <label htmlFor="in_business_since_date" className="block text-sm font-medium text-ink">
                  Business start date <span className="font-normal text-ink/55">(optional)</span>
                </label>
                <p className="mt-0.5 text-xs text-ink/55">
                  The exact day you started — powers your business anniversary. Leave blank to use the year above.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    id="in_business_since_date"
                    name="in_business_since_date"
                    type="date"
                    max={new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10)}
                    defaultValue={d.businessStartDate ?? ''}
                    className="input-field max-w-[12rem]"
                  />
                  <button type="submit" className="button-primary min-h-11">
                    Save
                  </button>
                </div>
              </NotThroughForm>
              )}
            </div>
          </Fold>

          <Fold
            anchor="what"
            lead={<RowIcon icon={ListChecks} />}
            data="details-what"
            title="What you do"
            line={services.length ? `${services.join(' · ')}${d.fromInvite ? ' · from your invite' : ''}` : 'Not set yet'}
            aside={badge('what')}
          >
            <div className="space-y-3 pb-4">
              <ProfileChecklistEditor
                items={items('what')}
                data={d.profileFields}
                isVerified={d.isVerified}
                showProgress={false}
                asks={asks}
                ownerOnly={!seat.owned}
                mayAsk={seat.manages}
              />
              {seat.manages ? (
                <>
              {/* W1-B26: asked of a venue only, never a cake shop (`asksVenueType`). */}
              {asksVenueType(d.profileFields.services, d.venueType) ? <VenueTypeCard initialVenueType={d.venueType} /> : null}
              <VenueMatchCard
                initialVenueSettings={d.compatibleVenueSettings}
                initialCeremonyTypes={d.compatibleCeremonyTypes}
              />
              {d.pendingCoverageSuggestion ? (
                <SuggestedCoverageCard
                  dossierId={d.pendingCoverageSuggestion.dossierId}
                  suggestions={d.pendingCoverageSuggestion.suggestions}
                />
              ) : null}
                </>
              ) : (
                <p className="text-sm text-ink/70">{MATCHES_ARE_SET_BY}</p>
              )}
            </div>
          </Fold>

          <Fold
            anchor="where"
            lead={<RowIcon icon={MapPin} />}
            data="details-where"
            title="Where you work"
            line={d.profileFields.location_city || d.profileFields.hq_address || 'Not set yet'}
            aside={badge('where')}
          >
            <div className="space-y-3 pb-4">
              <ProfileChecklistEditor
                items={items('where')}
                data={d.profileFields}
                isVerified={d.isVerified}
                showProgress={false}
                asks={asks}
                ownerOnly={!seat.owned}
                mayAsk={seat.manages}
              />
              {branchBody}
            </div>
          </Fold>

          <Fold
            anchor="contact"
            lead={<RowIcon icon={Phone} />}
            data="details-contact"
            title="Contact"
            line={[d.profileFields.contact_phone, d.profileFields.contact_email].filter(Boolean).join(' · ') || 'Not set yet'}
            aside={badge('contact')}
          >
            <div className="space-y-3 pb-4">
              <ProfileChecklistEditor
                items={items('contact')}
                data={d.profileFields}
                isVerified={d.isVerified}
                showProgress={false}
                asks={asks}
                ownerOnly={!seat.owned}
                mayAsk={seat.manages}
              />
              {seat.page ? (
                <PublicLineCard vendorId={d.vendorId} seat={seat} initialTagline={d.tagline} initialWebsite={d.website} fairWords={d.fairWords} />
              ) : (
                <p className="text-sm text-ink/70">{seat.why}</p>
              )}
              {!seat.manages ? (
                <p className="text-sm text-ink/70">{SWITCHES_ARE_SET_BY}</p>
              ) : d.visibilityMeasured ? (
                <VisibilityCard
                  initialSameDayAvailable={d.sameDayAvailable}
                  initialSocialFeatureOptOut={d.socialFeatureOptOut}
                  isVerified={d.isVerified}
                  isPaidTier={d.tier != null && d.tier !== 'free'}
                  alreadyFeatured={d.socialAlreadyFeatured}
                  owned={seat.owned}
                />
              ) : (
                // 🪪 Refused, the card is not drawn with its switches OFF and a Save that would write OFF (A5-G5-05).
                <ReadFailedNote mark="details-visibility">We couldn&rsquo;t load where else you show up right now.</ReadFailedNote>
              )}
            </div>
          </Fold>

          <DatesRow
            data="details-about"
            lead={<RowIcon icon={Pencil} />}
            title="About"
            line={d.about ? d.about.split(/(?<=[.!?])\s/)[0] : 'Optional · one paragraph on your page'}
            badge={d.about ? { tone: 'ok', word: 'Done' } : { tone: 'quiet', word: 'Optional' }}
            href={`${routes.vendorDashboard.shop.index()}?edit=about`}
          />

          {/* 🔎 Deep Search, explained (owner 2026-10-29, v13 note 2) — before the papers, as drawn. Not in the App
              Store / Play Store shell, which refuses it (`d.deepSearch` is null there). */}
          {d.deepSearch && seat.manages ? (
            <Fold
              anchor="deep-search"
              lead={<RowIcon icon={Globe} />}
              data="details-deep-search"
              title="Deep Search"
              line={deepSearchFoldLine(d.lastDeepSearch)}
              aside={
                !d.deepSearch.eligible ? (
                  <Badge tone="quiet" data="details-deep-search">
                    Verified shops
                  </Badge>
                ) : null
              }
              popovers
            >
              <DeepSearchCard offer={d.deepSearch} last={d.lastDeepSearch} businessName={d.businessName} />
            </Fold>
          ) : null}

          {/* 🏪 "Your documents" MOVED to the Shop ⚙ › Verification and documents (owner 2026-10-31, "Yes follow your
              recommendation" — DECISION_LOG "SHOP ⚙ — WHAT A SUPPLIER SETS ONCE"). `#docs` still lands: it opens the ⚙
              on that fold (`shop-settings.tsx`). */}
          <Fold
            anchor="pay"
            lead={<RowIcon icon={Wallet} />}
            data="details-pay"
            title="How clients pay you"
            line={
              !seat.manages
                ? 'Set by the owner or a Shop Manager'
                : !d.pay.measured
                ? 'Could not be read just now'
                : d.pay.methods.length
                  ? d.pay.methods.map((m) => m.label || m.provider || m.method_type).join(' · ')
                  : 'Add GCash or a bank'
            }
            aside={seat.manages ? badge('pay') : null}
          >
            <div className="pb-4">{seat.manages ? payBody : <p className="text-sm text-ink/70">{PAY_IS_SET_BY}</p>}</div>
          </Fold>

          <Fold anchor="fix" data="details-fix" title="Something wrong?" line="Ask us to correct it" lead={<RowIcon icon={MessageSquareWarning} />}>
            <div className="pb-4">
              {seat.manages ? (
              <RequestCorrectionCard
                currentSlug={d.slug}
                isVerified={d.isVerified}
                requestOnly={d.requestOnly}
                setUpBySetnayan={d.setUpBySetnayan}
                openRequests={d.openCorrections}
              />
              ) : (
                <p className="text-sm text-ink/70">{CORRECTIONS_ARE_ASKED_BY}</p>
              )}
            </div>
          </Fold>
        </div>
      </section>

      {p.firstLeft && seat.owned ? (
        <SupplierThumbRow name="details" label="Your details">
          <OpenFoldButton anchor={p.firstLeft} label="Add what is left" />
        </SupplierThumbRow>
      ) : null}
    </>
  );
}
