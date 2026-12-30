import { redirect } from 'next/navigation';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { isStoreShellRequest } from '@/lib/request-platform';
import { vendorPaymentQrDisplayUrl } from '@/lib/vendor-payment-qr-url.server';
import {
  Landmark,
  QrCode,
  Link2,
  Star,
  Eye,
  EyeOff,
  Trash2,
  ShieldAlert,
  Info,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import {
  fetchOwnPaymentMethodsMeasured,
  isShopProActive,
  type ModerationStatus,
  type PaymentMethodType,
  type VendorPaymentMethodRow,
} from '@/lib/vendor-payment-methods';
import { SubmitButton } from '@/app/_components/submit-button';
import { ConfirmForm } from '@/app/_components/confirm-form';
import {
  deletePaymentMethod,
  setPrimaryPaymentMethod,
  togglePaymentMethodShown,
} from './actions';
import { AddPaymentMethod } from './_components/add-payment-method';
import { readAssurance, secondStepOwed } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { routes } from '@/lib/routes';
import { RemovePrimaryOption } from './_components/remove-primary-option';
import { SwitchPrimaryOption } from './_components/switch-primary-option';
import { isCoupleVisible } from '@/lib/deposit-pay-step';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { PageMasthead } from '@/app/_components/page-masthead';
import { StayConfirmForm, StayForm } from '@/app/_components/stay-form';

export const metadata = { title: 'How clients pay you · Supplier · Setnayan' };

type Props = {
  searchParams: Promise<{ msg?: string; error?: string; addpay?: string }>;
  /**
   * YOUR DETAILS (step 5) mounts this surface INSIDE its "How clients pay you" fold: no page masthead, no page
   * padding — the fold is the heading. Default: the full page, exactly as it was.
   */
  embedded?: boolean;
  /**
   * The methods, when the caller has ALREADY read them (Your details reads them once for its "N of 6" line) — so
   * the same render never asks the database twice. Absent → this surface reads them itself, as before.
   */
  preloaded?: { methods: VendorPaymentMethodRow[]; measured: boolean };
  /**
   * ⚙ CUSTOMERS SETTINGS mounts this editor too ("Getting paid", owner 2026-10-28). Its saves come back to Customers
   * with the ⚙ still open (`return_to=customers`, `return_seg`) instead of Your details. Absent → exactly as before.
   */
  returnTo?: { to: 'customers'; seg: string } | null;
};

/** Show only the last 4 digits of an account number; keep short ones whole. */
function maskAccountNumber(raw: string): string {
  const digits = raw.replace(/\s+/g, '');
  if (digits.length <= 4) return raw;
  return `•••• ${digits.slice(-4)}`;
}

const TYPE_META: Record<
  PaymentMethodType,
  { label: string; icon: typeof Landmark }
> = {
  bank: { label: 'Bank / e-wallet', icon: Landmark },
  qr: { label: 'QR code', icon: QrCode },
  link: { label: 'Payment link', icon: Link2 },
};

const MODERATION_BADGE: Partial<
  Record<ModerationStatus, { label: string; className: string }>
> = {
  pending_review: {
    label: 'In review',
    className: 'border-warn-300/70 bg-warn-50 text-warn-800',
  },
  held: {
    label: 'On hold',
    className: 'border-terracotta/30 bg-terracotta/10 text-terracotta-700',
  },
  removed: {
    label: 'Removed',
    className: 'border-ink/15 bg-ink/[0.04] text-ink/55',
  },
};

function cardTitle(m: VendorPaymentMethodRow): string {
  return (
    m.label ||
    m.provider ||
    m.link_domain ||
    TYPE_META[m.method_type].label
  );
}

export default async function VendorPaymentOptionsPage({ searchParams, embedded = false, preloaded, returnTo = null }: Props) {
  const back = returnTo ? (
    <>
      <input type="hidden" name="return_to" value={returnTo.to} />
      <input type="hidden" name="return_seg" value={returnTo.seg} />
    </>
  ) : null;
  const search = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  const { methods, measured: methodsMeasured } =
    preloaded ?? (await fetchOwnPaymentMethodsMeasured(supabase, profile.vendor_profile_id));
  // 💳 Links are a Pro feature, asked through the one flag-aware question
  // (lib/vendor-feature-gate.ts). `linksOpen` = the shop's links count and are
  // shown; `linkAsks` = the switch is on and saving a link asks for Pro.
  const linkAsks = vendorPaywallApplies(await isShopProActive(supabase, profile.vendor_profile_id));
  const isPro = !linkAsks;

  // What clients see now, by the pay screen's own rule: only these can be the primary option.
  const seen = methods.filter((m) => isCoupleVisible(m, isPro));
  const seenIds = new Set(seen.map((m) => m.payment_method_id));
  const othersOf = (id: string) =>
    seen
      .filter((o) => o.payment_method_id !== id)
      .map((o) => ({
        id: o.payment_method_id,
        title: o.account_number ? `${cardTitle(o)} ${maskAccountNumber(o.account_number)}` : cardTitle(o),
      }));
  const noPrimary = methodsMeasured && seen.length > 1 && !methods.some((m) => m.is_primary);

  // Pre-resolve QR thumbnails through the shared helper, which presigns only a
  // ref that satisfies THIS supplier's own policy and
  // passes legacy http(s) values through unchanged.
  const qrThumbnails: Record<string, string> = {};
  await Promise.all(
    methods
      .filter((m) => m.method_type === 'qr' && m.qr_r2_key)
      .map(async (m) => {
        const url = await vendorPaymentQrDisplayUrl(
          m.qr_r2_key as string,
          profile.vendor_profile_id,
        );
        if (url) qrThumbnails[m.payment_method_id] = url;
      }),
  );

  // 🔐 The second step is asked BEFORE the form opens, so nothing typed is lost to it (`requireSecondStep` still asks
  // at the save). Back on this same form after.
  const owed = twoStepSignInOn() ? secondStepOwed(await readAssurance()) : null;
  const formAgain = '/vendor-dashboard/profile?addpay=1#pay';
  const secondStep = owed ? { kind: owed, href: owed === 'setup' ? routes.twoStepSetup(formAgain) : routes.loginCode(formAgain) } : null;

  return (
    <div
      className={
        embedded
          ? 'w-full pb-2'
          : 'mx-auto w-full tab:max-w-3xl px-4 py-10 sm:px-6 lg:px-8'
      }
    >
      {embedded ? null : <PageMasthead title="How clients pay you" />}

      {search.error ? (
        <FormFlash tone="error">
          {search.error}
        </FormFlash>
      ) : null}
      {search.msg ? (
        <FormFlash tone="success">
          {search.msg}
        </FormFlash>
      ) : null}

      <section className="mb-6 space-y-3">
        {noPrimary ? (
          <p className="text-sm text-ink/70">
            No primary option. Clients see your options in the order you added them. Press Make primary on the one you want first.
          </p>
        ) : null}
        {!methodsMeasured ? (
          <div className="rounded-2xl border border-dashed border-ink/20 px-5 py-8 text-center">
            <p className="text-sm font-medium text-ink">
              We couldn&rsquo;t load your payment options right now.
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-ink/55">
              Your saved options are not lost. Refresh in a moment before adding
              one again.
            </p>
          </div>
        ) : methods.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink/20 px-5 py-8 text-center">
            <p className="text-sm font-medium text-ink">No payment options yet.</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-ink/55">
              Add at least one so clients know how to pay you the moment they book. Bank, e-wallet,
              and QR are free on every plan.
            </p>
          </div>
        ) : (
          methods.map((m) => {
            const Icon = TYPE_META[m.method_type].icon;
            const moderation =
              m.moderation_status !== 'approved'
                ? MODERATION_BADGE[m.moderation_status]
                : null;
            const linkHiddenForTier = m.method_type === 'link' && !isPro;
            return (
              <article
                key={m.payment_method_id}
                className="space-y-3 sn-tile p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-terracotta/10 text-terracotta">
                    <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-base font-semibold text-ink">
                        {cardTitle(m)}
                      </h2>
                      {m.is_primary ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-terracotta/30 bg-terracotta/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-terracotta-700">
                          <Star aria-hidden className="h-3 w-3" strokeWidth={2} />
                          Primary
                        </span>
                      ) : null}
                      {moderation ? (
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${moderation.className}`}
                        >
                          {moderation.label}
                        </span>
                      ) : null}
                      {!m.is_shown ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-ink/15 bg-ink/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink/55">
                          <EyeOff aria-hidden className="h-3 w-3" strokeWidth={2} />
                          Hidden
                        </span>
                      ) : null}
                    </div>

                    <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45">
                      {TYPE_META[m.method_type].label}
                    </p>

                    {/* Type-specific details. */}
                    {m.method_type === 'bank' ? (
                      <div className="text-sm text-ink/75">
                        {m.account_name ? <p className="[overflow-wrap:anywhere]">{m.account_name}</p> : null}
                        {m.account_number ? (
                          <p className="font-mono text-ink">
                            {maskAccountNumber(m.account_number)}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {m.method_type === 'qr' ? (
                      <div className="flex items-start gap-3 pt-1">
                        {qrThumbnails[m.payment_method_id] ? (
                          <span className="inline-flex h-16 w-16 shrink-0 overflow-hidden rounded-md border border-ink/10 bg-raised/70">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={qrThumbnails[m.payment_method_id]}
                              alt={`QR for ${cardTitle(m)}`}
                              className="h-full w-full object-contain"
                            />
                          </span>
                        ) : null}
                        {m.decoded_destination ? (
                          <p className="self-center text-sm text-ink/75">
                            {m.decoded_destination}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {m.method_type === 'link' ? (
                      <p className="break-all text-sm text-ink/75">
                        <a
                          href={m.link_url ?? undefined}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-terracotta-700 underline-offset-2 hover:underline"
                        >
                          {m.link_url}
                        </a>
                      </p>
                    ) : null}

                    {m.note ? (
                      <p className="text-xs italic text-ink/55 [overflow-wrap:anywhere]">&ldquo;{m.note}&rdquo;</p>
                    ) : null}

                    {linkHiddenForTier ? (
                      <p className="inline-flex items-center gap-1 text-xs text-ink/55">
                        <Info aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
                        Hidden from clients — payment links come with every paid plan.
                      </p>
                    ) : null}
                  </div>
                </div>

                {m.is_primary && !seenIds.has(m.payment_method_id) ? (
                  <SwitchPrimaryOption others={othersOf(m.payment_method_id)} returnTo={returnTo} />
                ) : null}

                {/* Per-card actions. */}
                <div className="flex flex-wrap items-center gap-2 border-t border-ink/10 pt-3">
                  {!m.is_primary && !seenIds.has(m.payment_method_id) ? (
                    <p className="text-xs text-ink/55">Can&rsquo;t be primary while clients can&rsquo;t see it.</p>
                  ) : null}
                  {!m.is_primary && seenIds.has(m.payment_method_id) ? (
                    <StayForm door="supPayments.setPrimaryPaymentMethod" action={setPrimaryPaymentMethod}>
                      {back}
                      <input type="hidden" name="payment_method_id" value={m.payment_method_id} />
                      <SubmitButton
                        pendingLabel="Saving…"
                        className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 bg-raised/70 px-3 py-1.5 text-xs font-medium text-ink/75 transition-colors hover:border-ink/30 hover:text-ink"
                      >
                        <Star aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Make primary
                      </SubmitButton>
                    </StayForm>
                  ) : null}

                  <StayForm door="supPayments.togglePaymentMethodShown" action={togglePaymentMethodShown}>
                    {back}
                    <input type="hidden" name="payment_method_id" value={m.payment_method_id} />
                    {/* CURRENT value — the action toggles to the opposite. */}
                    <input type="hidden" name="is_shown" value={m.is_shown ? 'true' : 'false'} />
                    <SubmitButton
                      pendingLabel="Saving…"
                      className="inline-flex items-center gap-1.5 rounded-md border border-ink/15 bg-raised/70 px-3 py-1.5 text-xs font-medium text-ink/75 transition-colors hover:border-ink/30 hover:text-ink"
                    >
                      {m.is_shown ? (
                        <>
                          <EyeOff aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Hide from clients
                        </>
                      ) : (
                        <>
                          <Eye aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                          Show to clients
                        </>
                      )}
                    </SubmitButton>
                  </StayForm>

                  {/* A SERVER component cannot hand a client button an
                      onClick — React refuses to serialise the function and the
                      whole console crashes the moment a shop has ONE saved
                      option (prod 2026-09-19). The confirm lives in the client
                      <ConfirmForm> instead. Guard: no-function-props-to-client.test.ts */}
                  {m.is_primary && seen.some((o) => o.payment_method_id !== m.payment_method_id) ? (
                    <RemovePrimaryOption
                      methodId={m.payment_method_id}
                      others={othersOf(m.payment_method_id)}
                      returnTo={returnTo}
                    />
                  ) : (
                    <StayConfirmForm
                      door="supPayments.deletePaymentMethod"
                      action={deletePaymentMethod}
                      title="Remove this payment option?"
                      message={
                        m.is_primary
                          ? 'This is your primary option, and no other option is showing to take its place. Clients will have no way here to pay you until you add or show one.'
                          : seen.length === 1 && seenIds.has(m.payment_method_id)
                            ? 'This is the only option clients can see. They will have no way here to pay you until you add or show one.'
                            : 'Clients will no longer see it.'
                      }
                      confirmLabel="Remove"
                      className="ml-auto"
                    >
                      {back}
                      <input type="hidden" name="payment_method_id" value={m.payment_method_id} />
                      {m.is_primary ? <input type="hidden" name="leave_none" value="yes" /> : null}
                      <SubmitButton
                        pendingLabel="Removing…"
                        className="inline-flex items-center gap-1.5 rounded-md border border-transparent px-3 py-1.5 text-xs font-medium text-ink/55 transition-colors hover:border-danger-200 hover:bg-danger-50 hover:text-danger-700"
                      >
                        <Trash2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Delete
                      </SubmitButton>
                    </StayConfirmForm>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      <AddPaymentMethod
        vendorProfileId={profile.vendor_profile_id}
        linkAsks={linkAsks && !(await isStoreShellRequest())}
        returnTo={returnTo}
        secondStep={secondStep}
        startOpen={search.addpay === '1'}
      />

      <p className="mt-8 flex items-start gap-2 rounded-xl border border-ink/10 bg-ink/[0.02] px-4 py-3 text-xs text-ink/55">
        <ShieldAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-ink/45" strokeWidth={1.75} />
        <span>
          Clients pay you directly — Setnayan never controls these transactions. Always confirm
          you&rsquo;ve received payment before delivering, and keep your own records.
        </span>
      </p>
    </div>
  );
}
