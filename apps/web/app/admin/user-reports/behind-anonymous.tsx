/**
 * 🕶 "What the team sees" (drawing screen 23): who readers see, the account behind it (moderation only), and — on a
 * held row — the shop it named and the promise that it never counts toward that shop.
 */
export function BehindAnonymous({ held, account, shop }: { held: boolean; account: string; shop: string | null }) {
  return (
    <dl className="mt-1 text-sn-md text-ink/75 [&>div+div]:border-t [&>div+div]:border-[color:var(--m-line)]" data-behind-anonymous>
      <div className="flex justify-between gap-3 py-1.5">
        <dt>Readers see</dt>
        <dd className="font-semibold text-ink">Anonymous</dd>
      </div>
      <div className="flex justify-between gap-3 py-1.5">
        <dt>Account, for moderation only</dt>
        <dd className="text-right font-semibold text-ink">{account}</dd>
      </div>
      {held ? (
        <div className="flex justify-between gap-3 py-1.5">
          <dt>Names</dt>
          <dd className="text-right font-semibold text-ink">{shop ?? 'A supplier'}</dd>
        </div>
      ) : null}
      <div className="flex justify-between gap-3 py-1.5">
        <dt>Counts toward a supplier’s reviews or badges</dt>
        <dd className="font-semibold text-ink">Never</dd>
      </div>
    </dl>
  );
}
