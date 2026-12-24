/**
 * Said where the settle form would be, to a team member who is not a full admin (walk, 24 Dec 2026): the case stays
 * readable, and the database would refuse their press (`isFullAdmin`, lib/admin/full-admin.server.ts).
 */
export function FullAdminSettles({ what }: { what: string }) {
  return (
    <p className="mt-3 text-xs text-ink/70" data-full-admin-settles="">
      A full admin {what}. You can read the case here.
    </p>
  );
}
