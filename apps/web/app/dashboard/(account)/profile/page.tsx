import { manilaDayKey } from '@/lib/manila-clock';
import { getCurrentUser } from '@/lib/auth';
import { readInvitedEvents } from '@/lib/invited-event-reads.server';
import { createAdminClient } from '@/lib/supabase/admin';
import Link from 'next/link';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { MEAL_LABELS, MEAL_PREFERENCES } from '@/lib/guests';
import { redirect } from 'next/navigation';
import {
  Share,
  AlertTriangle,
  ChevronRight,
  Compass,
  KeyRound,
  MonitorSmartphone,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { isPlaceholderEmail } from '@/lib/anon-onboarding';
import { restartTour } from '@/lib/tour-actions';
import { SubmitButton } from '@/app/_components/submit-button';
import { Field } from '@/app/_components/forms/field';
import { FormFlash } from '@/app/_components/forms/form-flash';
import { ProfileIdentityTile } from './_components/profile-identity-tile';
import { readProfilePhotoFrame } from '@/lib/picture-frame';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { makeT } from '@/lib/i18n';
import { DASHBOARD_TAGALOG_READY } from '@/lib/i18n/tagalog-ready';
import { ConfirmForm } from '@/app/_components/confirm-form';
import { TurnstileField } from '@/app/_components/auth/turnstile-field';
import {
  changePassword,
  signOutOtherDevices,
} from '@/lib/account-security-actions';
import { HapticsToggle } from './_components/haptics-toggle';
import { PushToggle } from '@/app/_components/push-toggle';
import { SHARE_ARTIFACT_LABEL, type ShareArtifactType } from '@/lib/social-sharing';
import { resolvePublicProfile } from '@/lib/public-profile';
import { ProfileShareButton } from '@/app/_components/profile-share-button';
import { revokeShareConsent } from '@/app/dashboard/[eventId]/_actions/share-consent';
import {
  cancelAccountDeletionRequest,
  requestAccountDeletion,
  updateLocalePreference,
  updatePersonalInfo,
  updatePublicProfileEnabled,
  updateDiscoverableByName,
  updateSharePhotoWithHosts,
  updatePublicGreeting,
  updateRemindersEnabled,
  updateUserSlug,
} from './actions';
import { accountFaceProfileEnabled } from '@/lib/account-face-profile';
import { slugForwardingLabel } from '@/lib/slug-forwarding-window';
import { PageMasthead } from '@/app/_components/page-masthead';
import { FORM_READ_FIELD } from '@/lib/form-read';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { ReadFailedLine } from '@/app/_components/states/read-failed-line';
import { PillButton, PillTrack } from '@/app/_components/pill-track';
import {
  atTag,
  composeFormalName,
  FORMAL_NAME_FIELDS,
  FORMAL_NAME_LABELS,
  FORMAL_NAME_PART_MAX,
  normalizeNamePart,
  type FormalName,
} from '@/lib/formal-name';
import { formalNameFromGuestList } from '@/lib/formal-name-from-guest-list';
import { PrefixSelect } from '@/app/_components/formal-name-inputs';
import { SettingsShell } from './_components/settings-shell';
import { groupFromSearchParams } from '@/lib/profile-settings-groups';
import { PRESENCE_MARKERS } from '@/lib/profile-personal-info-patch';
import {
  CIVIL_STATUSES,
  CIVIL_STATUS_LABELS,
  RELIGIONS,
  RELIGION_LABELS,
  SEXES,
  SEX_LABELS,
} from '@/lib/profile-personalization';
import {
  setAccountFaceProfileConsent,
  forgetMyFaceEverywhere,
} from './face-profile-actions';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { RestorePurchasesRow } from '@/app/_components/iap/restore-purchases-row';
import { getIapGate } from '@/lib/request-platform';
import { PasswordField } from '@/app/_components/password-field';
import { LEAKED_PASSWORD_MESSAGE } from '@/lib/password-strength';
import { StayForm } from '@/app/_components/stay-form';
import { TwoStepRow, type TwoStepFactorRow } from './_components/two-step-row';
import { QuickSignInRow } from './_components/quick-sign-in-row';
import { passkeysOn } from '@/lib/auth/passkey-flag';
import { isStrongSession, readAssurance } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { safeNext } from '@/lib/safe-next';
import { whoMayRemoveTwoStep } from '@/lib/auth/two-step-remove';
import { isAdminProfile } from '@/lib/admin/require-admin';
import { dayMonth } from '@/lib/format-date';
import { manilaDayOf } from '@/lib/not-available';
import type { AccProfileStayDoor } from '@/lib/stay-doors/accProfile';

export const metadata = { title: 'Profile' };

type Props = {
  searchParams: Promise<{
    /** The page that asked for two-step sign-in (`routes.twoStepSetup`). */
    next?: string;
    saved?: string;
    error?: string;
    tour_restarted?: string;
    password_changed?: string;
    signed_out_others?: string;
    deletion_requested?: string;
    deletion_cancelled?: string;
    face_forgotten?: string;
    slug_saved?: string;
    slug_error?: string;
    public_profile_saved?: string;
    discoverable_saved?: string;
    photo_sharing_saved?: string;
    tab?: string;
  }>;
};

// Appearance = Light · Dark · Automatic (owner "approve all", DECISION_LOG 2026-10-13) was the first row of
// Preferences until 2026-10-25, when it MOVED to the account menu (owner: one place for everything) —
// `app/_components/account-switcher/appearance-choice.tsx`. Preferences no longer draws it.

/** A2-C8: the account type in the person's words (house words: supplier, never vendor). */
const ACCOUNT_TYPE_WORDS: Record<string, string> = { customer: 'Host', vendor: 'Supplier', admin: 'Setnayan team' };

export default async function ProfilePage({ searchParams }: Props) {
  const search = await searchParams;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Anon-draft: a not-yet-secured (anonymous) account has no password and no
  // meaningful multi-device sessions. Hide the Change-password + Sessions
  // sections for them — the "Not secured yet" email banner below already nudges
  // them to add an email (which IS where they set their first password).
  const isAnon = !!user.is_anonymous;

  // Use `.maybeSingle()` per the canonical guard pattern established in
  // `apps/web/app/dashboard/[eventId]/layout.tsx` (post-third-hotfix-pass):
  // `.single()` flags PGRST116 "0 rows" as an error which silently drops
  // when only `data` is destructured; `.maybeSingle()` returns `null` cleanly
  // so downstream optional chaining is the canonical handler. Log real DB /
  // column errors via `logQueryError` so future ADD COLUMN migrations that
  // land on code before SQL surface as logged graceful-degrade rather than
  // a confusing UI render. Profile is allowed to be null — every downstream
  // read uses `profile?.field` and the page renders a coherent first-load
  // state even when the row hasn't been created yet (auth.users-vs-public.users
  // race during signup).
  const { data: profile, error: profileErr } = await supabase
    .from('users')
    .select(
      'public_id, email, display_name, name_prefix, first_name, middle_name, last_name, name_suffix, phone, profile_photo_url, profile_focal_x, profile_focal_y, profile_zoom, account_type, is_internal, is_team_member, locale, marketing_opt_in, birth_date, public_greeting_opt_in, religion, civil_status, sex, meal_preference, dietary_restrictions, reminders_enabled, slug, public_profile_enabled, discoverable_by_name, share_profile_photo_with_hosts, created_at',
    )
    .eq('user_id', user.id)
    .maybeSingle();
  if (profileErr) {
    logQueryError(
      'ProfilePage (users)',
      profileErr,
      { user_id: user.id },
      'graceful_degrade',
    );
    // A2-C7: a refused read never draws blank forms that Save would write over the saved name, phone and birthday.
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 tab:max-w-3xl lg:px-8">
        <PageMasthead title="Profile &amp; settings" />
        <ReadRefusedNotice what="your profile" />
      </div>
    );
  }

  // Self-serve account-deletion request (App Store 5.1.1(v) / Google Play).
  // We surface the latest still-pending request so the user sees its status +
  // a Cancel control instead of being able to file a duplicate.
  const { data: pendingDeletion, error: pendingDeletionErr } = await supabase
    .from('account_deletion_requests')
    .select('request_id, status, created_at')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .maybeSingle();
  if (pendingDeletionErr) {
    logQueryError(
      'ProfilePage (account_deletion_requests)',
      pendingDeletionErr,
      { user_id: user.id },
      'graceful_degrade',
    );
  }

  // Presigned display URL for the existing profile photo so the <FileUpload>
  // thumbnail renders on first paint (legacy http(s) values pass through and
  // need no map entry — the component falls back to the raw value for those).
  const photoDisplayMap: Record<string, string> = {};
  if (profile?.profile_photo_url?.startsWith('r2://')) {
    const url = await displayUrlForStoredAsset(profile.profile_photo_url).catch(
      () => null,
    );
    if (url) photoDisplayMap[profile.profile_photo_url] = url;
  }

  /* THE FORMAL NAME (owner 2026-09-21). The boxes show what is SAVED — never a
     name somebody else typed. When a guest row linked to THIS account carries
     parts the profile lacks, ONE line offers it: "Use 'Mr. Manuel Cortez
     Casasola' from Ana & Miguel's list" (owner 2026-09-30, "one tap, never
     silent"). The tap fills only the EMPTY parts — `updatePersonalInfo` writes
     only the fields a form carries. See lib/formal-name-from-guest-list.ts. */
  const savedFormalName = Object.fromEntries(
    FORMAL_NAME_FIELDS.map((f) => [f, (profile?.[f] as string | null | undefined) ?? null]),
  ) as FormalName;
  const formalNameShown = savedFormalName;
  const formalNameSuggestion = FORMAL_NAME_FIELDS.some((f) => !normalizeNamePart(savedFormalName[f]))
    ? await formalNameFromGuestList(user.id)
    : null;
  const formalNameFill = formalNameSuggestion
    ? FORMAL_NAME_FIELDS.filter((f) => !normalizeNamePart(savedFormalName[f]) && formalNameSuggestion.name[f])
    : [];
  const formalNameOffer =
    formalNameSuggestion && formalNameFill.length > 0 ? composeFormalName(formalNameSuggestion.name) : null;

  const remindersOn = (profile?.reminders_enabled ?? true) as boolean;

  // Public account handle (#7a/#7b). `slug` is backfilled for every account;
  // `public_profile_enabled` gates whether /u/[slug] is reachable by strangers
  // at all (dormant/off by default). The host is derived from the deploy URL so
  // the preview matches production (falls back to the canonical apex).
  const currentSlug = (profile?.slug ?? null) as string | null;
  const publicProfileOn = (profile?.public_profile_enabled ?? false) as boolean;
  // Findable by name is ON unless they said otherwise (owner 2026-08-21). A row
  // that predates the column reads NULL, which must mean the default, not off.
  const findableByName = (profile?.discoverable_by_name ?? true) as boolean;
  /* ⚖ Owner 2026-09-20: "keep it opt-in, add the preference column". The
     opposite default to its sibling above, for the opposite question — a row
     that has never been asked reads NULL and must mean OFF. */
  const sharePhotoWithHosts = (profile?.share_profile_photo_with_hosts ?? false) as boolean;
  const publicHost = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com')
    .replace(/\/+$/, '')
    .replace(/^https?:\/\//, '');
  // Share doorway (#7c): offered ONLY when the profile is public AND has ≥1
  // public chapter — the SAME gate the /u page + OG card enforce
  // (resolvePublicProfile is the single source of truth for "a public chapter").
  // Skip the query entirely when the profile is off or slug-less. Never offer
  // sharing on a dormant/empty profile.
  let hasPublicChapter = false;
  if (publicProfileOn && currentSlug) {
    // A refused read only hides the share row here; it never takes the profile page down (A1-070 throws now).
    const pub = await resolvePublicProfile(currentSlug).catch(() => null);
    hasPublicChapter = (pub?.publicWebsiteEvents.length ?? 0) > 0;
  }
  const publicProfileUrl = `https://${publicHost}/u/${currentSlug ?? ''}`;
  const publicProfileShareTitle = profile?.display_name?.trim()
    ? `${profile.display_name.trim()} · Setnayan`
    : 'My Setnayan profile';
  // Iteration 0025 — runtime EN/TL toggle. 🙈 HIDDEN until the whole app is translated
  // (owner 23 Oct: Tagalog covers 59 labels on 3 screens), so everyone reads English —
  // a saved 'tl' included. `DASHBOARD_TAGALOG_READY` turns both back on together.
  const activeLocale: 'en' | 'tl' = DASHBOARD_TAGALOG_READY && profile?.locale === 'tl' ? 'tl' : 'en';
  const tr = makeT(activeLocale);
  /* 🍎 Restore purchases is shown only where the app sells through Apple (lib/iap/iap-gate.ts). */
  const appleIap = (await getIapGate()).iap;
  // THE admin predicate (lib/admin/require-admin): the same answer the admin gate gives, so "Admins keep two-step
  // sign-in on" below and the gate that requires it never disagree about who is an admin.
  const isAdmin = isAdminProfile(profile);

  /* 🔐 TWO-STEP SIGN-IN (plan #8879 § 3.4): the account's verified authenticators come with the signed-in user
     (`getCurrentUser` → Supabase `getUser`, already read above); the level comes from the one reader. When the level
     could not be read, the row says "Couldn't read" (`factors={null}`) rather than draw on or off beside a level it
     does not know. */
  const twoStepFactors: TwoStepFactorRow[] = (user.factors ?? [])
    .filter((f) => f.factor_type === 'totp' && f.status === 'verified')
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((f) => ({ id: f.id, added: dayMonth(manilaDayOf(f.created_at)) ?? '', name: f.friendly_name ?? null }));
  // The row shows only when two-step sign-in is on, or this account already has an authenticator; otherwise the level
  // is not read at all (flag off = no extra auth-server read, review 4 › B3).
  const showTwoStep = twoStepSignInOn() || twoStepFactors.length > 0;
  const twoStepAssurance = isAnon || !showTwoStep ? null : await readAssurance();
  const twoStepStrong = twoStepAssurance ? isStrongSession(twoStepAssurance) : false;
  const twoStepRead = twoStepAssurance?.factors !== 'failed';

  // Social Sharing & Featuring Program (migration 20261203000000) — the
  // user's LIVE share consents across their events, for the "Featured on
  // Setnayan's page" block under Privacy & data. The couple RLS policy
  // scopes the read to their own events; the `.then` guard degrades to an
  // empty list on a drifted DB (table may post-date this deploy). Event
  // display names resolve in a second cheap read (no FK-joined select —
  // matches the verify-queue two-round-trip convention).
  let shareConsentRowsProbeError: { message?: string; code?: string } | null = null;
  const { data: shareConsentRows } = await supabase
    .from('marketing_share_consents')
    .select('consent_id, event_id, artifact_type, credit_mode, consented_at, posted_at, post_url')
    .is('revoked_at', null)
    .order('consented_at', { ascending: false })
    .limit(50)
    .then((r) => {
      if (r.error) {
        shareConsentRowsProbeError = r.error;
        return { data: [] };
      }
      return r;
    });
  // ⚠ the CONSENTS this person has given. Refused, the page shows none — so somebody
  // ⚠ reviewing what they agreed to is told they agreed to nothing.
  // These rows are CONSENTS the person granted. Saying "Nothing here" when the
  // read failed tells them they have granted none — and this block is where they
  // come to REVOKE one, so the false absence removes the control too.
  const shareConsentsMeasured = !shareConsentRowsProbeError;
  if (shareConsentRowsProbeError) {
    logQueryError('AccountProfilePage.shareConsentRows', shareConsentRowsProbeError, {}, 'graceful_degrade');
  }
  const shareConsents = (shareConsentRows ?? []) as Array<{
    consent_id: string;
    event_id: string;
    artifact_type: string;
    credit_mode: string;
    consented_at: string;
    posted_at: string | null;
    post_url: string | null;
  }>;
  let consentEventNames: Record<string, string> = {};
  if (shareConsents.length > 0) {
    const eventIds = Array.from(new Set(shareConsents.map((c) => c.event_id)));
    let consentEventsProbeError: { message?: string; code?: string } | null = null;
    const { data: consentEvents } = await readInvitedEvents<{ event_id: string; display_name: string | null }>(
      eventIds,
      'event_id, display_name',
    ).then((r) => {
        if (r.error) {
          consentEventsProbeError = r.error;
          return { data: [] };
        }
        return r;
      });
    // ⚠ the events those consents attach to. Refused, a given consent loses its subject.
    if (consentEventsProbeError) {
      logQueryError('AccountProfilePage.consentEvents', consentEventsProbeError, {}, 'graceful_degrade');
    }
    consentEventNames = Object.fromEntries(
      ((consentEvents ?? []) as Array<{ event_id: string; display_name: string | null }>).map(
        (e) => [e.event_id, e.display_name ?? ''],
      ),
    );
  }

  // ACCOUNT-LEVEL FACE PROFILE (owner-locked 2026-06-26) — only read the opt-in
  // state when the feature flag is ON; otherwise the section is never rendered
  // and we skip the query entirely. RLS scopes this to the caller's own row.
  const faceProfileFlagOn = accountFaceProfileEnabled();
  let faceProfileOptedIn = false;
  // F4 (walk 8 Dec 2026): did the read answer? Unread, the switch is NOT drawn Off-and-pressable — pressing it posted
  // `enabled=true` over a profile the person may already have. It is disabled and says why.
  let faceProfileMeasured = true;
  if (faceProfileFlagOn) {
    let faceProfileProbeError: { message?: string; code?: string } | null = null;
    const { data: faceProfile } = await supabase
      .from('user_face_profiles')
      .select('profile_id, revoked_at')
      .eq('user_id', user.id)
      .is('revoked_at', null)
      .maybeSingle()
      .then((r) => {
        if (r.error) {
          faceProfileProbeError = r.error;
          return { data: null };
        }
        return r;
      });
    // ⚠ their face-matching profile. Refused, it reads as never set up, and the page
    // ⚠ offers to create one they already have.
    if (faceProfileProbeError) {
      logQueryError('AccountProfilePage.faceProfile', faceProfileProbeError, {}, 'graceful_degrade');
    }
    faceProfileMeasured = !faceProfileProbeError;
    faceProfileOptedIn = Boolean(faceProfile);
  }

  // 🙂 "EVENTS THAT CAN REUSE YOUR FACE" (owner 2026-09-30, design screen 5):
  // one row per event whose seat this account holds, OFF unless the owner
  // turned it on. Read only when the account has a face profile — without one
  // there is nothing to reuse and no list is drawn.
  let faceReuseEvents: { eventId: string; name: string; on: boolean }[] = [];
  if (faceProfileFlagOn && faceProfileOptedIn) {
    const [{ data: seats, error: seatsErr }, { data: reuseRow, error: reuseErr }] = await Promise.all([
      createAdminClient().from('event_members').select('event_id, events(display_name)').eq('user_id', user.id).not('guest_id', 'is', null),
      supabase.from('user_face_profiles').select('reuse_event_ids').eq('user_id', user.id).maybeSingle(),
    ]);
    if (seatsErr) logQueryError('AccountProfilePage.faceReuseSeats', seatsErr, {}, 'graceful_degrade');
    if (reuseErr) logQueryError('AccountProfilePage.faceReuse', reuseErr, {}, 'graceful_degrade');
    const on = new Set(((reuseRow as { reuse_event_ids?: string[] | null } | null)?.reuse_event_ids ?? []) as string[]);
    const seen = new Set<string>();
    for (const r of (seats ?? []) as unknown as Array<{ event_id: string; events: { display_name: string | null } | null }>) {
      if (!r.event_id || seen.has(r.event_id)) continue;
      seen.add(r.event_id);
      faceReuseEvents.push({ eventId: r.event_id, name: r.events?.display_name?.trim() || 'An event', on: on.has(r.event_id) });
    }
    faceReuseEvents = faceReuseEvents.slice(0, 50);
  }

  /* ↩ ONE BACK PER SCREEN (owner "yes", 23 Oct). The masthead's "Back to events" /
     "Back to Home" chip is gone: the shell already carries that way back — the account
     bar's Events tab on a phone, the rail's Events row on a desktop — so on a phone an
     open group showed TWO backs (the chip and "‹ Settings"). The one left is the group's
     own "‹ Settings", one level up, the shell's pattern (a focused rail's one way back). */

  /* ── GROUPED SETTINGS (owner-approved prototype, 2026-09-21) ───────────────
     Twelve sections on one long page became six groups — Profile · Guest
     details · Privacy · Sign-in & security · Preferences · Account. ALL SIX are
     rendered here, on the server, so every form and server action below works
     exactly as it did; `SettingsShell` only chooses which one is not `hidden`.
     Which one opens: `?tab=` → the group holding `#hash` → a flash param → the
     default (lib/profile-settings-groups.ts). Old anchors keep their ids and
     now sit in the group that holds their content: `#url-slug` + `#slug` +
     `#privacy` → Privacy, `#settings` (deletion lives there) → Account.

     The personal-info form is SPLIT across Profile, Guest details, and two
     switches (greeting in Privacy, marketing in Preferences). They all post to
     `updatePersonalInfo`, which writes ONLY the fields a form carried — see
     lib/profile-personal-info-patch.ts. The switches carry a presence marker
     because an unchecked value posts nothing. */
  const { group: initialGroup, fromTab } = groupFromSearchParams(search);
  const composedFormalName = composeFormalName(savedFormalName);
  const displayName = profile?.display_name?.trim() || null;
  const tag = atTag(currentSlug);
  const initials =
    (displayName ?? profile?.email ?? user.email ?? '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w: string) => w[0]?.toUpperCase() ?? '')
      .join('') || '?';
  const storedPhoto = profile?.profile_photo_url ?? null;
  const avatarUrl = storedPhoto
    ? (photoDisplayMap[storedPhoto] ?? (/^https?:\/\//.test(storedPhoto) ? storedPhoto : null))
    : null;
  const emailShown = isPlaceholderEmail(profile?.email ?? user.email)
    ? 'Not secured yet — add an email to keep your plan'
    : (profile?.email ?? user.email ?? '—');

  const flash = (
    <>
      {search.error ? (
        <FormFlash tone="error">{decodeURIComponent(search.error)}</FormFlash>
      ) : null}
      {search.saved ? <FormFlash tone="success">Saved.</FormFlash> : null}
      {search.tour_restarted ? (
        <FormFlash tone="success">
          Welcome tour restarted — head back to your dashboard to see it again.
        </FormFlash>
      ) : null}
      {search.password_changed ? (
        <FormFlash tone="success">
          Password changed. Your session stays active; use the new password next time you sign in.
        </FormFlash>
      ) : null}
      {search.signed_out_others ? (
        <FormFlash tone="success">
          Signed out everywhere else. Only this device is still signed in.
        </FormFlash>
      ) : null}
      {search.deletion_requested ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-warn-300/60 bg-warn-50 px-4 py-3 text-sm text-warn-900"
        >
          Account-deletion request received. Our team will review it within 24 hours. You can
          cancel any time before it&rsquo;s approved — see Account below.
        </p>
      ) : null}
      {search.deletion_cancelled ? (
        <FormFlash tone="success">
          Account-deletion request cancelled. Your account stays active.
        </FormFlash>
      ) : null}
      {search.face_forgotten ? (
        <FormFlash tone="success">
          Done — your face profile has been forgotten.
        </FormFlash>
      ) : null}
      {search.slug_saved ? (
        <FormFlash tone="success">Your public handle has been updated.</FormFlash>
      ) : null}
      {search.slug_error ? (
        <FormFlash tone="error">{decodeURIComponent(search.slug_error)}</FormFlash>
      ) : null}
      {search.public_profile_saved ? (
        <FormFlash tone="success">Public profile setting saved.</FormFlash>
      ) : null}
      {search.discoverable_saved ? (
        <FormFlash tone="success">Saved — who can find you by name.</FormFlash>
      ) : null}
      {search.photo_sharing_saved ? (
        <FormFlash tone="success">Saved — who can see your photo.</FormFlash>
      ) : null}
    </>
  );

  /* ── PROFILE ─────────────────────────────────────────────────────────────── */
  const profilePane = (
    <>
      <GroupHeader eyebrow="Who you are" title="Profile" />
      <StayForm door="accProfile.updatePersonalInfo" action={updatePersonalInfo} className="space-y-6">
        <input type="hidden" name="tab" value="profile" />
        <input type="hidden" name={FORM_READ_FIELD} value="1" />
        {/* The photo control is on this form, so a cleared photo (which posts
            no value at all) is told apart from a form without the photo. */}
        <input type="hidden" name={PRESENCE_MARKERS.profile_photo_url} value="1" />

        {/* Identity card — the photo (with its align + zoom, the shop logo's ONE control; owner 2026-11-06:
            "yes, use the same control") beside the name. It posts with this form's Save, like the photo. */}
        <ProfileIdentityTile
          userId={user.id}
          storedPhoto={storedPhoto}
          photoDisplayMap={photoDisplayMap}
          frame={readProfilePhotoFrame(profile)}
          displayName={displayName}
          tag={tag}
          composedFormalName={composedFormalName}
        />

        <div className="sn-tile space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Display name" htmlFor="display_name">
              <input
                autoComplete="name"
                id="display_name"
                name="display_name"
                maxLength={128}
                defaultValue={profile?.display_name ?? ''}
                placeholder="How you want to appear in the app"
                className="input-field"
              />
            </Field>
            {/* ACCOUNT NAME — the @tag. It is `users.slug`, edited in the
                Handle form under Privacy; shown here because it is how people
                find you. Read-only, and deliberately NOT named, so this form
                never posts a slug. */}
            {tag ? (
              <div className="space-y-1">
                <label htmlFor="account_name_shown" className="block text-sm font-medium text-ink">
                  Account name
                </label>
                <input
                  autoComplete="off"
                  id="account_name_shown"
                  value={tag}
                  readOnly
                  className="input-field bg-ink/5 font-semibold text-terracotta-700"
                />
                {isAnon ? null : (
                  <span className="block text-xs text-ink/60">
                    Change it under{' '}
                    <a
                      href="#slug"
                      className="underline decoration-ink/25 underline-offset-2 hover:text-terracotta-700"
                    >
                      Privacy › Public profile
                    </a>
                    .
                  </span>
                )}
              </div>
            ) : null}
          </div>

          {/* FULL NAME — the formal name guest lists and invitations print
              (owner 2026-09-21). Self-declared, never verified. */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">Full name</legend>
            <p className="text-xs text-ink/60">
              How guest lists and invitations print your name.
            </p>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_5rem]">
              {FORMAL_NAME_FIELDS.map((f) => (
                <Field key={f} label={FORMAL_NAME_LABELS[f]} htmlFor={f}>
                  {f === 'name_prefix' ? (
                    /* 🪪 The guest side's Prefix dropdown (owner 2026-09-30). */
                    <PrefixSelect id={f} defaultValue={formalNameShown[f]} autoComplete="honorific-prefix" />
                  ) : (
                    <input
                      id={f}
                      name={f}
                      maxLength={FORMAL_NAME_PART_MAX}
                      defaultValue={formalNameShown[f] ?? ''}
                      placeholder={f === 'name_suffix' ? 'Jr., II…' : undefined}
                      className="input-field"
                    />
                  )}
                </Field>
              ))}
            </div>
            {formalNameOffer ? (
              /* 🪪 ONE TAP, NEVER SILENT. The inputs and the button belong to
                 the small form below (`form=`), not to this one, so the tap
                 posts only the empty parts it fills. */
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink/70" data-use-event-name="">
                <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-terracotta" />
                {formalNameFill.map((f) => (
                  <input key={f} type="hidden" form="use-event-name" name={f} value={formalNameSuggestion?.name[f] ?? ''} />
                ))}
                <button type="submit" form="use-event-name" className="font-medium text-terracotta-700 underline underline-offset-2">
                  Use “{formalNameOffer}”
                </button>
                <span>
                  from {formalNameSuggestion?.eventTitle ? `${formalNameSuggestion.eventTitle}’s list` : 'a guest list you are on'}
                </span>
              </p>
            ) : null}
          </fieldset>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone" htmlFor="phone">
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                id="phone"
                name="phone"
                maxLength={32}
                defaultValue={profile?.phone ?? ''}
                placeholder="+63 917 …"
                className="input-field"
              />
            </Field>
            <Field label="Birthday" htmlFor="birth_date" help="So we can greet you on your day.">
              <input
                id="birth_date"
                name="birth_date"
                type="date"
                defaultValue={profile?.birth_date ?? ''}
                className="input-field"
              />
            </Field>
          </div>

          <div className="border-t border-ink/10 pt-5">
            <SubmitButton className="button-primary" pendingLabel="Saving…">
              Save
            </SubmitButton>
          </div>
        </div>
      </StayForm>
      {/* The one-tap "Use '<name>'" line's own form — its inputs sit in the
          Full name box above and point here with `form="use-event-name"`. */}
      {formalNameOffer ? (
        <StayForm door="accProfile.updatePersonalInfo" id="use-event-name" action={updatePersonalInfo} className="hidden">
          <input type="hidden" name="tab" value="profile" />
          <input type="hidden" name={FORM_READ_FIELD} value="1" />
        </StayForm>
      ) : null}
    </>
  );

  /* ── GUEST DETAILS ───────────────────────────────────────────────────────── */
  const guestDetailsPane = (
    <>
      <GroupHeader
        eyebrow="What hosts may ask for"
        title="Guest details"
        lead="Nothing here is shared automatically — you confirm what to share each time you join an event."
      />
      <StayForm door="accProfile.updatePersonalInfo" action={updatePersonalInfo} className="sn-tile space-y-6">
        <input type="hidden" name="tab" value="guest-details" />
        <input type="hidden" name={FORM_READ_FIELD} value="1" />
        {/* ── AT THE TABLE (owner 2026-08-21) ────────────────────────────
            *"if they create an account to sync, these information will be
            saved on their account automatically."* A guest answers these on
            every invitation they accept; kept here, the reply card offers them
            back. Whatever they answer for a specific event still wins there. */}
        <fieldset className="space-y-4">
          <legend className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/60">
            At the table
          </legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Meal preference" htmlFor="meal_preference">
              <select
                id="meal_preference"
                name="meal_preference"
                defaultValue={profile?.meal_preference ?? ''}
                className="input-field"
              >
                <option value="">No default</option>
                {MEAL_PREFERENCES.map((m) => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Dietary needs / allergies"
              htmlFor="dietary_restrictions"
              help="Shared only with an event you join."
            >
              <input
                id="dietary_restrictions"
                name="dietary_restrictions"
                type="text"
                maxLength={300}
                defaultValue={profile?.dietary_restrictions ?? ''}
                placeholder="halal · nut allergy · …"
                className="input-field"
              />
            </Field>
          </div>
        </fieldset>

        {/* Optional, reference-only personalization (date-anchor model). These
            are sensitive PI (RA 10173 §3(l)) — opt-in, never required, never
            shared. Leaving them blank changes nothing. */}
        <fieldset className="space-y-4 border-t border-ink/10 pt-6">
          <legend className="sr-only">Personalize your events — optional</legend>
          <p aria-hidden className="text-sm font-semibold text-ink">
            Personalize your events — optional
          </p>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Civil status" htmlFor="civil_status">
              <select
                id="civil_status"
                name="civil_status"
                defaultValue={profile?.civil_status ?? ''}
                className="input-field"
              >
                <option value="">Prefer not to say</option>
                {CIVIL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {CIVIL_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Religion" htmlFor="religion">
              <select
                id="religion"
                name="religion"
                defaultValue={profile?.religion ?? ''}
                className="input-field"
              >
                <option value="">Prefer not to say</option>
                {RELIGIONS.map((r) => (
                  <option key={r} value={r}>
                    {RELIGION_LABELS[r]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Gender" htmlFor="sex">
              <select id="sex" name="sex" defaultValue={profile?.sex ?? ''} className="input-field">
                <option value="">Prefer not to say</option>
                {SEXES.map((s) => (
                  <option key={s} value={s}>
                    {SEX_LABELS[s]}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className="text-xs text-ink/60">
            Used only to personalize your events — never required, never shared.{' '}
            <span className="font-medium text-ink/75">We store your events, not your documents.</span>
          </p>
        </fieldset>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink/10 pt-5">
          <SubmitButton className="button-primary" pendingLabel="Saving…">
            Save
          </SubmitButton>
          <span className="text-xs text-ink/60">
            Your profile photo goes to hosts only if you allow it under{' '}
            <a
              href="#privacy"
              className="underline decoration-ink/25 underline-offset-2 hover:text-terracotta-700"
            >
              Privacy
            </a>
            .
          </span>
        </div>
      </StayForm>
    </>
  );

  /* ── PRIVACY ─────────────────────────────────────────────────────────────── */
  const greetingSwitch = (
    <SwitchRow
      action={updatePublicGreeting}
      door="accProfile.updatePublicGreeting"
      on={profile?.public_greeting_opt_in ?? false}
      id="public-greeting"
      label="Public birthday and anniversary greetings"
      help="A greeting on our Facebook, Instagram & TikTok pages. Email greetings don’t need this."
    >
      {/* The switch submits the state it is turning TO. */}
      <input
        type="hidden"
        name="public_greeting_opt_in"
        value={profile?.public_greeting_opt_in ? 'false' : 'true'}
      />
    </SwitchRow>
  );

  const privacyPane = (
    <>
      <GroupHeader
        id="privacy"
        eyebrow="Who can see you"
        title="Privacy"
        lead="Nothing about you is shared automatically. Each switch here is yours."
      />
      <div className="space-y-6">
        {/* URL & handle — public handle editor (#7a) + public-profile gate
            (#7b). The handle is a public identifier derived from the account
            name, so RA-10173 requires it be user-controllable; the switch keeps
            the /u showcase dormant until the person opts in. Hidden for anon
            drafts — they have no durable public identity to publish. */}
        {isAnon ? (
          <div className="sn-tile">{greetingSwitch}</div>
        ) : (
          <section id="url-slug" aria-labelledby="public-profile-title" className="sn-tile scroll-mt-24">
            <h3 id="public-profile-title" className="font-display text-2xl font-semibold text-ink">
              Public profile
            </h3>
            <div className="mt-2 divide-y divide-ink/10">
              <SwitchRow
                action={updatePublicProfileEnabled}
                door="accProfile.updatePublicProfileEnabled"
                on={publicProfileOn}
                id="public-profile"
                label="Public profile page"
                /*
                  ⚖ THIS SENTENCE IS PART OF THE CONSENT, NOT A DESCRIPTION OF IT.
                  Owner 2026-09-23, asked whether turning this on counts as
                  consent to publish the account's photo: *"yes, turning it on is
                  the consent"*. That makes this switch load-bearing — so it has
                  to say what it publishes. It previously promised a list of
                  celebrations and said nothing about a face, and somebody
                  turning it on to share their wedding list should not discover
                  afterwards that it also published their photo.

                  ⛔ This is NOT the hosts consent. `share_profile_photo_with_hosts`
                  is separate, narrower and opt-in (owner 2026-09-20); it is not
                  read or written here.
                */
                help={`${publicHost}/u/${currentSlug ?? 'your-handle'} · shows your name, your profile photo and the events you’ve made public. Off: hidden from everyone but you, never in search.`}
              >
                <input
                  type="hidden"
                  name="public_profile_enabled"
                  value={publicProfileOn ? 'false' : 'true'}
                />
              </SwitchRow>

              {publicProfileOn && currentSlug ? (
                <div className="flex flex-wrap items-center gap-3 py-4">
                  {/* Share doorway (#7c) — only once there's a public
                      celebration to show; until then, sharing the link would
                      land on an empty page. */}
                  {hasPublicChapter ? (
                    <ProfileShareButton url={publicProfileUrl} title={publicProfileShareTitle} />
                  ) : null}
                  <Link href={`/u/${currentSlug}`} className="sn-chip sn-press w-fit" prefetch={false}>
                    View public profile
                  </Link>
                  {hasPublicChapter ? null : (
                    <p className="text-xs text-ink/60">Publish an event to share your profile.</p>
                  )}
                </div>
              ) : null}

              <StayForm door="accProfile.updateUserSlug" action={updateUserSlug} className="space-y-2 py-4">
                <label htmlFor="slug" className="block text-sm font-medium text-ink">
                  Account name
                </label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="shrink-0 font-mono text-sm text-ink/60">@</span>
                    <input
                      id="slug"
                      name="slug"
                      maxLength={32}
                      defaultValue={currentSlug ?? ''}
                      placeholder="your-handle"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="input-field font-mono"
                    />
                  </div>
                  <SubmitButton className="button-secondary shrink-0" pendingLabel="Saving…">
                    Save account name
                  </SubmitButton>
                </div>
                <p className="text-xs text-ink/60">
                  Your @tag and your address. 3–32 characters: lowercase letters, numbers, hyphens.
                  The old link keeps redirecting for {slugForwardingLabel()}.
                </p>
              </StayForm>

              {/* FINDABLE BY NAME — the way out of the people search (owner
                  2026-08-21, "just like facebook"). Not the public page: this
                  is whether a signed-in person who knows your name can ask to
                  connect. */}
              <SwitchRow
                action={updateDiscoverableByName}
                door="accProfile.updateDiscoverableByName"
                on={findableByName}
                id="findable-by-name"
                label="Can people find you by name?"
                help="They see your name and photo — never your email, phone or events — and nothing connects until you confirm. Off: only someone with your email can add you."
              >
                <input
                  type="hidden"
                  name="discoverable_by_name"
                  value={findableByName ? 'false' : 'true'}
                />
              </SwitchRow>

              <SwitchRow
                action={updateSharePhotoWithHosts}
                door="accProfile.updateSharePhotoWithHosts"
                on={sharePhotoWithHosts}
                id="photo-with-hosts"
                label="Share my profile photo with hosts"
                help="Couples whose event you joined see it on their guest list. Never shared automatically."
              >
                <input
                  type="hidden"
                  name="share_profile_photo_with_hosts"
                  value={sharePhotoWithHosts ? 'false' : 'true'}
                />
              </SwitchRow>

              {greetingSwitch}
            </div>
          </section>
        )}

        {/* ── YOUR DATA (RA 10173) ─────────────────────────────────────── */}
        <section aria-labelledby="your-data-title" className="space-y-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/60">
              RA 10173 · Data Privacy Act
            </p>
            <h3 id="your-data-title" className="mt-1 font-display text-2xl font-semibold text-ink">
              Your data
            </h3>
          </div>
          <div className="sn-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Download my data</p>
              <p className="text-xs text-ink/60">
                Your profile, events you&rsquo;re on, supplier profile (if any), and chat messages you
                wrote.
              </p>
            </div>
            {/* 📥 Saved, never shown in place — the app's web view renders a file with no way back (owner 2026-10-27). */}
            <SaveFileLink
              href="/api/profile/export"
              filename="setnayan-my-data.json"
              className="button-secondary inline-flex items-center gap-2"
            >
              <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Download .json
            </SaveFileLink>
          </div>

          {/*
            Social Sharing & Featuring Program — live consents the user can
            revoke. A revoke after a post went live still works (revoked_at
            flips); the admin Social Queue then handles the take-down within
            the 24-hour SLA. See migration 20261203000000.
          */}
          <div className="sn-tile space-y-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">
                Featured on Setnayan&rsquo;s pages
              </p>
              <p className="text-xs text-ink/60">
                Creations you&rsquo;ve allowed us to feature on our social pages (Facebook,
                Instagram &amp; TikTok) — always after your event, never before.
              </p>
            </div>
            {!shareConsentsMeasured ? (
              <p role="status" className="text-xs text-ink/70">
                We couldn’t load these just now, so anything you’ve allowed isn’t
                shown. Nothing has changed — refresh to try again.
              </p>
            ) : shareConsents.length === 0 ? (
              <p className="text-xs text-ink/60">
                Nothing here — when you allow a creation to be featured, it shows up
                here and can be revoked any time.
              </p>
            ) : (
              <ul className="space-y-2">
                {shareConsents.map((c) => (
                  <li
                    key={c.consent_id}
                    className="sn-row flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-ink">
                        {SHARE_ARTIFACT_LABEL[c.artifact_type as ShareArtifactType] ??
                          c.artifact_type}
                        {consentEventNames[c.event_id] ? (
                          <span className="text-ink/60"> · {consentEventNames[c.event_id]}</span>
                        ) : null}
                      </p>
                      <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/60">
                        {c.credit_mode === 'anonymous' ? 'Anonymous' : 'First names'} · allowed{' '}
                        {manilaDayKey(c.consented_at)} ·{' '}
                        {c.posted_at ? (
                          c.post_url ? (
                            <a
                              href={c.post_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-terracotta hover:underline"
                            >
                              posted ↗
                            </a>
                          ) : (
                            'posted'
                          )
                        ) : (
                          'queued — posts after your event'
                        )}
                      </p>
                    </div>
                    <form action={revokeShareConsent}>
                      <input type="hidden" name="consent_id" value={c.consent_id} />
                      <input type="hidden" name="revalidate_path" value="/dashboard/profile" />
                      <SubmitButton
                        className="button-secondary text-xs"
                        pendingLabel="Revoking…"
                      >
                        Revoke
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/*
            LEGACY CONTACT (reserved · person-spine Phase 3, owner-locked
            2026-07-04). Designate-while-alive — who inherits your memories.
            Inert placeholder here; the actual flow (memorialization +
            inheritance) ships in Phase 3 behind PH counsel. Baked in now so the
            setting has its permanent home. See 03_Strategy/People_Graph_and_
            Lifelong_Identity_2026-07-04.md.
          */}
          <div data-coming-soon className="sn-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink">Legacy contact</p>
              <p className="text-xs text-ink/60">
                Choose, while living, who inherits your memories. Coming soon.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full border border-ink/15 bg-white/60 dark:bg-raised px-3 py-1 text-xs text-ink/60">
              Not set
            </span>
          </div>
        </section>

        {/*
          ACCOUNT-LEVEL FACE PROFILE (owner-locked 2026-06-26 reversal of
          per-event scoping). OPT-IN, OFF by default. Rendered only when the
          feature flag is ON — DPO sign-off on this consent copy + retention is
          required before the flag is flipped. Never names the model ("Setnayan
          AI"). Two controls: the opt-in switch, and account-level erasure in
          its own separated danger block.
        */}
        {faceProfileFlagOn ? (
          <section aria-labelledby="face-profile-title" className="sn-tile space-y-4">
            <h3 id="face-profile-title" className="font-display text-2xl font-semibold text-ink">
              Face profile
            </h3>
            <p className="text-xs text-ink/60">
              When on, Setnayan AI can use a face profile saved to your account to recognize you
              and tag your photos faster — at any Setnayan event you attend, not just one. It is
              only ever used to find <strong>you</strong>, never to identify anyone else, and you
              can turn it off and erase it any time. Off by default. Biometric data is handled
              under the Data Privacy Act (RA 10173).
            </p>
            <SwitchRow
              action={setAccountFaceProfileConsent}
              door="accProfile.setAccountFaceProfileConsent"
              on={faceProfileOptedIn}
              disabled={!faceProfileMeasured}
              id="face-profile"
              label="Reuse my account face profile across my events"
              help={
                faceProfileMeasured
                  ? 'Off means no face profile is saved to your account.'
                  : 'You can change this once we can read whether it is on.'
              }
            >
              {faceProfileMeasured ? <input type="hidden" name="enabled" value={faceProfileOptedIn ? 'false' : 'true'} /> : null}
            </SwitchRow>
            {!faceProfileMeasured ? <ReadFailedLine what="whether your face profile is on" mark="face-profile" /> : null}

            {faceReuseEvents.length > 0 ? (
              <div data-face-reuse-events className="space-y-1">
                <p className="text-sm font-medium text-ink">Events that can reuse your face</p>
                <p className="text-xs text-ink/60">
                  Each event is separate. Allowing one never allows another. Turning one off
                  doesn&rsquo;t change whether you&rsquo;re tagged there — only that you take a
                  quick selfie on the day instead.
                </p>
                <div className="divide-y divide-ink/10">
                  {faceReuseEvents.map((ev) => (
                    <SwitchRow
                      key={ev.eventId}
                      action={setAccountFaceProfileConsent}
                      door="accProfile.setAccountFaceProfileConsent"
                      on={ev.on}
                      id={`face-reuse-${ev.eventId}`}
                      label={ev.name}
                    >
                      <input type="hidden" name="reuse_event_id" value={ev.eventId} />
                      <input type="hidden" name="reuse" value={ev.on ? 'false' : 'true'} />
                    </SwitchRow>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Account-level erasure (guardrail #3) — one action wipes the
                account profile and, optionally, the per-event enrollments too. */}
            <details className="space-y-3 rounded-md border border-danger-200/60 bg-danger-50/40 p-3">
              <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-danger-800">
                <AlertTriangle aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                Forget my face everywhere
              </summary>
              <StayForm door="accProfile.forgetMyFaceEverywhere" action={forgetMyFaceEverywhere} className="mt-3 space-y-3">
                <p className="text-sm text-danger-900">
                  This deletes the face profile saved to your account. Tick the box
                  below to also remove the face data saved for your individual
                  events. This can’t be undone.
                </p>
                <label className="flex cursor-pointer items-start gap-3 rounded-md border border-danger-200/60 bg-cream p-3 text-sm">
                  <input
                    type="checkbox"
                    name="also_event_enrollments"
                    value="1"
                    defaultChecked
                    className="mt-0.5 h-4 w-4 cursor-pointer accent-terracotta"
                  />
                  <span className="text-danger-900">
                    Also remove the face data saved for my individual events
                  </span>
                </label>
                <SubmitButton
                  className="inline-flex items-center gap-2 rounded-md bg-danger-700 px-4 py-2 text-sm font-medium text-cream hover:bg-danger-800 disabled:opacity-70"
                  pendingLabel="Forgetting…"
                >
                  Forget my face everywhere
                </SubmitButton>
              </StayForm>
            </details>
          </section>
        ) : null}
      </div>
    </>
  );

  /* ── SIGN-IN & SECURITY ──────────────────────────────────────────────────── */
  const securityPane = (
    <>
      <GroupHeader eyebrow="Keeping your account yours" title="Sign-in & security" />
      <div className="space-y-6">
        <div className="sn-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-medium text-ink">Email</p>
            <p className="break-words text-sm text-ink/70">{emailShown}</p>
          </div>
          {/* Anon-draft: a not-yet-secured account has no password and no
              meaningful multi-device sessions, so the two sections below are
              hidden — adding an email IS where they set their first password. */}
          {isAnon ? (
            <Link href="/signup?next=%2Fdashboard%2Fprofile" className="button-primary shrink-0">
              Secure your plan
            </Link>
          ) : null}
        </div>

        {isAnon ? null : (
          <>
            <form action={changePassword} className="sn-tile space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">Change password</h3>
                <p className="mt-1 text-xs text-ink/60">
                  At least 8 characters; this session stays signed in. Signed up with Google,
                  Facebook or a magic link? Use the reset link on the sign-in page instead.
                </p>
              </div>
              <input type="hidden" name="return_to" value="/dashboard/profile" />
              <TurnstileField action="reauth" />
              <Field label="Current password" htmlFor="current_password">
                <PasswordField
                  id="current_password"
                  name="current_password"
                  required
                  autoComplete="current-password"
                  className="input-field"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password" htmlFor="new_password">
                  <PasswordField
                    mode="new"
                    personal={[user.email, profile?.display_name, profile?.first_name, profile?.last_name]}
                    leaked={search.error ? decodeURIComponent(search.error) === LEAKED_PASSWORD_MESSAGE : false}
                    id="new_password"
                    name="new_password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="input-field"
                  />
                </Field>
                <Field label="Confirm new password" htmlFor="confirm_password">
                  <PasswordField
                    id="confirm_password"
                    name="confirm_password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="input-field"
                  />
                </Field>
              </div>
              <SubmitButton
                className="button-primary inline-flex items-center gap-2"
                pendingLabel="Changing…"
              >
                <KeyRound aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                Change password
              </SubmitButton>
            </form>

            {/* 🔐 Two-step sign-in (P1 / P1b): the same row on every account's page; it belongs to the account. Offered
                only once enrolment is open (`twoStepSignInOn`, default off; ON before or with M1, #8900);
                an account that already has an authenticator always sees its row, so it can remove it. */}
            {showTwoStep ? (
              <TwoStepRow
                email={user.email ?? null}
                factors={twoStepRead ? twoStepFactors : null}
                since={twoStepFactors[0]?.added || null}
                strong={twoStepStrong}
                removeRule={whoMayRemoveTwoStep({ isAdmin: Boolean(isAdmin), holdsShopMoney: false, factorCount: twoStepFactors.length })}
                next={search.next && safeNext(search.next) !== '/' ? safeNext(search.next) : null}
              />
            ) : null}

            {/* 🫆 Quick sign-in (Face ID / fingerprint passkeys; P1 / P1b): every account that signs in (Q5), behind the
                passkey switch. The authenticator is handed down for the code Supabase asks before a change. */}
            {passkeysOn() && !isAnon ? <QuickSignInRow factorIds={twoStepFactors.map((f) => f.id)} /> : null}

            <div className="sn-tile flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">Other devices</p>
                <p className="text-xs text-ink/60">
                  Signs out every session except this one. They&rsquo;ll need your password to
                  sign back in.
                </p>
              </div>
              <ConfirmForm
                action={signOutOtherDevices}
                title="Sign out other devices?"
                message="This signs you out on every other phone/laptop where you're logged in. This device stays signed in."
                confirmLabel="Sign out others"
                destructive={false}
              >
                <input type="hidden" name="return_to" value="/dashboard/profile" />
                <SubmitButton
                  className="button-secondary inline-flex items-center gap-2"
                  pendingLabel="Signing out…"
                >
                  <MonitorSmartphone aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                  Sign out other devices
                </SubmitButton>
              </ConfirmForm>
            </div>
          </>
        )}
      </div>
    </>
  );

  /* ── PREFERENCES ─────────────────────────────────────────────────────────── */
  const preferencesPane = (
    <>
      <GroupHeader eyebrow="How Setnayan works for you" title="Preferences" />
      <div className="space-y-6">
        {/* 🌗 APPEARANCE MOVED TO THE ACCOUNT MENU (owner 2026-10-25 — one place for everything): it is the
            menu's own row now (`app/_components/account-switcher/appearance-choice.tsx`), so Preferences draws no
            second copy. The tile below exists only while Display language has something to show — an empty frame
            is a frame on nothing. */}
        {DASHBOARD_TAGALOG_READY ? (
        <div className="sn-tile divide-y divide-ink/10">
          {/* 🗑 PLANNER MODE (Guided · DIY) IS GONE (owner 23 Oct). Nothing ever read
              `users.planner_mode` — Home's checklist shows for everyone, which is what
              "Guided" promised — so the choice changed nothing (handles-have-gates, 2026-08-17). */}
          {/* Iteration 0025 — runtime EN/TL toggle, hidden until the app is translated. */}
          <Segmented
            label="Display language"
            help="Dashboard menus, headings and buttons. What you typed stays as you typed it."
            action={updateLocalePreference}
            name="locale"
            value={activeLocale}
            options={[
              { key: 'en', label: 'English' },
              { key: 'tl', label: 'Tagalog' },
            ]}
          />
        </div>
        ) : null}

        <div className="sn-tile divide-y divide-ink/10">
          <SwitchRow
            action={updateRemindersEnabled}
            on={remindersOn}
            id="planning-reminders"
            label="Planning reminders"
            help="Nudges on Today for when to book each supplier."
          >
            <input type="hidden" name="reminders_enabled" value={remindersOn ? 'false' : 'true'} />
          </SwitchRow>
          {/* Anon-draft: marketing email would go to the non-routable
              placeholder address. Hidden until they secure a real email. */}
          {isAnon ? null : (
            <SwitchRow
              action={updatePersonalInfo}
              door="accProfile.updatePersonalInfo"
              on={profile?.marketing_opt_in ?? false}
              id="marketing-emails"
              label="Marketing emails"
              help="Product updates, new templates, seasonal promos. RA 10173 opt-in. Default off."
            >
              <input type="hidden" name="tab" value="preferences" />
              <input type="hidden" name={FORM_READ_FIELD} value="1" />
              <input type="hidden" name={PRESENCE_MARKERS.marketing_opt_in} value="1" />
              {/* The switch submits the state it is turning TO. */}
              {profile?.marketing_opt_in ? null : (
                <input type="hidden" name="marketing_opt_in" value="on" />
              )}
            </SwitchRow>
          )}
        </div>

        <PushToggle audience="couple" />
        <HapticsToggle />
      </div>
    </>
  );

  /* ── ACCOUNT ─────────────────────────────────────────────────────────────── */
  const accountPane = (
    <>
      {/*
        `#settings` — the anchor target of the account menu's "Settings" row
        (lib/nav-registry-defaults.ts) and of every deletion redirect. Deletion
        lives in this group, so the id lives here. `scroll-mt-24` pads under the
        sticky dashboard chrome. WHY this is not /dashboard/settings: V1 keeps a
        single Profile page; the split is anchor-based, not route-based, so deep
        links survive without a route migration.
      */}
      <GroupHeader id="settings" eyebrow="The account itself" title="Account" />
      <div className="space-y-6">
        <dl className="sn-tile grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Row label="Account ID" value={profile?.public_id ?? '—'} mono />
          {/* A2-C8: plain words, never the database's enum ("vendor", "customer"). */}
          <Row label="Account type" value={ACCOUNT_TYPE_WORDS[profile?.account_type ?? ''] ?? '—'} />
          <Row label="Language" value={activeLocale === 'tl' ? 'Tagalog' : 'English'} />
          {/* A2-C8: shown only to Setnayan's own people, in plain words — never internal section codes. */}
          {profile?.is_internal || profile?.is_team_member ? (
            <Row label="Setnayan team" value={profile?.is_internal ? 'Owner account' : 'Team member'} />
          ) : null}
        </dl>

        <div className="sn-row divide-y divide-ink/10 overflow-hidden">
          <Link href="/help" className={ACCOUNT_ROW}>
            {tr('common.help')}
            <ChevronRight aria-hidden className="h-4 w-4 text-ink/40" strokeWidth={1.8} />
          </Link>
          {/* Final check R1 + R8 (25 Nov): the Setnayan AI settings row and the API keys row went with their retired
              pages (/dashboard/profile/concierge, /dashboard/api-keys). */}
          {/* 🍎 Restore purchases — only where the iPhone app sells through Apple (owner 2026-10-18). */}
          {appleIap ? <RestorePurchasesRow className={ACCOUNT_ROW} /> : null}
          <form action={restartTour}>
            <SubmitButton pendingLabel="Restarting…" className={`${ACCOUNT_ROW} w-full text-left`}>
              <span className="inline-flex items-center gap-2">
                <Compass aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                Restart welcome tour
              </span>
            </SubmitButton>
          </form>
          {isAdmin ? (
            <Link href="/admin" className={ACCOUNT_ROW}>
              Setnayan HQ ↗
              <ChevronRight aria-hidden className="h-4 w-4 text-ink/40" strokeWidth={1.8} />
            </Link>
          ) : null}
        </div>
        {/*
          THE SIGNED-IN "SIGN OUT" BUTTON WAS HERE — retired 2026-08-13
          (Redesign Session 6, "the seam"). Owner: *"sign out lives under the
          avatar and nowhere else."* A second place to sign out is not a
          convenience, it is a second thing to find.
          `app/_components/auth/seam-invariants.test.ts` fails if it returns.
          Anon drafts get "Secure your plan" under Sign-in & security instead —
          that is NOT a sign-out.
        */}

        {/* A2-C7: a refused read of a pending request never re-offers "Delete my account" (a second filing). */}
        {pendingDeletionErr ? (
          <ReadRefusedNotice what="whether you already asked to delete your account" />
        ) : pendingDeletion ? (
          <div className="space-y-3 rounded-xl border border-warn-300/60 bg-warn-50/60 p-4">
            <div className="flex items-start gap-2">
              <AlertTriangle
                aria-hidden
                className="mt-0.5 h-4 w-4 shrink-0 text-warn-700"
                strokeWidth={1.75}
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-warn-900">
                  Account-deletion request pending review
                </p>
                <p className="text-xs text-warn-900/85">
                  Filed {manilaDayKey(pendingDeletion.created_at)}. Our team reviews
                  deletion requests within 24 hours. If you have active events,
                  bookings, or an outstanding balance, we may reach out before
                  removing your account. Changed your mind? Cancel below.
                </p>
              </div>
            </div>
            <StayForm door="accProfile.cancelAccountDeletionRequest" action={cancelAccountDeletionRequest}>
              <input type="hidden" name="request_id" value={pendingDeletion.request_id} />
              <SubmitButton
                className="button-secondary inline-flex items-center gap-2"
                pendingLabel="Cancelling…"
              >
                Cancel deletion request
              </SubmitButton>
            </StayForm>
          </div>
        ) : isAnon ? (
          // Anon-draft: there's no permanent account to delete — the deletion
          // queue is for real accounts. Explain instead of showing a confirm
          // box that just redirects to /signup.
          <p className="sn-row p-4 text-sm text-ink/70">
            Your plan isn&rsquo;t saved to an account yet, so there&rsquo;s nothing to delete. To
            discard it, just close the tab; to keep it,{' '}
            <Link
              href="/signup?next=%2Fdashboard%2Fprofile"
              className="font-medium text-mulberry hover:text-mulberry-600"
            >
              secure your plan
            </Link>
            .
          </p>
        ) : (
          <details className="space-y-3 rounded-xl border border-danger-200/60 bg-danger-50/50 p-4">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-danger-800">
              <AlertTriangle aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Delete my account
            </summary>
            <StayForm door="accProfile.requestAccountDeletion" action={requestAccountDeletion} className="mt-3 space-y-3">
              <p className="text-sm text-danger-900">
                This files a request to delete your account. Our team reviews it
                within 24 hours before it takes effect — this lets us check for
                active events, bookings, or an outstanding balance first. Once
                approved, deletion is permanent and your email may be blocked from
                re-registering. Type{' '}
                <code className="rounded bg-danger-100 px-1 font-mono text-xs">DELETE</code> below
                to confirm.
              </p>
              <label className="block space-y-1">
                <span className="block text-sm font-medium text-danger-900">
                  Reason (optional)
                </span>
                <textarea
                  name="reason"
                  rows={2}
                  maxLength={1000}
                  placeholder="Helps us improve — and lets us flag anything we should handle before deletion."
                  className="input-field bg-cream"
                />
              </label>
              <input
                name="confirm"
                required
                autoComplete="off"
                placeholder="Type DELETE to confirm"
                className="input-field bg-cream"
              />
              <SubmitButton
                className="inline-flex items-center gap-2 rounded-md bg-danger-700 px-4 py-2 text-sm font-medium text-cream hover:bg-danger-800 disabled:opacity-70"
                pendingLabel="Submitting…"
              >
                Request account deletion
              </SubmitButton>
            </StayForm>
          </details>
        )}
      </div>
    </>
  );

  /* The phone's group list ends with the Account group's doorways, quietly —
     the same destinations as the Account pane, one tap from the list. */
  const indexExtras = (
    <>
      <Link href="/help" className={ACCOUNT_ROW}>
        {tr('common.help')}
      </Link>
      {isAdmin ? (
        <Link href="/admin" className={ACCOUNT_ROW}>
          Setnayan HQ ↗
        </Link>
      ) : null}
    </>
  );

  return (
    // 📱→🖥 One reading column from 701 (plan D5, 2026-11-13): the groups' sidebar is the app rail's now.
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 tab:max-w-3xl lg:px-8">
      <PageMasthead title="Profile &amp; settings" />

      <SettingsShell
        // Remount on every navigation to a new URL (an action's redirect), so
        // the group and the flash banner are re-read from it.
        key={JSON.stringify(search)}
        initialGroup={initialGroup}
        fromTab={fromTab}
        flash={flash}
        identity={{ displayName, tag, fullName: composedFormalName, avatarUrl, initials }}
        accountId={profile?.public_id ?? null}
        indexExtras={indexExtras}
        showDeleteRow={!isAnon}
        panes={{
          profile: profilePane,
          'guest-details': guestDetailsPane,
          privacy: privacyPane,
          security: securityPane,
          preferences: preferencesPane,
          account: accountPane,
        }}
      />
    </div>
  );
}

const ACCOUNT_ROW =
  'flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-ink hover:bg-ink/5';

/** A group's title block. `id` keeps an old in-page anchor pointing at its group. */
function GroupHeader({
  eyebrow,
  title,
  lead,
  id,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
  id?: string;
}) {
  return (
    <div id={id} className="mb-6 scroll-mt-24">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/60">{eyebrow}</p>
      <h2 className="mt-1.5 font-display text-3xl font-semibold leading-tight text-ink">{title}</h2>
      {lead ? <p className="mt-2 max-w-xl text-sm text-ink/70">{lead}</p> : null}
    </div>
  );
}

/**
 * One on/off setting that saves the moment it is flipped. It is a plain form:
 * the hidden inputs passed as `children` carry the state it is turning TO, and
 * the submit button is drawn as the same switch as PushToggle / HapticsToggle.
 * These replace the old pair of "On" / "Off" choice cards per setting.
 */
function SwitchRow({
  action,
  door,
  on,
  disabled = false,
  id,
  label,
  help,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** The switch saves in place through this door (`lib/stay-doors/accProfile.ts`) when its action redirects back here. */
  door?: AccProfileStayDoor;
  on: boolean;
  /** The value under the switch was not read (F4): it cannot be pressed, so it never posts over what it did not see. */
  disabled?: boolean;
  id: string;
  label: string;
  help?: string;
  children: React.ReactNode;
}) {
  const cls = 'flex items-center justify-between gap-4 py-4 first:pt-2 last:pb-2';
  const body = (
    <>
      {children}
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-sm font-medium text-ink">
          {label}
        </p>
        {help ? <p className="mt-0.5 text-xs text-ink/60">{help}</p> : null}
      </div>
      <button
        type="submit"
        role="switch"
        aria-checked={on}
        aria-labelledby={`${id}-label`}
        disabled={disabled}
        className={SWITCH_BUTTON}
      >
        <SwitchTrack on={on} />
      </button>
    </>
  );
  return door ? (
    <StayForm door={door} action={action} className={cls}>
      {body}
    </StayForm>
  ) : (
    <form action={action} className={cls}>
      {body}
    </form>
  );
}

/**
 * A two-option choice (Planner mode, Display language) as one segmented
 * control. Each segment is its own tiny form, exactly like the choice cards it
 * replaces; the active one is disabled and marked pressed.
 */
function Segmented({
  label,
  help,
  action,
  name,
  value,
  options,
}: {
  label: string;
  help: string;
  action: (formData: FormData) => void | Promise<void>;
  name: string;
  value: string;
  options: Array<{ key: string; label: string }>;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-2 last:pb-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-ink">{label}</p>
        <p className="mt-0.5 text-xs text-ink/60">{help}</p>
      </div>
      {/* 🎚 THE ONE PILL SELECTOR (owner 2026-10-08: "adjust all pill selectors to this") — ONE form, and each
          choice a submit button carrying `name=value` (it was one form per choice; the thumb needs the choices to
          be the track's direct children). The picked choice is a plain button: pressing it sends nothing. */}
      <PillTrack as="form" action={action} role="group" aria-label={label} className="shrink-0 self-start sm:self-auto" data-setting-segmented={name}>
        {options.map((opt) => {
          const isActive = opt.key === value;
          return (
            <PillButton
              key={opt.key}
              on={isActive}
              type={isActive ? 'button' : 'submit'}
              name={name}
              value={opt.key}
              aria-pressed={isActive}
              className="px-4"
            >
              {opt.label}
            </PillButton>
          );
        })}
      </PillTrack>
    </div>
  );
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-1">
      <dt className="sn-eye">{label}</dt>
      <dd className={`text-base text-ink ${mono ? 'font-mono' : ''}`}>{value}</dd>
    </div>
  );
}
