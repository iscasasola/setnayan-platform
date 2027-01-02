import type { ProfileFieldData } from '@/app/vendor-dashboard/shop/_components/editable-row';
import type { VendorProfileRow } from '@/lib/vendor-profile';

/**
 * The shop's own values for the boxes that stand in place of a client's event (`setup-before-event.tsx`) — built from
 * the row the supplier layout already read, so a held page asks the database nothing more. The logo and the services
 * list are not edited there, and the shop name's word check waits for the save, which asks again.
 */
export function setupFieldData(profile: VendorProfileRow): ProfileFieldData {
  const t = (v: string | number | null | undefined) => (v == null ? '' : String(v));
  const services = profile.services ?? [];
  return {
    business_name: t(profile.business_name),
    business_owner_name: t(profile.business_owner_name),
    hq_address: t(profile.hq_address),
    location_city: t(profile.location_city),
    hq_latitude: profile.hq_latitude ?? null,
    hq_longitude: profile.hq_longitude ?? null,
    contact_phone: t(profile.contact_phone),
    contact_email: t(profile.contact_email),
    in_business_since_year: t(profile.in_business_since_year),
    venue_width_m: t(profile.venue_width_m),
    venue_length_m: t(profile.venue_length_m),
    capacity_min: t(profile.capacity_min),
    capacity_max: t(profile.capacity_max),
    logo_url: null,
    logoDisplayMap: {},
    services,
    serviceCategoryCount: services.length,
    extraServiceLeaves: [],
    vendorProfileId: profile.vendor_profile_id,
    fairWords: null,
  };
}
