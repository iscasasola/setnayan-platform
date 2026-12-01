import Link from 'next/link';
import type { ComponentType, SVGProps } from 'react';

/**
 * 🏷 ONE ROW'S FACE ON THE SERVICE CARDS LIST (five tabs, owner 1 Dec 2026; drawing frame `cards`): the card's photo (or
 * its category's icon), its name, and its one line (`serviceCardListLine`) — the whole face opens the Card Maker, the
 * same door the shop's card face opens. The switch sits beside it (`ServiceCardItem layout="row"`). Drawn by the
 * services manager's list face and by the dev lab — one part, never two copies.
 */
export function ServiceCardListFace({
  vendorServiceId,
  href,
  name,
  line,
  coverUrl,
  icon: Icon,
}: {
  vendorServiceId: string;
  href: string;
  name: string;
  line: string;
  coverUrl: string | null;
  icon: ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;
}) {
  return (
    <Link href={href} className="sn-press flex min-h-14 items-center gap-3" data-card-row-opens={vendorServiceId}>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[color:var(--m-paper-2)] text-[color:var(--m-slate-2)]">
        {coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a presigned R2 URL, not an optimisable asset
          <img src={coverUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sn-lg font-semibold text-ink">{name}</span>
        <span className="block truncate text-sn-md text-[color:var(--m-slate-2)]" data-card-row-line="">
          {line}
        </span>
      </span>
    </Link>
  );
}
