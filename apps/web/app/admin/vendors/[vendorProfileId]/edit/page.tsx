import { getCurrentUser } from '@/lib/auth';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageMasthead } from '@/app/_components/page-masthead';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { SubmitButton } from '@/app/_components/submit-button';
import { saveUnclaimedVendorProfile } from '../../actions';

import { requireAdmin } from '@/lib/admin/require-admin';
import { vendorProfileKey } from '@/lib/vendor-profile-key';
import { SHOP_NAME_MAX } from '@/lib/business-slug';

export const metadata = {
  title: 'Edit unclaimed supplier · Admin',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ vendorProfileId: string }>;
  searchParams: Promise<{ saved?: string }>;
};

/**
 * Admin-side editor for an UNCLAIMED vendor profile (user_id IS NULL).
 *
 * Surfaces the "bare essentials" admins need to pre-stage a vendor
 * before they claim:
 *   - business name, tagline
 *   - location_city, hq_address (auto-geocoded on save)
 *   - contact email + phone
 *   - services (comma-separated)
 *   - is_published toggle (drops it into the public marketplace)
 *
 * Portfolio, compat tags, event_types, monogram — those stay for the
 * vendor to fill in via the full /vendor-dashboard after they claim.
 *
 * Access gate is admin-only via the requireAdmin in
 * `saveUnclaimedVendorProfile` PLUS a redirect on the page itself when
 * the visitor isn't admin (so the form never renders without
 * permission). The vendor_profiles row is fetched via the
 * service-role admin client because vendor's own RLS policies won't
 * match a NULL user_id.
 */
export default async function AdminEditUnclaimedVendorPage({
  params,
  searchParams,
}: Props) {
  await requireAdmin();
  const { vendorProfileId: rawId } = await params;
  // A public id or a slug reaches the right shop; any other text is "not found" — never a refused uuid query.
  const key = vendorProfileKey(rawId);
  if (!key) notFound();
  const search = await searchParams;

  // Admin-only gate — block the route entirely for non-admins.
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    redirect('/dashboard');
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from('vendor_profiles')
    .select(
      'vendor_profile_id, public_id, user_id, business_name, tagline, location_city, hq_address, hq_latitude, hq_longitude, contact_email, contact_phone, services, is_published, public_visibility',
    )
    .eq(key.column, key.value)
    .maybeSingle();
  if (!profile) notFound();
  if (key.column !== 'vendor_profile_id') redirect(`/admin/vendors/${profile.vendor_profile_id}/edit`);
  const vendorProfileId = key.value;

  // Already claimed (user_id set) → there is no unclaimed row to edit here.
  // Send the admin to THIS supplier's own page, never the unfiltered roster
  // (which lost the shop you were looking at — admin audit 2026-09-30 row 26).
  if (profile.user_id) {
    redirect(`/admin/vendors/${vendorProfileId}`);
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/admin/accounts?tab=vendors"
        className="mb-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to suppliers
      </Link>

      {/* The page starts at its content — the Back to vendors link above is
          untouched.
          ⚖ The sentence survives: you are editing somebody else's shop as a
          TEMPORARY owner, and they take it over the moment they claim it.
          That is the whole basis on which this screen is allowed to exist. */}
      <PageMasthead title="Edit unclaimed supplier" />
      <div className="mb-6">
        <p className="text-sm text-ink/70">
          You&rsquo;re editing this supplier as a temporary owner. The supplier will
          take it over the moment they sign up via the claim link. Publish
          when you want it to appear in the marketplace.
        </p>
      </div>

      {search.saved === '1' ? (
        <p
          role="status"
          className="mb-4 rounded-md border border-success-300/60 bg-success-50 px-4 py-2 text-sm text-success-900"
        >
          Saved. Geocoding ran in the background — refresh to see updated coordinates.
        </p>
      ) : null}

      <form
        action={async (formData) => {
          'use server';
          await saveUnclaimedVendorProfile(formData);
          redirect(`/admin/vendors/${vendorProfileId}/edit?saved=1`);
        }}
        className="space-y-5 sn-tile p-5"
      >
        <input type="hidden" name="vendor_profile_id" value={vendorProfileId} />

        <Field label="Business name" htmlFor="business_name" required>
          <input
            id="business_name"
            name="business_name"
            type="text"
            maxLength={SHOP_NAME_MAX}
            required
            defaultValue={profile.business_name ?? ''}
            className="input-field"
          />
        </Field>

        <Field label="Tagline" htmlFor="tagline">
          <input
            id="tagline"
            name="tagline"
            type="text"
            maxLength={200}
            defaultValue={profile.tagline ?? ''}
            placeholder="One sentence that captures what this supplier does well."
            className="input-field"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location (city)" htmlFor="location_city">
            <input
              autoComplete="off"
              id="location_city"
              name="location_city"
              type="text"
              maxLength={64}
              defaultValue={profile.location_city ?? ''}
              placeholder="Quezon City"
              className="input-field"
            />
          </Field>
          <Field label="HQ address (auto-geocoded)" htmlFor="hq_address">
            <input
              autoComplete="off"
              id="hq_address"
              name="hq_address"
              type="text"
              maxLength={500}
              defaultValue={profile.hq_address ?? ''}
              placeholder="123 Katipunan Ave, Quezon City"
              className="input-field"
            />
          </Field>
          <Field label="Contact email" htmlFor="contact_email">
            <input
              autoComplete="off"
              id="contact_email"
              name="contact_email"
              type="email"
              defaultValue={profile.contact_email ?? ''}
              className="input-field"
            />
          </Field>
          <Field label="Contact phone" htmlFor="contact_phone">
            <input
              autoComplete="off"
              id="contact_phone"
              name="contact_phone"
              type="tel"
              defaultValue={profile.contact_phone ?? ''}
              className="input-field"
            />
          </Field>
        </div>

        <Field label="Services (comma-separated)" htmlFor="services">
          <input
            autoComplete="off"
            id="services"
            name="services"
            type="text"
            defaultValue={(profile.services ?? []).join(', ')}
            placeholder="catering, photographer, mobile_bar"
            className="input-field"
          />
          <p className="mt-1 text-xs text-ink/55">
            Use canonical_service slugs (lowercase + underscores).
          </p>
        </Field>

        <label className="flex items-center gap-2 text-sm text-ink/80">
          <input
            type="checkbox"
            name="is_published"
            defaultChecked={profile.is_published}
            className="h-4 w-4 cursor-pointer accent-terracotta"
          />
          Publish to marketplace
        </label>

        <div className="flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink/45">
            {profile.public_id}
          </p>
          <SubmitButton className="button-primary" pendingLabel="Saving…">
            Save changes
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="block space-y-1">
      <span className="block text-sm font-medium text-ink">
        {label}
        {required ? <span className="ml-1 text-danger-600">*</span> : null}
      </span>
      {children}
    </label>
  );
}
