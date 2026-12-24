import { FieldPick } from './field-pick';
import type { VendorPickerResult } from '@/app/admin/app-performance/_components/funnel-vendor-picker';

/**
 * The supplier, picked by name (admin phone walk, 24 Dec 2026). The Journal and award forms asked for a raw profile ID
 * nobody has at hand. Same posted field (`vendor_profile_id`), same read as the Funnels picker with its cap; a refused
 * read and a cut list are both said, never shown as "no suppliers".
 */
export function SupplierFieldPick({ result }: { result: VendorPickerResult }) {
  if (result.error || result.options === null) {
    return (
      <p role="alert" className="text-sn-base text-ink">
        The supplier list couldn&rsquo;t load, so there is nobody to pick. Reload and try again.
      </p>
    );
  }
  return (
    <FieldPick
      name="vendor_profile_id"
      label="Supplier"
      placeholder="Choose a supplier…"
      search="Search suppliers"
      required
      className="min-h-11 w-full"
      options={[
        ...result.options.map((v) => ({
          key: v.vendor_profile_id,
          label: v.business_slug ? `${v.business_name || 'No name'} · /${v.business_slug}` : v.business_name || 'No name',
        })),
        ...(result.truncated
          ? [
              {
                key: '__past-the-cap',
                label: `The first ${result.options.length.toLocaleString('en-US')} suppliers by name`,
                disabledNote: 'There are more: one missing here is past the end of this list.',
              },
            ]
          : []),
      ]}
    />
  );
}
