/**
 * 👁 "View as" on a record (owner 11 Dec 2026, rulings 8 · 14 · 26; drawing PR #8983): read-only, timed (the
 * `platform_settings.admin_view_as_minutes` setting, 30 by the owner's word), logged, a reason required, and the
 * person (or both hosts) told by email. Mounted by the three record pages; the sheet and the running bar are built
 * by the view-as half of this build (`lib/admin-help/view-as.server.ts`).
 */
export type ViewAsKind = 'person' | 'supplier' | 'host';

export function ViewAsControl(props: {
  kind: ViewAsKind;
  /** person: user_id · supplier: vendor_profile_id · host: event_id */
  targetId: string;
  /** The name the sheet asks about: "View as Maria Santos?" */
  name: string;
}) {
  void props;
  return null;
}
