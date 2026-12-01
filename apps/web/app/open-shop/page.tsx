import { Suspense } from 'react';
import { getCurrentUser } from '@/lib/auth';
import { FormPageSkeleton } from '@/components/skeletons';
import { readSentTo } from '@/lib/open-shop-sent-to';
import { parseSupplierPlan, planOfferPath } from '@/lib/supplier-plan-offer';
import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/safe-next';

import { createClient } from '@/lib/supabase/server';
import { shopConsolePath } from '@/lib/shop-console-path';
import { fetchVendorServicePickerVocab } from '@/lib/vendor-service-vocab';
import { getVendorServableEventTypes } from '@/lib/event-types-db';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { OpenShopWizard } from './_components/open-shop-wizard';
import { venueServiceKeys } from '@/lib/venue-size';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { getServicePickerSpecialties, getServicePickerTree } from '@/lib/service-picker-tree.server';
import { readBookingFeeJoinSchedule } from '@/lib/booking-fee-disclosure.server';
import { bookingFeeJoinDisclosure } from '@/lib/booking-fee-disclosure';
import { getOAuthGate, isStoreShellRequest } from '@/lib/request-platform';
import { OAUTH_FLAGS } from '@/app/_components/oauth-button-row';
import { categoryLadder } from '@/lib/vendor-tier-caps';
import { readClaimDoor } from '@/lib/claim-door.server';
import { claimDoorHref } from '@/lib/claim-door';
import { declineVendorInviteByToken } from '@/lib/vendor-invite-actions';
import { ClaimDoor } from './_components/claim-door';
import { loadClaimWordList } from '@/lib/fair-presentation.server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { SUPPLIER_INVITE_COOKIE } from '@/lib/supplier-invite';
import { readInviter } from '@/lib/supplier-invite.server';

/**
 * /open-shop — the ONE smart entry point behind every "Register your business"
 * CTA + the vendor signup landing (owner 2026-07-03). Routes by state:
 *
 *   • logged OUT                     → the wizard, signed out (mode 'create'):
 *     the LAST step (5, "Your account" — owner 2026-11-06, the account goes last;
 *     prototype v16) also creates the account, and "Sign in" opens the sign-in pane over the
 *     wizard (owner 2026-09-22 "account inside step 3" — supersedes the
 *     2026-07-10 login-first bounce to /login?next=/open-shop&as=vendor, which
 *     survives only as the no-JavaScript fallback of that link)
 *   • logged in, shop with a NAME    → /vendor-dashboard (Today — first-timer fix 12)
 *   • logged in, no shop             → the onboarding wizard (mode 'create')
 *   • logged in, never-named shop    → the wizard (mode 'complete' — a fresh
 *     signup's trigger-provisioned bare shop lands here to fill the basics)
 *
 * The wizard collects the owner-locked basics (shop name · primary
 * service · owner name · contact number · company email · location); website
 * + social links and everything else continue on My Shop via the profile
 * checklist + Get-verified journey (owner 2026-07-05).
 */

export const metadata = { title: 'Open your shop' };

export default async function OpenShopPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; error?: string; step?: string; next?: string; taken?: string; check_inbox?: string; after?: string; as?: string; claim?: string; way?: string }>;
}) {
  const { plan: askedPlan, error, step, next, taken, check_inbox: checkInbox, after, as: arrivedAs, claim, way } = await searchParams;
  const claimToken = typeof claim === 'string' && claim.trim() ? claim.trim().slice(0, 200) : null;
  // Where a person who ALREADY has a shop is sent (e.g. "Get your invite link"
  // on /for-suppliers → `?next=/vendor-dashboard/shop/promote`). Same-origin by
  // `safeNext`, and only ever a page of the Shop console — /open-shop is not a
  // general-purpose redirector. Default: Today.
  const landing = shopConsolePath(next);
  const supabase = await createClient();
  const user = await getCurrentUser();
  // Logged out is no longer a bounce (owner 2026-09-22): the wizard renders for a
  // stranger and step 4 creates the account with the shop. Every read below that
  // needs an account is guarded on `user`; the vocab reads are anon-readable, and
  // the tree falls back to the flat select if a read is refused.
  const guest = !user;
  // 🍎 THE APP'S DOOR (controller 22 Nov, drawing `app_supplier_door_2026-11-22`): asked for by the App Store / Play
  // Store shell, the setup sells no plan and shows no price — `?plan=` is dropped (no plan offer, no hidden field), the
  // plan ladder is not read, and the wizard holds the picks to Free. Held by `the-app-supplier-door-names-no-price.test.ts`.
  const storeShell = await isStoreShellRequest();
  const plan = storeShell ? undefined : askedPlan;

  // Own-row read passes RLS. A shop that has a NAME finished onboarding.
  const { data: owned, error: ownedError } = user ? await supabase
    // `vendor_profiles_self` (migration 20271217955839), never the table: the
    // projection names `business_owner_name`, off `authenticated`'s column
    // allowlist, and one denied column refuses the whole query — which here
    // would read as "you have no shop" and restart onboarding over a shop that
    // already exists.
    .from('vendor_profiles_self')
    .select(
      'vendor_profile_id, business_name, business_slug, logo_url, services, event_types, location_city, business_owner_name, business_owner_position, contact_phone, contact_email, hq_address, in_business_since_year',
    )
    .eq('user_id', user.id)
    .maybeSingle() : { data: null, error: null };
  // 🔒 A REFUSED READ IS NOT "NO SHOP". Read as empty, it re-opens the wizard
  // over a shop that already has a name — the restart the view above exists to
  // prevent. Throw to the error screen, which says the truth: try again.
  if (ownedError) {
    throw new Error(`open-shop: could not read your shop (${ownedError.message})`);
  }
  const row = owned as OpenShopRow | null;
  // 🔗 THE CLAIM DOOR (`?claim=<token>`, controller A6 7 Nov): a couple-made claim link opens the door pre-filled.
  // The token is checked by the shipped read (`readClaimDoor` → `fetchClaimLandingByToken`); a link that is not a
  // pending couple-made invite goes back to `/vendor/claim/<token>`, whose dead ends already say why. A supplier who
  // ALREADY has a shop connects through the shipped finalize — no door to walk, no second shop.
  const claimDoor = claimToken ? await readClaimDoor(claimToken) : null;
  if (claimToken && !claimDoor?.open) redirect(`/vendor/claim/${encodeURIComponent(claimToken)}`);
  if (claimToken && row?.business_name?.trim()) redirect(`/vendor/claim/${encodeURIComponent(claimToken)}/finalize`);
  // W1-B21: a supplier who already has a shop and came for a plan is offered it straight away.
  if (row?.business_name?.trim()) redirect(planOfferPath(plan) ?? landing);

  // 🔑 EVERY ANSWER THAT IS NOT THE WIZARD IS DECIDED ABOVE THIS LINE: sign-in state, the shop row and the claim
  // door are all a redirect needs. The reads that only DRAW (vocab, tree, specialties, fee schedule, inviter…) run in
  // `OpenShopStreamed` behind the boundary below, so the screen paints as soon as the decision is made — and a redirect
  // above still leaves as a 307, never a 200 + skeleton + client hop. 🔒 app/_components/a-route-decides-before-it-streams.test.ts
  return (
    <Suspense fallback={<FormPageSkeleton title fields={4} />}>
      <OpenShopStreamed
        ctx={{ supabase, user, guest, storeShell, plan, row, claimToken, claimDoor, landing, error, step, taken, checkInbox, after, arrivedAs, way }}
      />
    </Suspense>
  );
}

type OpenShopRow = {
    vendor_profile_id?: string | null;
    business_name?: string | null;
    business_slug?: string | null;
    logo_url?: string | null;
    services?: string[] | null;
    event_types?: string[] | null;
    location_city?: string | null;
    hq_address?: string | null;
    business_owner_name?: string | null;
    business_owner_position?: string | null;
    in_business_since_year?: number | null;
    contact_phone?: string | null;
    contact_email?: string | null;
  };

/**
 * The wizard (or the claim door), drawn after every redirect is decided. Streams inside the page's `<Suspense>`, so
 * it never answers with a redirect or a 404 — those stay above, in `OpenShopPage`.
 */
async function OpenShopStreamed({
  ctx,
}: {
  ctx: {
    supabase: Awaited<ReturnType<typeof createClient>>;
    user: Awaited<ReturnType<typeof getCurrentUser>>;
    guest: boolean;
    storeShell: boolean;
    plan: string | undefined;
    row: OpenShopRow | null;
    claimToken: string | null;
    claimDoor: Awaited<ReturnType<typeof readClaimDoor>> | null;
    landing: string;
    error: string | undefined;
    step: string | undefined;
    taken: string | undefined;
    checkInbox: string | undefined;
    after: string | undefined;
    arrivedAs: string | undefined;
    way: string | undefined;
  };
}) {
  const { supabase, user, guest, storeShell, plan, row, claimToken, claimDoor, landing, error, step, taken, checkInbox, after, arrivedAs, way } = ctx;
  // OAuth visibility by shell — the same gate /login applies (see login-data.ts):
  // web + desktop show the buttons; the phone app only its native variant.
  const gate = await getOAuthGate(OAUTH_FLAGS);

  // Taxonomy-driven labels for the primary-service picker (degrades to the
  // in-code names on a hiccup).
  const { serviceLabels } = await fetchVendorServicePickerVocab();

  // Event-type roster the vendor can serve (admin-driven; same source the
  // marketplace ?event_type= filter + the My Shop coverage editor read). Without
  // this signal a new shop is stuck at the column default ['wedding'] and is
  // invisible for every non-wedding event it actually serves.
  // 🖼 `heroPhotoUrl` rides along (owner 2026-11-06, "SUPPLIER SIGN-UP REDESIGN — FOUR CALLS ANSWERED", call 3): the
  // events are drawn as the SAME photos a couple picks from in Create event (`eventTypePhotoSrc`).
  const eventTypeOptions = (await getVendorServableEventTypes()).map((e) => ({
    key: e.key,
    label: e.label,
    emoji: e.emoji,
    heroPhotoUrl: e.heroPhotoUrl ?? null,
  }));
  // 🎟 EVERY EVENT TYPE STARTS TICKED (owner 2026-11-06: "All on, untick to remove"). The default is the FULL roster
  // just read — never a hard-coded copy — and the column default (`wedding`) is not changed. A shop whose own row
  // already says something richer than that column default (the coverage editor ran) keeps what it chose.
  const allEventKeys = eventTypeOptions.map((e) => e.key);
  const ownEvents = row?.event_types ?? [];
  const chosenEvents =
    ownEvents.length > 0 && !(ownEvents.length === 1 && ownEvents[0] === 'wedding') ? ownEvents : allEventKeys;

  // Pre-resolve a display URL for an already-uploaded logo so the <FileUpload>
  // thumbnail paints on first load (a fresh signup won't have one yet).
  // 🚨 THE TRY/CATCH IS LOAD-BEARING, NOT DEFENSIVE DECORATION (2026-08-08).
  // `displayUrlForStoredAsset` → `presignDisplayUrl` → `requireR2Client()`,
  // which THROWS when the R2 env is unset. This is a top-level await in the
  // page body, so an unhandled throw here does not degrade to "no thumbnail" —
  // it 500s the whole route, and only for a vendor who ALREADY uploaded a logo.
  // A returning vendor could not open their own onboarding wizard at all, while
  // a brand-new one sails through, which is the hardest possible shape to
  // reproduce. A logo thumbnail is decoration; the wizard is the product.
  const logoDisplayMap: Record<string, string> = {};
  if (row?.logo_url) {
    let displayUrl: string | null = null;
    try {
      displayUrl = await displayUrlForStoredAsset(row.logo_url);
    } catch {
      displayUrl = null;
    }
    if (displayUrl) logoDisplayMap[row.logo_url] = displayUrl;
  }

  // The parent -> branch -> leaf tree the picker drills (owner 2026-08-09), with each service's reviewed aliases and
  // each category's photo + ⓘ — read through THE ONE loader every door into the Add-a-service picker shares (ruling
  // 5820: the dashboard's "Add a service" draws the same picker). First-party Setnayan SKUs are stripped inside —
  // picking one would make the shop invisible on /explore. Fail-soft: [] makes the wizard fall back to its flat select.
  const serviceTree = await getServicePickerTree();
  // ③ Each service's specialties — the CHIP-shaped refinements of its own schema, through the ONE read every door into
  // the Add-a-service picker shares (`getServicePickerSpecialties`, ruling 5820). Fail-soft: no schema = no chips.
  const specialties = await getServicePickerSpecialties(supabase, serviceTree);
  // 📏 The main services that make the shop a VENUE — the server's own derivation (`vendorCategoryForLeaf`), so the door
  // asks a room of exactly the shops the basic-setup hold counts one for (controller 1 Dec 2026). The taxonomy read is
  // the one the picker tree already made (cached); a failed read falls back to the code map, never to "no venues".
  const venueServices = venueServiceKeys(serviceTree, (await getTaxonomy().catch(() => null)) ?? { tileCoarseCategory: {} });
  // The signed-in account's own name — shown read-only on step 4 rather than
  // asked (owner 2026-08-10). Fail-soft: null keeps the field editable, which is
  // the right behaviour for an account that has no display name yet.
  const accountName = await (async () => {
    if (!user) return null;
    try {
      const { data } = await supabase
        .from('users')
        .select('display_name')
        .eq('user_id', user.id)
        .maybeSingle();
      const n = (data as { display_name?: string | null } | null)?.display_name?.trim();
      return n || null;
    } catch {
      return null;
    }
  })();
  // A re-run must show the NAME of the saved service, not its stored key.
  const savedService = row?.services?.[0] ?? '';
  const savedServiceLabel =
    serviceTree
      .flatMap((p) => p.branches.flatMap((b) => b.leaves))
      .find((l) => l.canonicalService === savedService)?.label ??
    serviceLabels?.[savedService] ??
    null;

  // WHAT "FREE" MEANS — the booking-fee disclosure, composed from the OWNER'S
  // LIVE schedule. Null while the fee system is dark, and the wizard then says
  // nothing rather than promising a fee that cannot be charged.
  // ⚠ 'off' and null are NOT the same. 'off' = no fee exists, so say nothing.
  // null = the read failed, and the disclosure then says it could not load the
  // rate rather than implying there is no fee.
  // 🚫 …and the claim-word list for the name's live fair-presentation note (owner 2026-11-08), read beside it.
  const [feeSchedule, fairWords] = await Promise.all([
    readBookingFeeJoinSchedule().catch(() => null),
    loadClaimWordList(), // never throws — unread is `null`, logged where read
  ]);
  const feeNotice = feeSchedule === 'off' ? null : bookingFeeJoinDisclosure(feeSchedule);

  // 🤝 Arrived through another supplier's invite link (`/i/<slug>/join` left the cookie): the "Invited by" line. A link
  // we cannot read, or that no longer opens a shop, draws no line — the setup is the same either way.
  const invitedVia = (await cookies()).get(SUPPLIER_INVITE_COOKIE)?.value ?? null;
  const inviter = invitedVia ? await readInviter(createAdminClient(), invitedVia) : null;
  const invitedBy = inviter && inviter !== 'unreadable' ? inviter.businessName : null;

  // W1-B4 (walk 16 Nov 2026): `?check_inbox=1` only says the screen is due — the address is this browser's cookie
  // (`parkSentTo`). With no cookie (another browser) the screen still shows, naming no address.
  const sentTo = checkInbox ? ((await readSentTo()) ?? 'your email') : null;

  if (claimToken && claimDoor?.open) {
    return (
      <ClaimDoor
        record={claimDoor.record}
        tree={serviceTree}
        specialties={specialties}
        signedInAs={user?.email ?? null}
        oauth={gate}
        signInHref={'/login?next=' + encodeURIComponent(claimDoorHref(claimToken) + '&step=account') + '&as=vendor'}
        error={error}
        startOnAccount={step === 'account'}
        declineAction={declineVendorInviteByToken}
        startOnEmail={way === 'email'}
        taken={taken === '1'}
        sentTo={sentTo}
      />
    );
  }

  return (
    <OpenShopWizard
      mode={row ? 'complete' : 'create'}
      feeNotice={feeNotice}
      serviceLabels={serviceLabels}
      serviceTree={serviceTree}
      venueServices={venueServices}
      accountName={accountName}
      // 🔁 F-W1-13: who this page was drawn for, and whether the company email below is the ACCOUNT's (no shop email
      // on record) — so an account change redraws the account's boxes, and the server re-reads an untouched prefill.
      accountKey={user?.id ?? 'guest'}
      prefilledAccountEmail={row?.contact_email ? null : (user?.email ?? null)}
      invitedBy={invitedBy}
      existingSlug={row?.business_slug ?? null}
      savedServiceLabel={savedServiceLabel}
      eventTypeOptions={eventTypeOptions}
      vendorProfileId={row?.vendor_profile_id ?? null}
      logoDisplayMap={logoDisplayMap}
      fairWords={fairWords}
      defaults={{
        shopName: row?.business_name ?? '',
        logoUrl: row?.logo_url ?? '',
        primaryService: row?.services?.[0] ?? '',
        // Every type ticked to start (above); a re-run keeps a richer set the coverage editor already wrote.
        eventTypes: chosenEvents,
        locationCity: row?.location_city ?? '',
        hqAddress: row?.hq_address ?? '',
        contactName: row?.business_owner_name ?? '',
        contactPosition: row?.business_owner_position ?? '',
        contactPhone: row?.contact_phone ?? '',
        contactEmail: row?.contact_email ?? user?.email ?? '',
        // 🗓 Owner 1 Dec 2026, "Ask it in signup": a re-run shows the year the shop already has.
        inBusinessSince: row?.in_business_since_year ? String(row.in_business_since_year) : '',
      }}
      guest={guest}
      // 🧭 `?as=coordinator` (the For Coordinators page's button): step 2 opens on the coordination services, read
      // from COORDINATOR_TRADE_SERVICES — owner 2026-11-06, "SUPPLIER SIGN-UP REDESIGN — FOUR CALLS ANSWERED".
      coordinator={arrivedAs === 'coordinator'}
      oauth={gate}
      signInHref={
        '/login?next=' +
        encodeURIComponent(landing === '/vendor-dashboard' ? '/open-shop' : '/open-shop?next=' + encodeURIComponent(landing)) +
        '&as=vendor'
      }
      error={error}
      // W1-B3: a fresh stamp per server render carrying a refusal — the wizard shows it even when not remounted.
      refusalStamp={error ? Date.now() : 0}
      plan={parseSupplierPlan(plan)}
      storeShell={storeShell}
      planCategories={storeShell ? [] : categoryLadder()}
      specialties={specialties}
      // A8: the submit was refused because the email has an account → step 4 signs in, right there.
      emailTaken={taken === '1'}
      // A1: the shop is open (`?check_inbox=`, never `?sent=` — that word is a global "Sent." toast) and the account waits for its link (verification on). Only ever the signed-out page.
      sentTo={guest ? sentTo : null}
      // Where "sign in" on that screen lands — the same welcome the email link opens (safe, same-origin only).
      sentToNext={guest && sentTo ? safeNext(after, '/vendor-dashboard') : null}
      initialStep={(['1', '2', '3', '4', '5'].includes(step ?? '') ? Number(step) : 1) as 1 | 2 | 3 | 4 | 5}
    />
  );
}
