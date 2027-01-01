'use client';

/**
 * record-card-folds — THE GROUPS OF THE COUPLE'S SUPPLIER RECORD CARD (Booked prototype v4, owner-approved 2026-10-29).
 *
 * Drawn by `NewManualVendorModal` in edit mode, inside its ONE form, under its ONE Save — the same Form rows, picker,
 * address field and plan rows the add sheet uses, laid out as the guest card's folds. Kept in its own file so the
 * modal's add path and this edit path never draw a field twice in one file (one writer per fact).
 */

import { manilaDayKey } from '@/lib/manila-clock';
import type { MouseEvent } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { actionButtonClass } from '@/components/action-button-class';
import { routes } from '@/lib/routes';
import { Fold } from '@/app/_components/fold';
import { formatPhp } from '@/lib/php';
import type { CoverCatalogFolder } from '@/lib/shortlist-taxonomy';
import type { SelfAddedSupplierPrefill } from '../vendors/actions';
import { AddressPinField } from './address-pin-field';
import { ServicesCoveredPicker } from './services-covered-picker';
import { PaymentPlanRows } from './payment-plan-rows';
import { PayWaysEditor } from './pay-ways-editor';
import { VendorDirectPay } from './vendor-direct-pay';
import { payWaysAsDirectPay } from '@/lib/self-added-pay-ways';
import { PriceBasisRows } from './price-basis-rows';
import { agreedSuffix, type SelfAddedBasis } from '@/lib/self-added-price-basis';
import { typedPesos } from '@/lib/read-pesos';

/** "How the price works ▾" — the modal owns the choice and the agreed count (the add sheet draws the same rows). */
export type RecordBasisRows = {
  basis: SelfAddedBasis;
  onBasis: (b: SelfAddedBasis) => void;
  /** The guests / hours agreed, as kept ('' = none yet). */
  countKept: string;
  onCountKeep: (t: string) => void;
};

/** A Form row's keep: the sheet's own Save sends the form, so keeping has nothing to write. */
const KEEP = () => ({ ok: true as const });

/** The one line each closed fold of the record card shows — read from the form, so it is what Save will post. */
export type RecordLines = { contact: string | null; price: string | null; place: string | null; services: string };

export function recordLines(edit: SelfAddedSupplierPrefill | undefined, categoryLabel: string, fd: FormData | null): RecordLines {
  if (!edit) return { contact: null, price: null, place: null, services: categoryLabel };
  const get = (k: string, fallback: string) => (fd && fd.has(k) ? String(fd.get(k) ?? '') : fallback).trim();
  const contact = [get('contact_person', edit.contactPerson), get('contact_number', edit.contactNumber)].filter(Boolean).join(' · ');
  const priceN = typedPesos(get('total_cost_php', edit.price));
  const inc = get('inclusions', edit.inclusions)
    .split('\n')
    .filter((x) => x.trim()).length;
  const price =
    Number.isFinite(priceN) && priceN >= 0 && get('total_cost_php', edit.price) !== '' // ₱0 is a price
      ? `${formatPhp(priceN)}${inc ? ` · ${inc} inclusion${inc === 1 ? '' : 's'}` : ''}`
      : null;
  const addr = get('address', edit.address);
  const tail = addr.split(',').slice(-2).join(',').replace(/^,?\s*/, '').trim();
  const covers = fd ? fd.getAll('covers').length : edit.covers.length;
  return {
    contact: contact || null,
    price,
    place: addr ? tail || addr : null,
    services: covers ? `${categoryLabel} + ${covers} more` : categoryLabel,
  };
}

/** Today in Manila, as YYYY-MM-DD — only the fallback for a prefill that carried no plan dates. */
function todayIso(): string {
  return manilaDayKey();
}

/**
 * THE RECORD CARD'S GROUPS (Booked prototype v4, owner-approved 2026-10-29 — "a cleaner redesign for it like a guest
 * card"): the guest card's folds — title at the left, the one-line summary at the right, one open at a time — over
 * EVERY field and control the record sheet had. Contact · Price (+ Inclusions) · Payment plan · How to pay them ·
 * Place · Services. Every field still posts into the ONE form the ONE Save sends (`updateSelfAddedSupplier`); a shut
 * fold keeps its fields mounted (`Fold`), so nothing is lost by not opening it.
 */
export function RecordCardFolds({
  eventId,
  edit,
  category,
  categoryLabel,
  coverCatalog,
  addressRequired,
  pending,
  nameKept,
  priceKept,
  priceNumber,
  keptTotalPhp,
  basisRows,
  lines,
  planLine,
  payLine,
  onPlanLine,
  onPayLine,
  onName,
  onNameKeep,
  onPriceType,
  onPriceKeep,
  onMoved,
  onPay,
}: {
  eventId: string;
  edit: SelfAddedSupplierPrefill;
  category: string;
  categoryLabel: string;
  coverCatalog?: readonly CoverCatalogFolder[];
  addressRequired: boolean;
  pending: boolean;
  nameKept: string;
  priceKept: string;
  /** What the payment plan adds up to: the typed total (null = none yet). */
  priceNumber: number | null;
  /** The KEPT total the plan's dated rows count from — the modal works it out for every basis. */
  keptTotalPhp?: number | null;
  basisRows?: RecordBasisRows;
  lines: RecordLines;
  planLine: { text: string; warn: boolean } | null;
  payLine: string | null;
  onPlanLine: (text: string, warn: boolean) => void;
  onPayLine: (line: string | null) => void;
  onName: (t: string) => void;
  onNameKeep: (t: string) => void;
  onPriceType: (t: string) => void;
  onPriceKeep: (t: string) => void;
  onMoved: () => void;
  /** "Record a payment" pressed: the sheet keeps what was typed and closes before the payments open. */
  onPay: (e: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const row = (last = false) => `px-0.5 ${last ? '' : 'border-b border-ink/10'}`;
  const keptTotal = Number(priceKept.replace(/,/g, ''));
  // The Price fold's closed line follows the choice (v2): "₱162,000 · 120 guests agreed".
  const countN = basisRows ? Number(basisRows.countKept.replace(/,/g, '')) : NaN;
  const suffix =
    basisRows && Number.isFinite(countN) && countN > 0 ? agreedSuffix({ basis: basisRows.basis, count: countN }) : null;
  const priceSummary = suffix && priceNumber != null ? `${formatPhp(priceNumber)} · ${suffix}` : lines.price;
  return (
    <div data-record-card-folds="" className="border-t border-ink/10">
      <Fold title="Contact" summary={lines.contact ?? 'Add who to call'} summaryEnd defaultOpen className={row()} data="record-contact">
        <FormRows width="wide" data="add-manual-contact">
          <TypedRow
            name="Supplier name"
            fieldName="business_name"
            value={nameKept}
            empty="Their name"
            required
            maxLength={128}
            autoCapitalize="words"
            attrs={{ 'data-manual-field': 'business_name' }}
            onType={onName}
            onKeep={(t) => {
              onNameKeep(t);
              return { ok: true as const };
            }}
          />
          <TypedRow
            name="Contact person"
            fieldName="contact_person"
            value={edit.contactPerson}
            maxLength={128}
            autoCapitalize="words"
            about={{ words: 'Who to call · usually the same as Supplier name.' }}
            attrs={{ 'data-manual-field': 'contact_person' }}
            onKeep={KEEP}
          />
          <TypedRow
            name="Contact number"
            fieldName="contact_number"
            value={edit.contactNumber}
            placeholder="+63 9XX XXX XXXX"
            maxLength={32}
            inputMode="tel"
            about={{ words: 'Mobile preferred · e.g. +63 917 555 1234' }}
            attrs={{ 'data-manual-field': 'contact_number' }}
            onKeep={KEEP}
          />
        </FormRows>
      </Fold>

      <Fold title="Price" summary={priceSummary ?? 'Set the price'} summaryEnd className={row()} data="record-price">
        <PriceBasisRows
          basis={basisRows?.basis ?? 'fixed'}
          onBasis={basisRows?.onBasis ?? (() => {})}
          totalKept={priceKept}
          totalAbout={{ words: 'What you agreed, in pesos. The payment plan has to add up to it — change it and the unpaid payments re-split to match.' }}
          onTotalType={onPriceType}
          onTotalKeep={onPriceKeep}
          countKept={basisRows?.countKept ?? ''}
          onCountType={() => {}}
          onCountKeep={basisRows?.onCountKeep ?? (() => {})}
          after={
            <TypedRow
              name="Inclusions"
              fieldName="inclusions"
              value={edit.inclusions}
              long
              maxLength={2000}
              about={{ words: 'One per line — what the price covers.' }}
              attrs={{ 'data-manual-field': 'inclusions' }}
              onKeep={KEEP}
            />
          }
        />
      </Fold>

      <Fold
        title="Payment plan"
        summary={planLine?.text ?? 'No payments yet'}
        summaryEnd
        className={row()}
        data="record-plan"
        popovers
      >
        <div className="pb-3">
          <PaymentPlanRows
            totalPhp={priceNumber}
            disabled={pending}
            // A SAVED plan re-opens exactly as saved — even one saved with no payments; only a supplier with no plan
            // yet gets the starter.
            initial={edit.planRows.length > 0 || edit.planSaved ? edit.planRows : undefined}
            dated={{
              dates: edit.planDates ?? { lockIso: todayIso(), eventIso: null },
              seqs: edit.planSeqs,
              settledSeqs: edit.settledSeqs,
              heldPhp: edit.heldPhp,
              keptTotalPhp: keptTotalPhp !== undefined ? keptTotalPhp : Number.isFinite(keptTotal) && keptTotal > 0 ? keptTotal : null,
              lastReplot: edit.lastReplot ?? null,
              onLine: onPlanLine,
            }}
          />
          {/* 💸 MONEY ALREADY PAID (dec18 walk, 13 Dec 2026). The walk's contract hands "already booked?" to this sheet
              (`add-your-own-walk.tsx`), and a hand-added supplier with a recorded payment IS booked (DECISION_LOG
              2026-10-20) — the claim's Approve books it then, and only then the supplier reaches their day and their
              scanner. This sheet had no way to record one, and the add sheet that did is behind a kill switch, so a
              couple who paid a reservation fee could never say so. The door opens the shipped writer (the workspace's
              Log a payment, `logPayment`); nothing new writes money. */}
          <Link
            href={`${routes.dashboard.vendors.workspace(eventId, edit.vendorId)}?tab=payments`}
            className={actionButtonClass('neutral', { extra: 'mt-2' })}
            data-tone="neutral"
            data-record-pay-door=""
            onClick={(e) => onPay(e, `${routes.dashboard.vendors.workspace(eventId, edit.vendorId)}?tab=payments`)}
          >
            <Check aria-hidden className="h-4 w-4" strokeWidth={1.9} />
            <span className="lbl">Record a payment</span>
          </Link>
        </div>
      </Fold>

      <Fold
        title="How to pay them"
        summary={payLine ?? 'Not added yet'}
        summaryEnd
        className={row()}
        data="record-pay"
        tip="Where you send the money — a photo of their QR, the account details, or both — so you are not digging through messages on the day. Setnayan does not send or track it; nothing here creates a payment."
        popovers
      >
        <div className="pb-3">
          <PayWaysEditor eventId={eventId} initial={edit.payWays === undefined ? [] : edit.payWays} disabled={pending} onSummary={onPayLine} />
          {/* The saved ways in the SHIPPED direct-pay sheet — its look and its always-on disclosure (owner 2026-11-13). */}
          {edit.payWays && edit.payWays.length > 0 ? (
            <div className="pt-3" data-record-direct-pay="">
              <VendorDirectPay vendorName={edit.name.trim() || 'this supplier'} methods={payWaysAsDirectPay(edit.payWays)} />
            </div>
          ) : null}
        </div>
      </Fold>

      <Fold title="Place" summary={lines.place ?? 'Add their address'} summaryEnd className={row()} data="record-place">
        <div className="pb-3">
          <AddressPinField required={addressRequired} disabled={pending} initialAddress={edit.address} initialPin={edit.pin ?? null} />
        </div>
      </Fold>

      <Fold
        title="Services"
        summary={lines.services}
        summaryEnd
        className={row(true)}
        data="record-services"
        tip={`${categoryLabel} is the category you added them under. Tick any other service their price covers — one booking, one price, counted once across all of them.`}
        popovers
      >
        <div className="pb-3">
          <ServicesCoveredPicker
            eventId={eventId}
            category={category}
            homeTile={edit.homeTile}
            ownLabel={categoryLabel}
            catalog={coverCatalog}
            initialSelected={edit.covers}
            disabled={pending}
            move={{ vendorId: edit.vendorId, name: edit.name.trim() || 'This supplier', claimAsk: edit.claimAsk }}
            onMoved={onMoved}
          />
        </div>
      </Fold>
    </div>
  );
}

