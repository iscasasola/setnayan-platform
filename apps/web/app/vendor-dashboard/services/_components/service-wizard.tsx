'use client';

import { giftLimitPctOrDefault } from '@/lib/setnayan-gift';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Circle, FileText, Lock } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { Field } from '@/app/_components/forms/field';
import { SubmitButton } from '@/app/_components/submit-button';
import { FileUpload } from '@/app/_components/file-upload';
import { PricingBasisEditor, IncludedFlags } from './pricing-basis-editor';
import {
  InclusionsEditor,
  DiscountsEditor,
  PriceBracketsEditor,
} from './service-list-editors';
import { ShowcaseMediaFields } from './showcase-media-fields';
import { ServiceCardLivePreview } from './service-card-live-preview';
import { CustomizationStep } from './customization-step';
import { commitVendorService } from '../actions';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import { serviceWizardSteps } from '@/lib/service-customization-draft';
import { cardPriceLine } from '@/lib/canvas-form-snapshot';
import {
  PUBLISH_COACH_MESSAGE,
  inclusionsAreSet,
  unmetPublishRequirements,
} from '@/lib/service-publish-gate';
import { formatCount } from '@/lib/format-number';
import { markReturnAsNext, returnMovesOn } from '@/lib/return-moves-on';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * ServiceWizard — the guided "create a service" flow (vendor Services builder
 * redesign, owner 2026-06-20). One <form> posting to commitVendorService (the
 * single atomic save). All step sections live in the DOM (so every field
 * submits); only the active one is shown.
 *
 * The listing is the MENU; the per-couple price/terms are negotiated in the
 * inquiry (owner 2026-06-20). Two things the listing does NOT carry anymore:
 *   • Availability/limits live on a CALENDAR the vendor names + assigns
 *     services to (owner 2026-06-20 "the calendar has the limits, not the
 *     service") — not a per-service field here.
 *   • Payment plans are offered during negotiation (owner 2026-06-20), not
 *     declared on the listing.
 * So the card is simple: a photo + category/title → from-price → the Setnayan
 * gift yes/no → comes-with. Publish needs a category (route), a PHOTO and a
 * PRICE; the gift is optional (owner 2026-09-09) and so, historically, was
 * the price — see `unmetPublishRequirements` for the one live answer.
 */

type OtherCategory = { value: string; label: string };

export function ServiceWizard({
  categoryValue,
  categoryLabel,
  otherCategories,
  coverages = [],
  vendorProfileId,
  claimToken = null,
  giftLimitPct = null,
}: {
  categoryValue: string;
  categoryLabel: string;
  otherCategories: OtherCategory[];
  coverages?: { id: number; label: string }[];
  vendorProfileId: string;
  /**
   * PR-C — when present, this service-create came from a couple's claim QR.
   * commitVendorService reads it and (after the create) registers the new
   * service to that couple's plan (event_vendors.service_id). Null on the
   * normal "add a service" flow.
   */
  claimToken?: string | null;
  /** 🎁 `platform_settings.gift_limit_pct`, read by the page (C2 → C4). Absent → the ruled default. */
  giftLimitPct?: number | null;
}) {
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState('');
  /** The supplier's whole say over the Setnayan gift: yes or no. */
  const [giftOn, setGiftOn] = useState(false);
  const [linkCount, setLinkCount] = useState(0);
  const [coverageId, setCoverageId] = useState('');
  const [photoKey, setPhotoKey] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const [hasPrice, setHasPrice] = useState(false);
  /** At least one named "what's included" line (read off the live form). */
  const [hasInclusions, setHasInclusions] = useState(false);

  /**
   * Does this card carry a price yet?
   *
   * The three pricing bases and the pax-bracket table are drawn by
   * `PricingBasisEditor` / `PriceBracketsEditor`, which own their own inputs —
   * the wizard keeps no copy of any of them. So the answer is read off the LIVE
   * FORM, using `cardPriceLine`, the same function the card preview above uses
   * and the same `priceIsSet` rule the server and the database trigger apply. A
   * second reading of "is this priced" is how a Publish button ends up
   * disagreeing with the save.
   *
   * Same mechanic as `ServiceCardLivePreview`, for the same reason: the bracket
   * editor writes React-controlled HIDDEN inputs, whose updates fire no native
   * DOM event, so the listeners alone would miss a price typed into a bracket.
   */
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const read = () => {
      try {
        const data = new FormData(form);
        setHasPrice(cardPriceLine(data).hasPrice);
        setHasInclusions(inclusionsAreSet(data.getAll('inclusion_label').map((v) => String(v))));
      } catch {
        /* a mid-render read never breaks the form */
      }
    };
    read();
    form.addEventListener('input', read);
    form.addEventListener('change', read);
    const tick = setInterval(read, 400);
    return () => {
      form.removeEventListener('input', read);
      form.removeEventListener('change', read);
      clearInterval(tick);
    };
  }, []);

  // ★ Customization ships FLAG-DARK behind the existing package-authoring flag
  // (NEXT_PUBLIC_*, so it inlines into this client bundle). Off ⇒ the step is
  // absent from the sequence AND unmounted below, so the wizard posts exactly
  // the fields it posts today. `serviceWizardSteps` is pure and lives in
  // lib/service-customization-draft.ts so that guarantee is unit-testable.
  const customizationEnabled = packageAuthoringEnabled();

  // Step sequence — the links step prunes out when the vendor has no other
  // categories to bundle.
  const steps = useMemo(
    () =>
      serviceWizardSteps({
        hasOtherCategories: otherCategories.length > 0,
        customizationEnabled,
      }),
    [otherCategories.length, customizationEnabled],
  );

  const clamped = Math.min(step, steps.length - 1);
  const activeId = steps[clamped]?.id ?? 'what';
  const isLast = clamped === steps.length - 1;
  const hasPhoto = photoKey.trim().length > 0;
  /**
   * What is still missing before this card may face a couple, asked of
   * `lib/service-publish-gate.ts` — the one function the two server actions,
   * `save_vendor_service` and the `enforce_service_publish_gate` trigger also
   * ask. The cover photo USED TO BE this wizard's own extra rule; since
   * 2026-09-11 (H2) it is in the shared gate beside "what's included", so the
   * wizard asks the same question the save does and nothing more.
   */
  const unmetToPublish = unmetPublishRequirements({
    hasPrice,
    hasCover: hasPhoto,
    hasInclusions,
  });
  const canPublish = unmetToPublish.length === 0;

  const show = (id: string) => (activeId === id ? {} : { hidden: true });

  // Every one-line field's Return key reads "next" on a phone — same as the canvas maker.
  useEffect(() => {
    markReturnAsNext(formRef.current);
  });

  return (
    // ⏎ RETURN NEVER SAVES THE CARD (2026-11-05) — the same guard canvas-maker.tsx carries (owner 2026-11-04, "after
    // i placed the price, it finished"). This older form is the one shown while the canvas-maker flag is off, and a
    // price + Return here submitted it the same way. lib/return-moves-on.ts
    <NotThroughForm ref={formRef} action={commitVendorService} onKeyDown={returnMovesOn} className="space-y-5">
      <input type="hidden" name="category" value={categoryValue} />
      {/* C3 2026-08-28 — always empty here on purpose. The wizard takes its
          category from the URL route and has no kind-SEARCH band (that only
          exists on the canvas), so there is never a genuine search miss to
          collect from this screen. The field still has to exist — see
          canvas-field-parity.test.ts, which keeps commitVendorService
          untouchable by requiring both renderings post the same field set. */}
      <input type="hidden" name="collected_kind_phrase" value="" />
      {claimToken ? (
        <input type="hidden" name="claim_token" value={claimToken} />
      ) : null}

      {/* Progress */}
      <ol className="flex flex-wrap gap-1.5">
        {steps.map((s, i) => (
          <li
            key={s.id}
            aria-current={i === clamped ? 'step' : undefined}
            className={`rounded-full px-2.5 py-1 text-[13px] font-medium ${
              i === clamped
                ? 'bg-ink text-cream'
                : i < clamped
                  ? 'bg-ink/10 text-ink'
                  : 'bg-[color:var(--m-paper-2)] text-[color:var(--m-slate-2)]'
            }`}
          >
            {i + 1}. {s.label}
          </li>
        ))}
      </ol>

      {/* v20: the live card preview — the wizard IS one <form>, every step's
          fields stay mounted (hidden sections still submit), so the preview
          honestly mirrors the exact card across all steps as the vendor types
          (same mount idiom as the inline AddServiceForm). */}
      <ServiceCardLivePreview leafPathLabel={categoryLabel} />

      {/* 1 · What you offer — category + cover photo + title */}
      <section {...show('what')} className="space-y-3">
        <div>
          <p className="text-[11.5px] font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">Category</p>
          <p className="mt-1 flex items-center gap-2 text-lg font-medium text-ink">
            <Lock aria-hidden className="h-4 w-4 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
            {categoryLabel}
          </p>
          <p className="mt-1 text-[13px] text-[color:var(--m-slate-2)]">This is what you&rsquo;re listing. Pick a different one from the Services page if it&rsquo;s wrong.</p>
        </div>
        <Field
          label="Cover photo"
          htmlFor="primary_photo_r2_key"
          help="Couples see this on your service card — it's the first thing they notice. PNG, JPEG, or WebP up to 5 MB. Required to publish."
        >
          {/* watermark: owner-locked 2026-07-03 — service COVERS carry the
              SETNAYAN watermark like every other marketplace photo (closes the
              cover/showcase inconsistency; per the 2026-05-21 directive). */}
          <FileUpload
            bucket="media"
            pathPrefix={`vendors/${vendorProfileId}/services`}
            name="primary_photo_r2_key"
            unsavedHint="press Publish service or Save as draft below"
            onChange={(v) => setPhotoKey(typeof v === 'string' ? v : '')}
            maxSizeMB={5}
            acceptedTypes={['image/png', 'image/jpeg', 'image/webp']}
            mark="supplier"
            frame="square"
            previews="service-card"
            compressImage
            variant="square"
            qrGuard
          />
        </Field>
        <Field label="Listing title (optional)" htmlFor="title">
          <input
            id="title"
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            className="input-field"
          />
        </Field>
      </section>

      {/* 2 · Pricing */}
      <section {...show('price')} className="space-y-3">
        {coverages.length > 0 ? (
          <Field label="Coverage (optional)" htmlFor="coverage_id">
            {/* One dropdown — PickMenu, never a raw <select>; the value rides a hidden input. */}
            <input type="hidden" id="coverage_id" name="coverage_id" value={coverageId} />
            <PickMenu
              label="Coverage"
              value={coverageId}
              options={[{ key: '', label: '— not assigned —' }, ...coverages.map((c) => ({ key: String(c.id), label: c.label }))]}
              onPick={setCoverageId}
              dataAttr="data-wizard-coverage"
              className="min-h-11"
            />
          </Field>
        ) : null}
        {/* Wizard parity (2026-07-03): the same pricing surface the inline
            My Shop editors ship — three pricing bases + Fixed-only pax
            brackets. The flat starting-price input this replaces underfed the
            card; the server recomputes the synced "from ₱X" anchor. */}
        <PricingBasisEditor
          idPrefix="wiz"
          category={categoryValue}
          defaults={{
            pricing_basis: 'fixed',
            starting_price_php: null,
            base_pax: null,
            added_pax_price_php: null,
            per_pax_price_php: null,
            min_pax: null,
            hour_base_php: null,
            min_hours: null,
            extra_hour_php: null,
          }}
          fixedExtra={<PriceBracketsEditor initial={[]} />}
        />
        <p className="text-[13px] text-[color:var(--m-slate-2)]">A &ldquo;from&rdquo; anchor. The real number is quoted in each couple&rsquo;s inquiry.</p>
        <Field label="Crew size (optional)" htmlFor="crew_size">
          <input id="crew_size" name="crew_size" type="number" min={0} step={1} className="input-field" />
        </Field>
        {/* Crew meal + transport included flags (defaults not-included, matching
            the inline form). Replaces the old "Crew meal required" checkbox —
            the server keeps crew_meal_required = NOT crew_meal_included so the
            0007 budget bridge can't misrepresent the vendor. */}
        <IncludedFlags
          idPrefix="wiz"
          category={categoryValue}
          defaults={{ crew_meal_included: false, transport_included: false, transport_flat_fee_php: null }}
        />
        <details className="bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-ink">Pricing rules (advanced) — optional</summary>
          <div className="mt-3 space-y-3">
            <InfoTip
              label="Skip these and you can still publish."
              labelAs="p"
              labelClassName="text-[13px] text-[color:var(--m-slate-2)]"
              align="start"
            >
              Starting points the platform uses — the real numbers are set in each couple&rsquo;s inquiry.
            </InfoTip>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Recommended lead (months)" htmlFor="recommended_lead_time_months">
                <input id="recommended_lead_time_months" name="recommended_lead_time_months" type="number" min={0} step="0.5" className="input-field" />
              </Field>
              <Field label="Last-minute ends (months)" htmlFor="last_minute_end_months">
                <input id="last_minute_end_months" name="last_minute_end_months" type="number" min={0} step={1} className="input-field" />
              </Field>
              <Field label="Last-minute surcharge (%)" htmlFor="last_minute_surcharge_pct">
                <input id="last_minute_surcharge_pct" name="last_minute_surcharge_pct" type="number" min={0} max={100} step={1} className="input-field" />
              </Field>
            </div>
          </div>
        </details>
      </section>

      {/* 3 · The Setnayan gift — a yes or a no, never an amount */}
      <section {...show('perk')} className="space-y-2">
        {/*
          ⚠ A HIDDEN INPUT, NOT A CHECKBOX: an unchecked checkbox submits
          nothing, and the save RPC reads a missing key as "leave it alone" so
          that retiring the old free-text field cannot erase the two live cards
          still promising through it. "No" has to travel as a real value.
        */}
        <input type="hidden" name="includes_setnayan_gift" value={giftOn ? 'on' : 'off'} />
        <InfoTip
          label="Include a Setnayan gift?"
          labelAs="p"
          labelClassName="text-[15px] font-semibold text-ink"
          align="start"
        >
          <span className="block">
            Free Papic photos for every couple who books this card, in your name — worked out from your booking fee.
          </span>
          <span className="mt-1 block">
            Say yes and every couple who books this card gets{' '}
            <span className="font-medium">free Papic photos</span> for their event,
            given in your name. How many is worked out from your booking fee and shown on the quote —
            there is nothing here for you to set. It is added to your lock bill, capped at {giftLimitPctOrDefault(giftLimitPct)}% of
            that fee.
          </span>
        </InfoTip>
        <div className="grid grid-cols-2 gap-2 [&_.ab]:w-full" role="group" aria-label="Include a Setnayan gift">
          {[
            { on: true, label: 'Yes, include it' },
            { on: false, label: 'No, not on this card' },
          ].map((opt) => (
            <ActionButton
              key={opt.label}
              tone={giftOn === opt.on ? 'brand' : 'neutral'}
              icon={giftOn === opt.on ? Check : Circle}
              label={opt.label}
              aria-pressed={giftOn === opt.on}
              onClick={() => setGiftOn(opt.on)}
            />
          ))}
        </div>
        <p className="text-[13px] text-[color:var(--m-slate-2)]">Optional: your card publishes either way.</p>
      </section>

      {/* 4 · Value & media — inclusions, discounts, showcase media (wizard
          parity 2026-07-03: same editors as the inline My Shop form; all
          optional, replace-all on save). */}
      <section {...show('extras')} className="space-y-3">
        <InfoTip label="Make the card sell itself" labelAs="p" labelClassName="text-sm font-medium text-ink" align="start">
          All optional — free items bundled into your price, discounts couples can qualify for, and real photos or a short clip of your work.
        </InfoTip>
        <InclusionsEditor initial={[]} />
        <DiscountsEditor initial={[]} />
        <ShowcaseMediaFields
          vendorProfileId={vendorProfileId}
          unsavedHint="press Publish service or Save as draft below"
        />
      </section>

      {/* 5 · ★ Customization — what a couple may change about this service.
          Flag-dark: unmounted entirely when the flag is off, so it contributes
          no field to the submitted FormData. */}
      {customizationEnabled ? (
        <section {...show('custom')} className="space-y-3">
          <CustomizationStep categoryValue={categoryValue} categoryLabel={categoryLabel} />
        </section>
      ) : null}

      {/* 6 · Comes with (links) — only when the vendor offers other categories */}
      {otherCategories.length > 0 ? (
        <section {...show('links')} className="space-y-2">
          <p className="text-sm font-medium text-ink">What&rsquo;s included with this service?</p>
          <p className="text-[13px] text-[color:var(--m-slate-2)]">Pick other things you offer that come bundled — couples see &ldquo;comes with&rdquo; on your card. Up to 6.</p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {otherCategories.map((c) => (
              <label key={c.value} className="flex min-h-11 items-center gap-2 border-b border-[color:var(--m-line)] py-2 text-[15px] text-ink">
                <input
                  type="checkbox"
                  name="linked"
                  value={c.value}
                  onChange={(e) => setLinkCount((n) => n + (e.target.checked ? 1 : -1))}
                  className="h-5 w-5 accent-mulberry"
                />
                {c.label}
              </label>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5 · Review & publish */}
      <section {...show('review')} className="space-y-3">
        <p className="text-sm font-medium text-ink">Review</p>
        <dl className="space-y-1.5 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-4 text-[15px]">
          <Recap k="Category" v={categoryLabel} />
          <Recap k="Cover photo" v={hasPhoto ? 'Added' : '— none yet (required to publish)'} />
          {title ? <Recap k="Title" v={title} /> : null}
          {/* Pricing recap lives in the live card preview above — it reads the
              form directly, so it can honestly show whichever basis is active. */}
          <Recap k="Price" v={hasPrice ? 'Set' : '— not set (required to publish)'} />
          <Recap k="Setnayan gift" v={giftOn ? 'Included' : '— not included'} />
          {linkCount > 0 ? <Recap k="Comes with" v={`${formatCount(linkCount)} service${linkCount === 1 ? '' : 's'}`} /> : null}
        </dl>
        <InfoTip
          label="Availability is set on your Calendar."
          labelAs="p"
          labelClassName="text-[13px] text-[color:var(--m-slate-2)]"
          align="start"
        >
          Payment terms are agreed in each couple&rsquo;s inquiry — so this listing stays simple.
        </InfoTip>
        {/* The refusal NAMES EVERY missing thing, one line each. The old copy
            enumerated combinations of two by hand and could only ever mention
            two; with the price in the gate that shape would silently hide the
            third and send the vendor back to a card that still will not
            publish. Saving a draft is offered in the same breath — it is the
            escape, and it is never refused. */}
        {!canPublish ? (
          <div role="status" className="space-y-1 text-[14px] font-semibold" style={{ color: 'rgb(var(--color-warn))' }}>
            {unmetToPublish.map((requirement) => (
              <p key={requirement}>{PUBLISH_COACH_MESSAGE[requirement]}</p>
            ))}
            <p>You can save this as a draft for now and finish it later.</p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <SubmitButton
            name="publish"
            value="true"
            disabled={!canPublish}
            className={actionButtonClass('brand', { main: true })}
            pendingLabel="Publishing…"
          >
            <Check aria-hidden strokeWidth={2} />
            <span className="lbl">Publish service</span>
          </SubmitButton>
          <SubmitButton
            name="publish"
            value="false"
            className={actionButtonClass('neutral')}
            pendingLabel="Saving…"
          >
            <FileText aria-hidden strokeWidth={1.9} />
            <span className="lbl">Save as draft</span>
          </SubmitButton>
        </div>
        {/* § 2.10 — the reassurance a vendor needs before pressing Publish for
          *  the first time: that this is reversible.
          *
          *  ⚠ THE WORDING IS CORRECTED FROM THE DESIGN, DELIBERATELY. The frame
          *  said "paused services keep their reviews" — but reviews attach to
          *  the SHOP, not a service: `vendor_reviews` has NO service column at
          *  all (verified against migration 20260514100000). That sentence would
          *  have promised a per-service mechanism that does not exist, and the
          *  first vendor to hide a service expecting its own review history to
          *  follow it would have found nothing.
          *
          *  What IS true: hiding flips `is_active` and touches nothing else, so
          *  the card returns byte-identical. That is what this says. */}
        <p className="text-[13px] text-[color:var(--m-slate-2)]">
          You can hide a card any time — it comes back exactly as you left it.
        </p>
      </section>

      {/* Nav chrome (hidden on the final step, which has its own submit buttons) */}
      {!isLast ? (
        <div className="flex items-center justify-between border-t border-[color:var(--m-line)] pt-4">
          <ActionButton
            tone="neutral"
            quiet
            icon={ArrowLeft}
            label="Back"
            disabled={clamped === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          />
          <ActionButton
            tone="brand"
            main
            icon={ArrowRight}
            label="Continue"
            onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
          />
        </div>
      ) : null}
    </NotThroughForm>
  );
}

function Recap({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 py-2">
      <dt className="text-[color:var(--m-slate-2)]">{k}</dt>
      <dd className="text-right font-medium text-ink">{v}</dd>
    </div>
  );
}
