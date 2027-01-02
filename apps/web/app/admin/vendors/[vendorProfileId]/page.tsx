import { AreaFence } from '@/app/admin/_components/area-fence';
import { shopPath } from '@/lib/shop-address';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { Building2, FileSearch, Layers, Pencil, RotateCw, ShieldCheck, Undo2, Users, Wallet } from 'lucide-react';
import { Badge } from '@/app/_components/badge';
import { ActionButton } from '@/components/action-button';
import {
  RecordBack,
  RecordFacts,
  RecordFold,
  RecordFolds,
  RecordHead,
  RecordNote,
  RecordRow,
  RecordRows,
  RecordSection,
  RECORD_LINK,
} from '@/app/admin/_components/record-kit';
import { ViewAsControl } from '@/app/admin/_components/view-as-control';
import { adminFindAndHelp } from '@/app/admin/find-and-help-actions';
import { SEAL_LABEL } from '@/lib/shop-seals';
import {
  CATEGORY_CHOICES,
  HAND_SET_MAX_DAYS,
  HAND_SET_SEAL_CHOICES,
  SUPPLIER_AUDIT_ACTION,
  SUPPLIER_ERROR,
  SUPPLIER_NOTICE,
  SUSPEND_OTHER,
  SUSPEND_REASONS,
  isHandSetSeal,
} from '@/lib/admin-help/supplier';
import { BadgeSheet, EditDetailsSheet, EndBadgeSheet, PutBackSheet, SuspendSheet } from './_components/shop-action-sheets';
import { PageMasthead } from '@/app/_components/page-masthead';
import { ConsoleTable } from '@/app/admin/_components/console-table';
import { requireAdmin } from '@/lib/admin/require-admin';
import { logAdminDataAccess } from '@/lib/admin-data-access';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { isShopLive } from '@/lib/vendor-visibility';
import { formatCount } from '@/lib/format-number';
import { formatCentavosPhp, formatPhpRounded } from '@/lib/php';
import { PAYOUT_STAGE_LABEL, type PayoutStage } from '@/lib/payouts';
import { TIER_LABEL, asVendorTier } from '@/lib/vendor-tier-caps';
import { VERIFICATION_STATE_LABEL, parseVerificationState } from '@/lib/vendor-verification';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { displayServiceLabel } from '@/lib/vendors';
import { cardAnchorId } from '@/lib/service-card-view-model';
import { cardStatusOf } from '@/lib/service-card-moderation';
import { readHeldDueAt } from '@/lib/papers-hold.server';
import { readRenewalRecord } from '@/lib/papers-renewal-admin.server';
import { renewalDayWords, renewalStage } from '@/lib/papers-renewal';
import { RenewalRecordFacts } from './_components/renewal-record';
import { ServiceCardsSection, type AdminServiceCard } from './_components/service-cards-section';
import { SampleShopSwitch } from './_components/sample-shop-switch';
import { verifiedElsewhere } from '@/lib/one-registered-business.server';
import { readSpaceList } from '@/lib/spaces.server';
import { spacesCountLine, tileLine } from '@/lib/spaces';
import { parseBranchReviewState, type BranchReviewState } from '@/lib/vendor-branches';

export const metadata = { title: 'Supplier · Admin', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/**
 * ONE admin page per supplier — /admin/vendors/<vendor_profile_id or S89V-…>.
 *
 * Built 2026-10-01 (admin audit 2026-09-30 row 26 · §3.4). Integrity watch and
 * Repost watch said "Open vendor →" and sent you to /edit, which bounces every
 * CLAIMED shop to the unfiltered list — the shop you were looking at was lost,
 * and there was no page for a claimed supplier at all, only its /plan and
 * /team. This is that page: who runs it, its plan, its team, whether it is
 * checked, what it has been paid, and whether it is a demo shop.
 *
 * 🔑 EVERY READ BINDS ITS ERROR AND RENDERS "Couldn't load" — never `0`, never
 * "none", never a blank. A refused read and a quiet shop look identical as
 * data, and only one of them is true. Held by
 * lib/admin-supplier-page-is-honest.test.ts.
 *
 * 📇 THE SHOP RECORD (owner 14 Nov 2026, "Yes, queue the builds" — the approved 13 Nov drawing
 * `Setnayan-specs/prototypes/admin_pub/people.html`, screen `shop`). The head, the facts, the demo-shop switch, then
 * one fold each: Verification · Plan · Services · Money · Team. Every "Open record" door for a shop (a Work request
 * card, a search row, the Accounts list) lands HERE — `/admin/vendors/<vendor_profile_id or S89V-…>`; `#cards`
 * still lands on the cards (the Services fold opens with the page).
 *
 * Read-only on purpose: every change lives on the page that already owns it
 * (Plan, Team, Verify, Payouts, Edit for an unclaimed shop). This page links
 * there; it does not grow a second copy of any of those forms. (The drawing folds
 * Plan and Team INTO this page; /plan and /team are being edited by open PRs, so
 * their forms move here — and their addresses redirect — once those land.)
 *
 * ONE EXCEPTION, because no other page owns it (admin minimum for the 7 Nov
 * 2026 supplier registration): "Service cards" (#cards) lists every card of the
 * shop and carries the only take-down / put-back / remove-photo controls in the
 * console (./card-actions.ts).
 */

const PAYOUT_CAP = 10;
const CARD_CAP = 50;
const BRANCH_CAP = 100;

type BranchRow = {
  branch_id: string;
  branch_label: string | null;
  branch_city: string | null;
  cancelled_at: string | null;
  included_in_plan: boolean | null;
  review_state: string | null;
};

/** 🏬 A branch's review, in the words the supplier reads (owner 8 Dec 2026: papers first, one at a time). */
const BRANCH_REVIEW_WORD: Record<Exclude<BranchReviewState, 'accepted'>, string> = {
  draft: 'Request · papers not sent',
  waiting: 'Waiting for Setnayan',
  sent_back: 'Sent back',
};

const PUBLIC_ID_RE = /^S89V-[0-9A-Za-z]{10}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COULD_NOT_LOAD = "Couldn't load";

function fmtDate(v: string | null | undefined): string {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  // 🕗 F-A-09 (admin walk 13 Nov 2026): Manila time, never the server's UTC day.
  return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila' });
}

type Props = {
  params: Promise<{ vendorProfileId: string }>;
  searchParams?: Promise<{ card?: string; card_error?: string; saved?: string; error?: string }>;
};

/** What the last card action did — the result line above "Service cards". */
const CARD_RESULT: Readonly<Record<string, string>> = {
  'taken-down': 'Card taken down. Couples can no longer see it, and the supplier has been told why.',
  'back-live': 'Card put back. It is live again, and the supplier has been told.',
  'back-draft': 'Take-down lifted. The card was not live before, so it is back as a draft.',
  'back-draft-gate':
    'Take-down lifted, but the card could not go live again (it is missing a cover, a price or what is included). It is a draft; the supplier has been told.',
  'photo-removed': 'Photo removed from the card. The supplier has been told why.',
};

type CardRow = {
  vendor_service_id: string;
  public_id: string | null;
  title: string | null;
  category: string | null;
  pricing_basis: string | null;
  starting_price_php: number | null;
  per_pax_price_php: number | null;
  is_active: boolean | null;
  taken_down_at: string | null;
  taken_down_reason: string | null;
  primary_photo_r2_key: string | null;
  showcase_photo_r2_keys: string[] | null;
};

function cardPrice(c: CardRow): string {
  if (c.pricing_basis === 'per_pax' && c.per_pax_price_php) return `${formatPhpRounded(c.per_pax_price_php)} per guest`;
  if (c.starting_price_php) return `From ${formatPhpRounded(c.starting_price_php)}`;
  return 'No price yet';
}

type PayoutRow = {
  payout_id: string;
  public_id: string | null;
  payout_stage: PayoutStage | null;
  vendor_net_centavos: number | null;
  amount_centavos: number | null;
  scheduled_at: string | null;
  paid_at: string | null;
  on_hold: boolean | null;
};

export default async function AdminSupplierPage({ params, searchParams }: Props) {
  const { userId: adminUserId } = await requireAdmin();
  const { vendorProfileId: rawId } = await params;
  const sp = (await searchParams) ?? {};
  const cardResult = sp.card ? (CARD_RESULT[sp.card] ?? null) : null;
  const cardError = sp.card_error?.slice(0, 300) ?? null;
  const id = decodeURIComponent(rawId).trim();
  const byPublicId = PUBLIC_ID_RE.test(id);
  if (!byPublicId && !UUID_RE.test(id)) notFound();

  const admin = createAdminClient();

  // ── the shop itself ─────────────────────────────────────────────────────
  const shopRead = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, public_id, user_id, business_name, business_slug, location_city, contact_email, contact_phone, services, public_visibility, verification_state, tier_state, tier_expires_at, is_demo, created_at, next_renewal_due_at, papers_lapsed_at, last_verified_at, registration_number_raw, registration_number_needs_review, fraud_suspended_at, fraud_banned_at',
    )
    .eq(byPublicId ? 'public_id' : 'vendor_profile_id', id)
    .maybeSingle();
  if (shopRead.error) {
    logQueryError('admin/vendors/[vendorProfileId]:shop', shopRead.error);
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <PageMasthead title="Supplier" />
        <p role="alert" className="rounded-lg bg-mulberry/10 p-4 text-sm text-mulberry">
          {COULD_NOT_LOAD} this supplier — the database refused the read. This is not the same as the
          supplier not existing.
        </p>
      </main>
    );
  }
  const shop = shopRead.data;
  if (!shop) notFound();
  const shopId = shop.vendor_profile_id as string;
  const ownerId = (shop.user_id as string | null) ?? null;

  // ── 🔒 one registered business (owner 2026-11-22) ─────────────────────────
  // The shop's DTI/SEC number, any OTHER shop verified under it (the ONE predicate the approval asks,
  // `registration_number_verified_holder`), and its branches — each carries this number, never its own.
  const [branchRead, numberHolder] = await Promise.all([
    admin
      .from('vendor_branches')
      .select('branch_id, branch_label, branch_city, cancelled_at, included_in_plan, review_state')
      .eq('parent_vendor_profile_id', shopId)
      .order('created_at', { ascending: true })
      .limit(BRANCH_CAP),
    verifiedElsewhere(shopId, admin),
  ]);
  if (branchRead.error) logQueryError('admin/vendors/[vendorProfileId]:branches', branchRead.error);
  const registrationNumber = (shop.registration_number_raw as string | null)?.trim() || null;
  const registrationCell = registrationNumber
    ? `${registrationNumber}${shop.registration_number_needs_review ? ' · flagged: on another shop too' : ''}`
    : 'None yet';
  const branches = branchRead.error ? null : ((branchRead.data ?? []) as BranchRow[]);
  const openBranches = (branches ?? []).filter((b) => !b.cancelled_at).length;
  const branchSummary =
    branches === null
      ? COULD_NOT_LOAD
      : branches.length === 0
        ? 'No branches'
        : `${formatCount(openBranches)} open${branches.length > openBranches ? ` · ${formatCount(branches.length - openBranches)} cancelled` : ''}`;
  const holderCell: ReactNode | null =
    numberHolder.kind === 'unreadable' ? (
      COULD_NOT_LOAD
    ) : numberHolder.kind === 'held' ? (
      <Link href={`/admin/vendors/${numberHolder.holderId}`} className={RECORD_LINK}>
        {numberHolder.holderName?.trim() || 'A shop without a name'} ›
      </Link>
    ) : null;

  // ── 🧰 Shop actions (owner 11 Dec 2026, rulings 15–17; drawing PR #8983 board 3) ───────────────────────
  // Three reads, together: the badges set by hand still running, the shop's own web addresses, and — only while the
  // shop is suspended — the newest manual suspend row, which says whether THIS record's door made the suspension
  // (then it may be put back here) or the fraud desk did. Each refused read says so in its own row.
  const nowIso = new Date().toISOString();
  const suspendedAt = (shop.fraud_suspended_at as string | null) ?? null;
  const [overrideRead, domainRead, suspendRead] = await Promise.all([
    admin
      .from('shop_seal_overrides')
      .select('seal_override_id, seal, reason, starts_at, ends_at')
      .eq('vendor_profile_id', shopId)
      .is('ended_at', null)
      .gt('ends_at', nowIso)
      .order('ends_at', { ascending: true }),
    admin
      .from('custom_domains')
      .select('domain_id, domain, verified_at, created_at')
      .eq('owner_type', 'vendor')
      .eq('owner_id', shopId)
      .order('created_at', { ascending: true }),
    suspendedAt
      ? admin
          .from('admin_audit_log')
          .select('metadata')
          .eq('action', SUPPLIER_AUDIT_ACTION['supplier.suspend'])
          .eq('target_id', shopId)
          .order('created_at', { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [] as Array<{ metadata: unknown }>, error: null }),
  ]);
  if (overrideRead.error) logQueryError('admin/vendors/[vendorProfileId]:seal-overrides', overrideRead.error);
  if (domainRead.error) logQueryError('admin/vendors/[vendorProfileId]:custom-domains', domainRead.error);
  if (suspendRead.error) logQueryError('admin/vendors/[vendorProfileId]:suspend-audit', suspendRead.error);
  const handBadges = overrideRead.error
    ? null
    : ((overrideRead.data ?? []) as Array<{ seal_override_id: string; seal: string; reason: string; starts_at: string; ends_at: string }>);
  const domains = domainRead.error
    ? null
    : ((domainRead.data ?? []) as Array<{ domain_id: string; domain: string; verified_at: string | null; created_at: string }>);
  const lastSuspendStamp = ((suspendRead.data ?? [])[0]?.metadata as { suspended_at?: unknown } | null | undefined)?.suspended_at;
  /** 'manual' = this record's door suspended it (it may be put back here) · 'fraud' = the fraud desk did · null = unread. */
  const suspendedBy: 'manual' | 'fraud' | null = !suspendedAt
    ? null
    : suspendRead.error
      ? null
      : typeof lastSuspendStamp === 'string' && new Date(lastSuspendStamp).getTime() === new Date(suspendedAt).getTime()
        ? 'manual'
        : 'fraud';
  const manilaDay = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const badgeMinDate = manilaDay(Date.now() + 86_400_000);
  const badgeMaxDate = manilaDay(Date.now() + (HAND_SET_MAX_DAYS - 1) * 86_400_000);

  // ── who runs it ─────────────────────────────────────────────────────────
  const ownerRead = ownerId
    ? await admin.from('users').select('user_id, display_name, email').eq('user_id', ownerId).maybeSingle()
    : null;
  if (ownerRead?.error) logQueryError('admin/vendors/[vendorProfileId]:owner', ownerRead.error);
  const ownerLabel = !ownerId
    ? 'Not claimed yet'
    : ownerRead?.error
      ? COULD_NOT_LOAD
      : ((ownerRead?.data?.display_name as string | null)?.trim() ||
        (ownerRead?.data?.email as string | null) ||
        'Account without a name');

  // ── team size (head-only; its error decides its own cell) ───────────────
  const teamRead = await admin
    .from('vendor_team_members')
    .select('vendor_team_member_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', shopId);
  if (teamRead.error) logQueryError('admin/vendors/[vendorProfileId]:team', teamRead.error);
  const teamCell =
    teamRead.error || teamRead.count === null
      ? COULD_NOT_LOAD
      : `${formatCount(teamRead.count)} ${teamRead.count === 1 ? 'person' : 'people'}`;

  // ── latest verification application ─────────────────────────────────────
  const appRead = await admin
    .from('vendor_verification_applications')
    .select('status, submitted_at, decided_at')
    .eq('vendor_profile_id', shopId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (appRead.error) logQueryError('admin/vendors/[vendorProfileId]:verification', appRead.error);
  const applicationCell = appRead.error
    ? COULD_NOT_LOAD
    : appRead.data
      ? `${String(appRead.data.status).replace(/_/g, ' ')} · sent ${fmtDate(appRead.data.submitted_at as string | null)}`
      : 'No documents sent yet';

  // ── payouts (the newest few; the full list lives on Payouts) ────────────
  const payoutRead = await admin
    .from('vendor_payouts')
    .select('payout_id, public_id, payout_stage, vendor_net_centavos, amount_centavos, scheduled_at, paid_at, on_hold')
    .eq('vendor_profile_id', shopId)
    .order('created_at', { ascending: false })
    .limit(PAYOUT_CAP);
  if (payoutRead.error) logQueryError('admin/vendors/[vendorProfileId]:payouts', payoutRead.error);
  const payouts = payoutRead.error ? null : ((payoutRead.data ?? []) as PayoutRow[]);

  // ── 🏛 spaces (owner 19 Nov, drawing screen 14: "Admin read-only view sits on the shop page") ───────────────
  // Null = refused: the fold says so, never "no spaces".
  const spaces = await readSpaceList(admin, shopId);

  // ── service cards (every one — live, draft or taken down) ───────────────
  const cardRead = await admin
    .from('vendor_services')
    .select(
      'vendor_service_id, public_id, title, category, pricing_basis, starting_price_php, per_pax_price_php, is_active, taken_down_at, taken_down_reason, primary_photo_r2_key, showcase_photo_r2_keys',
    )
    .eq('vendor_profile_id', shopId)
    .order('created_at', { ascending: true })
    .limit(CARD_CAP);
  if (cardRead.error) logQueryError('admin/vendors/[vendorProfileId]:cards', cardRead.error);
  const shopIsLive = isShopLive(shop);
  const slug = (shop.business_slug as string | null) ?? null;
  const cards: AdminServiceCard[] | null = cardRead.error
    ? null
    : await Promise.all(
        ((cardRead.data ?? []) as CardRow[]).map(async (c) => {
          const status = cardStatusOf(c);
          const coverKey = c.primary_photo_r2_key?.trim() || null;
          const showcaseKeys = (c.showcase_photo_r2_keys ?? []).filter((k) => k && k.trim());
          const [coverUrl, ...showcaseUrls] = await Promise.all(
            [coverKey, ...showcaseKeys].map((k) => (k ? displayUrlForStoredAsset(k).catch(() => null) : null)),
          );
          return {
            id: c.vendor_service_id,
            publicId: c.public_id,
            title: c.title?.trim() || 'Card without a name',
            kind: c.category ? displayServiceLabel(c.category) : 'No category',
            price: cardPrice(c),
            status,
            takenDownReason: c.taken_down_reason,
            cover: coverKey ? { key: coverKey, url: coverUrl ?? null } : null,
            showcase: showcaseKeys.map((key, i) => ({ key, url: showcaseUrls[i] ?? null })),
            publicHref:
              status === 'live' && shopIsLive && slug
                ? `${shopPath(slug)}${c.public_id ? `?service=${encodeURIComponent(c.public_id)}` : ''}#${cardAnchorId(c.public_id, c.vendor_service_id)}`
                : null,
          };
        }),
      );

  // 📄 Papers renewal §5 — only for a verified shop inside its renewal window or past it.
  // 🕰 Papers sent in time and waiting on us: the TRUE day is shown, never the moved one. Not read → no renewal block.
  const heldDueAt = await readHeldDueAt(shopId);
  const renewalDueAt = heldDueAt ?? (shop.next_renewal_due_at as string | null) ?? null;
  const renewalAt = heldDueAt === undefined ? null : renewalStage(
    {
      verified: shop.verification_state === 'verified',
      dueAt: renewalDueAt,
      lapsedAt: (shop.papers_lapsed_at as string | null) ?? null,
    },
    new Date(),
  );
  const renewal = renewalAt
    ? await readRenewalRecord(shopId, new Date(), (shop.papers_lapsed_at as string | null) ?? null)
    : null;

  // RA 10173 who-viewed-whom — the owner's account shows this page was opened.
  after(async () => {
    if (!ownerId) return;
    await logAdminDataAccess(admin, {
      adminUserId,
      accessedUserId: ownerId,
      surface: 'admin_supplier_page',
      context: { vendor_profile_id: shopId },
    });
  });

  const tier = asVendorTier(shop.tier_state as string | null);
  const verification = parseVerificationState(shop.verification_state);
  const name = (shop.business_name as string | null)?.trim() || 'Supplier without a name';
  // 🧰 What the last help act did — the sentence for its code, never the code itself.
  const helpNotice = sp.saved ? (SUPPLIER_NOTICE[sp.saved] ?? null) : null;
  const helpFailure = sp.error ? (SUPPLIER_ERROR[sp.error] ?? 'That did not go through. Nothing changed.') : null;
  const bannedAt = (shop.fraud_banned_at as string | null) ?? null;
  const suspensionLine = bannedAt
    ? 'Banned by the fraud desk'
    : !suspendedAt
      ? 'Not suspended'
      : suspendedBy === 'manual'
        ? `Suspended ${fmtDate(suspendedAt)} from this page`
        : suspendedBy === 'fraud'
          ? `Suspended ${fmtDate(suspendedAt)} by the fraud desk`
          : `Suspended ${fmtDate(suspendedAt)} · ${COULD_NOT_LOAD} who suspended it`;
  const domainLine =
    domains === null
      ? COULD_NOT_LOAD
      : domains.length === 0
        ? 'None of its own'
        : domains.map((d) => `${d.domain} · ${d.verified_at ? `verified since ${fmtDate(d.verified_at)}` : `not verified yet · added ${fmtDate(d.created_at)}`}`).join(' · ');
  const shopActionsSummary = bannedAt ? 'Banned' : suspendedAt ? 'Suspended' : 'edit · suspend · badge · web address';

  const runBy: ReactNode =
    ownerId && !ownerRead?.error ? (
      <Link href={`/admin/users/${ownerId}`} className={RECORD_LINK}>
        {ownerLabel} ›
      </Link>
    ) : (
      ownerLabel
    );
  const planSummary = `${TIER_LABEL[tier]} · ${
    shop.tier_expires_at ? `until ${fmtDate(shop.tier_expires_at as string)}` : 'no end date'
  }`;
  const liveCards = (cards ?? []).filter((c) => c.status === 'live').length;
  const downCards = (cards ?? []).filter((c) => c.status === 'taken_down').length;
  const servicesSummary =
    cards === null
      ? COULD_NOT_LOAD
      : `${formatCount(cards.length)} cards · ${formatCount(liveCards)} live${downCards > 0 ? ` · ${formatCount(downCards)} taken down` : ''}`;
  const payoutSummary =
    payouts === null ? COULD_NOT_LOAD : payouts.length === 0 ? 'no payouts' : `${formatCount(payouts.length)} newest payouts`;

  return (
    <main className="mx-auto w-full max-w-[760px] px-4 py-6 sm:px-6">
      <RecordBack href="/admin/accounts?tab=vendors" label="All suppliers" />
      {/* The record's name IS the content here, so the masthead carries it. */}
      <PageMasthead titleNode={name} />
      <RecordHead
        small={`Shop${ownerId ? '' : ' · unclaimed'} · ${shop.public_id as string}${slug ? ` · ${shopPath(slug)}` : ''}`}
        name={name}
        badges={
          <>
            <Badge tone={verification === 'verified' ? 'ok' : 'quiet'}>{VERIFICATION_STATE_LABEL[verification]}</Badge>
            <Badge tone={shopIsLive ? 'ok' : 'quiet'}>{shopIsLive ? 'Shows in search' : 'Not in search'}</Badge>
            {bannedAt || suspendedAt ? <Badge tone="quiet">{bannedAt ? 'Banned' : 'Suspended'}</Badge> : null}
          </>
        }
      />

      {/* 👁 View as (ruling 14) — the control is the view-as builder's; this page only mounts it where the drawing puts it. */}
      <ViewAsControl kind="supplier" targetId={shopId} name={name} />

      {helpNotice ? (
        <div role="status" className="my-3 flex flex-wrap items-center gap-2 text-sn-base font-semibold text-ink">
          <span className="min-w-0 flex-1">{helpNotice}</span>
          {/* ↩ Suspend can be undone (drawing: "the toast offers Undo") — offered while the suspension is still this door's. */}
          {sp.saved === 'help_shop_suspended' && suspendedBy === 'manual' ? (
            <AreaFence area="help" level="escalated" note="side">
              <form action={adminFindAndHelp}>
                <input type="hidden" name="op" value="supplier.unsuspend" />
                <input type="hidden" name="vendor_profile_id" value={shopId} />
                <input type="hidden" name="reason" value="Undone right after the suspend." />
                <ActionButton tone="neutral" icon={<Undo2 aria-hidden strokeWidth={1.9} />} label="Undo" type="submit" />
              </form>
            </AreaFence>
          ) : null}
        </div>
      ) : null}
      {helpFailure ? (
        <p role="alert" className="my-2 rounded-lg bg-mulberry/10 p-3 text-sn-base text-mulberry">
          {helpFailure}
        </p>
      ) : null}

      <RecordFacts
        label="Shop"
        items={[
          ['Run by', runBy],
          ['City', (shop.location_city as string | null) || '—'],
          // One definition of live (lib/vendor-visibility.ts): `is_published` is a dead column nothing in the
          // approval flow sets.
          ['Shows in search', shopIsLive ? 'Yes' : 'No'],
          ['Joined', fmtDate(shop.created_at as string | null)],
        ]}
      />
      {!ownerId ? (
        <div className="mt-2">
          <ActionButton tone="brand" icon={<Pencil aria-hidden strokeWidth={1.9} />} label="Edit this unclaimed shop" href={`/admin/vendors/${shopId}/edit`} />
        </div>
      ) : null}
      {/* 🧪 Sample shop (owner, 6 Nov 2026) — one switch, saves in place; writes `is_demo`. */}
      <div className="mt-3">
        <SampleShopSwitch shopId={shopId} initial={shop.is_demo === true} />
      </div>

      <RecordFolds>
        <RecordFold title="Verification" anchor="verification" summary={`${VERIFICATION_STATE_LABEL[verification]} · ${applicationCell}`}>
          <RecordFacts
            items={[
              ['State', VERIFICATION_STATE_LABEL[verification]],
              ['Latest application', applicationCell],
              ['Registration number', registrationCell],
              ...(holderCell ? ([['Verified under this number', holderCell]] as const) : []),
            ]}
          />
          {numberHolder.kind === 'held' ? (
            <RecordNote>
              One registered business has one verified shop (owner, 22 Nov 2026). {verification === 'verified'
                ? 'Both shops were verified before that rule; neither badge is taken back.'
                : 'This shop cannot be verified while that shop holds the number.'}
            </RecordNote>
          ) : null}
          <div className="mt-3">
            <ActionButton tone="brand" icon={<ShieldCheck aria-hidden strokeWidth={1.9} />} label="Verification queue" href="/admin/verify" />
          </div>
          {/* 🔁 Ruling 18: both re-runs refresh the evidence on the verify desk. Neither ever approves; a person decides. */}
          <RecordRows label="Check again">
            <RecordRow
              title="Run the checks again"
              line="The automatic checks run on the latest papers. The result waits on the verification desk."
              right={
                <AreaFence area="verification" level="basic" note="side">
                  <form action={adminFindAndHelp}>
                    <input type="hidden" name="op" value="supplier.rerun_checks" />
                    <input type="hidden" name="vendor_profile_id" value={shopId} />
                    <ActionButton tone="neutral" icon={<RotateCw aria-hidden strokeWidth={1.9} />} label="Run" name="Run the checks again" type="submit" />
                  </form>
                </AreaFence>
              }
            />
            <RecordRow
              title="Read the papers again"
              line="Each paper is read again. The new reads show on the verification desk."
              right={
                <AreaFence area="verification" level="basic" note="side">
                  <form action={adminFindAndHelp}>
                    <input type="hidden" name="op" value="supplier.reread_papers" />
                    <input type="hidden" name="vendor_profile_id" value={shopId} />
                    <ActionButton tone="neutral" icon={<FileSearch aria-hidden strokeWidth={1.9} />} label="Read" name="Read the papers again" type="submit" />
                  </form>
                </AreaFence>
              }
            />
          </RecordRows>
        </RecordFold>

        {renewalAt && renewal ? (
          <RecordFold
            title="Renewal"
            anchor="renewal"
            defaultOpen
            summary={heldDueAt ? 'Waiting for our answer' : renewalAt.stage === 'lapsed' ? 'Free · Unverified' : `Due ${renewalDueAt ? renewalDayWords(renewalDueAt) : ''}`}
          >
            <RenewalRecordFacts
              stage={renewalAt.stage}
              dueAt={renewalDueAt}
              held={Boolean(heldDueAt)}
              lastVerifiedAt={(shop.last_verified_at as string | null) ?? null}
              record={renewal}
            />
          </RecordFold>
        ) : null}

        <RecordFold title="Plan" anchor="plan" summary={planSummary}>
          <RecordFacts
            items={[
              ['Tier', TIER_LABEL[tier]],
              ['Subscription ends', shop.tier_expires_at ? fmtDate(shop.tier_expires_at as string) : 'No end date'],
            ]}
          />
          <RecordNote>Tier, end date, founding supplier and SKU comps are set on the plan page.</RecordNote>
          <div className="mt-3">
            <ActionButton tone="brand" icon={<Layers aria-hidden strokeWidth={1.9} />} label="Change plan" href={`/admin/vendors/${shopId}/plan`} />
          </div>
        </RecordFold>

        <RecordFold title="Services" anchor="services" defaultOpen summary={servicesSummary}>
          {cardResult ? (
            <p role="status" className="mb-2 rounded-lg bg-success-100 p-3 text-sm text-success-900">
              {cardResult}
            </p>
          ) : null}
          {cardError ? (
            <p role="alert" className="mb-2 rounded-lg bg-danger-100 p-3 text-sm text-danger-900">
              {cardError}
            </p>
          ) : null}
          <ServiceCardsSection shopId={shopId} cards={cards} cap={CARD_CAP} />
        </RecordFold>

        <RecordFold
          title="Spaces"
          anchor="spaces"
          summary={spaces === null ? 'Couldn’t load' : spaces.length === 0 ? 'None · read-only' : `${spacesCountLine(spaces)} · read-only`}
        >
          {spaces === null ? (
            <p role="alert" className="text-sm text-ink/70">
              Couldn&rsquo;t load this shop&rsquo;s spaces just now.
            </p>
          ) : spaces.length === 0 ? (
            <RecordNote>This shop has no halls, rooms or rentals set.</RecordNote>
          ) : (
            <RecordFacts items={spaces.slice(0, 40).map((s) => [s.name, [tileLine(s), s.inRepair > 0 ? `${s.inRepair} in repair` : ''].filter(Boolean).join(' · ')] as [string, string])} />
          )}
          <RecordNote>Read-only. The shop sets its spaces on Shop › Spaces.</RecordNote>
        </RecordFold>

        <RecordFold title="Money" anchor="money" summary={payoutSummary}>
          <RecordSection
            label="Payouts"
            right={
              <Link
                href={`/admin/payouts?filter=all&vendor=${shopId}`}
                className={RECORD_LINK}
              >
                All their payouts ›
              </Link>
            }
          >
            <ConsoleTable
              rows={payouts}
              readPermitted
              readError={payoutRead.error}
              reads="this supplier's payouts"
              cap={PAYOUT_CAP}
              label="Newest payouts to this supplier"
              minWidth="18rem"
              rowKey={(p) => p.payout_id}
              empty={{
                Icon: Wallet,
                title: 'No payouts yet',
                // F-A-09: apply-then-pay — couples pay suppliers directly; only a legacy booking ever paid through Setnayan.
                blurb: 'Couples pay suppliers directly, so nothing is paid out here. Only an older booking paid through Setnayan would show.',
              }}
              columns={[
                {
                  header: 'Payout',
                  mono: true,
                  cell: (p) => p.public_id ?? '—',
                },
                {
                  header: 'Stage',
                  hideBelow: 'md',
                  cell: (p) => (p.payout_stage ? PAYOUT_STAGE_LABEL[p.payout_stage] : '—'),
                },
                {
                  header: 'Amount',
                  align: 'right',
                  cell: (p) => formatCentavosPhp(p.vendor_net_centavos ?? p.amount_centavos),
                },
                {
                  header: 'Status',
                  cell: (p) =>
                    p.paid_at ? `Paid ${fmtDate(p.paid_at)}` : p.on_hold ? 'On hold' : `Due ${fmtDate(p.scheduled_at)}`,
                },
              ]}
            />
          </RecordSection>
        </RecordFold>

        <RecordFold title="Branches" anchor="branches" summary={branchSummary}>
          <ConsoleTable
            rows={branches}
            readPermitted
            readError={branchRead.error}
            reads="this supplier's branches"
            cap={BRANCH_CAP}
            label="This supplier's branches"
            minWidth="18rem"
            rowKey={(b) => b.branch_id}
            empty={{ Icon: Building2, title: 'No branches', blurb: 'This shop has not opened a branch.' }}
            columns={[
              { header: 'Branch', cell: (b) => b.branch_label?.trim() || 'Branch without a name' },
              { header: 'City', hideBelow: 'md', cell: (b) => b.branch_city?.trim() || '—' },
              { header: 'Registration number', mono: true, cell: () => registrationNumber ?? 'None yet' },
              {
                header: 'Status',
                cell: (b) => {
                  if (b.cancelled_at) return 'Cancelled';
                  const review = parseBranchReviewState(b.review_state);
                  if (review !== 'accepted') return BRANCH_REVIEW_WORD[review];
                  return b.included_in_plan ? 'Open · in the plan' : 'Open';
                },
              },
            ]}
          />
          <RecordNote>A branch carries its shop&rsquo;s DTI or SEC registration number; it never has one of its own.</RecordNote>
        </RecordFold>

        <RecordFold title="Team" anchor="team" summary={teamCell}>
          <RecordFacts items={[['People on the team', teamCell]]} />
          <RecordNote>Read-only — admin governance stays with the store&rsquo;s own admins.</RecordNote>
          <div className="mt-3">
            <ActionButton tone="neutral" icon={<Users aria-hidden strokeWidth={1.9} />} label="See team" href={`/admin/vendors/${shopId}/team`} />
          </div>
        </RecordFold>

        {/* 🧰 Shop actions (owner 11 Dec 2026, rulings 15–17; drawing PR #8983 board 3) — the one fold the drawing adds. */}
        <RecordFold title="Shop actions" anchor="shop-actions" summary={shopActionsSummary}>
          <RecordRows label="Shop actions">
            <RecordRow
              title="Edit shop details"
              line={ownerId ? 'Name, city, contact details and categories. The owner is told.' : 'Nobody has claimed this shop yet. Use “Edit this unclaimed shop” above.'}
              right={
                ownerId ? (
                  <EditDetailsSheet
                    shopId={shopId}
                    shopName={name}
                    categories={CATEGORY_CHOICES}
                    initial={{
                      business_name: (shop.business_name as string | null) ?? '',
                      location_city: (shop.location_city as string | null) ?? '',
                      contact_email: (shop.contact_email as string | null) ?? '',
                      contact_phone: (shop.contact_phone as string | null) ?? '',
                      services: (shop.services as string[] | null) ?? [],
                    }}
                  />
                ) : null
              }
            />
            <RecordRow
              title="Suspend shop"
              line={suspensionLine}
              right={
                bannedAt ? null : !suspendedAt ? (
                  <SuspendSheet shopId={shopId} shopName={name} reasons={SUSPEND_REASONS} other={SUSPEND_OTHER} />
                ) : suspendedBy === 'manual' ? (
                  <PutBackSheet shopId={shopId} shopName={name} />
                ) : suspendedBy === 'fraud' ? (
                  <Link href="/admin/fraud" className={RECORD_LINK}>
                    Fraud desk ›
                  </Link>
                ) : null
              }
            />
            <RecordRow
              title="Set a badge by hand"
              line={
                handBadges === null
                  ? `${COULD_NOT_LOAD} the badges set by hand`
                  : handBadges.length === 0
                    ? 'None set by hand. A reason and an end date, always.'
                    : `${formatCount(handBadges.length)} set by hand, running`
              }
              right={<BadgeSheet shopId={shopId} shopName={name} seals={HAND_SET_SEAL_CHOICES} minDate={badgeMinDate} maxDate={badgeMaxDate} />}
            />
            {(handBadges ?? []).map((b) => {
              const label = isHandSetSeal(b.seal) ? SEAL_LABEL[b.seal] : 'A badge';
              return (
                <RecordRow
                  key={b.seal_override_id}
                  title={label}
                  line={`Until ${fmtDate(b.ends_at)} · ${b.reason}`}
                  right={<EndBadgeSheet shopId={shopId} shopName={name} overrideId={b.seal_override_id} sealLabel={label} />}
                />
              );
            })}
            <RecordRow title="Own web address" line={domainLine} />
          </RecordRows>
          <RecordNote>Prices and service cards are never changed here. Every act asks why and is kept in the admin log.</RecordNote>
        </RecordFold>
      </RecordFolds>
    </main>
  );
}

