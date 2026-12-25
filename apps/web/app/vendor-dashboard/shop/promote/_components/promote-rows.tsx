'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Gift, Newspaper, Printer, QrCode, ScanQrCode } from 'lucide-react';
import { routes } from '@/lib/routes';
import { pressedDoor } from '@/app/_components/panels/use-panel-doors';
import { RiseScreen } from '@/app/_components/rise/rise-screen';
import { DatesRow } from '../../../customers/_components/dates-row';
import { RowIcon } from '../../../_components/row-icon';

/**
 * 📣 SHOP › PROMOTE IS THE DRAWN 3-ROW LIST (five-tab drawing `supplier_five_tabs_2026-12-01`, frame `shop-promote`):
 * My QRs · Prints · Gifts — plus two doors: QR designs, the shelf that moved here from the Toolkit (19 Dec 2026), and Articles (23 Dec 2026). Each row raises its SHIPPED section in the one full screen (`RiseScreen`) — the same
 * `MyQrsList`, `ShopPrintsSection` and `ShopGiftsSection`, server-drawn and handed in; nothing re-coded.
 *
 * Every old way in still lands: `#my-qrs` · `#prints` · `#gifts` open their screen on arrival, and a code page's
 * "Print it" (`?print=<code>#prints`) opens Prints on that code (`open` from the server). Closing clears the hash.
 */
export type PromoteRowKey = 'qrs' | 'prints' | 'gifts';

const HASH_OF: Readonly<Record<PromoteRowKey, string>> = { qrs: 'my-qrs', prints: 'prints', gifts: 'gifts' };

const ROWS: ReadonlyArray<{ key: PromoteRowKey; icon: typeof QrCode; title: string; line: string }> = [
  { key: 'qrs', icon: QrCode, title: 'My QRs', line: 'Shop page, reviews, shortlist, booked one-use' },
  { key: 'prints', icon: Printer, title: 'Prints', line: 'Cards, banners and tarps with your QR' },
  { key: 'gifts', icon: Gift, title: 'Gifts', line: 'Buy gifts to put on a quote' },
];

export function promoteRowOfHash(hash: string): PromoteRowKey | null {
  const h = hash.replace(/^#/, '');
  return (Object.entries(HASH_OF).find(([, v]) => v === h)?.[0] as PromoteRowKey | undefined) ?? null;
}

export function PromoteRows({ qrs, prints, gifts, open: openAtFirst = null }: { qrs: ReactNode; prints: ReactNode; gifts: ReactNode; open?: PromoteRowKey | null }) {
  const [open, setOpen] = useState<PromoteRowKey | null>(openAtFirst);
  // An old `#my-qrs` / `#prints` / `#gifts` link (the server never sees a hash) opens its screen once the page is up.
  useEffect(() => {
    const asked = promoteRowOfHash(window.location.hash);
    if (asked) setOpen(asked);
  }, []);
  // The same link pressed while Promote is already up ("150 gift credits" in its own head): the screen rises here. Left
  // to the doors, it raised a second Promote over this one. On `window`, so it is asked before the doors' `document`.
  useEffect(() => {
    const press = (e: MouseEvent) => {
      const raw = pressedDoor(e.target as Element | null, e);
      if (!raw || e.defaultPrevented) return;
      const url = new URL(raw, window.location.href);
      const row = url.origin === window.location.origin && url.pathname === routes.vendorDashboard.shop.promote() ? promoteRowOfHash(url.hash) : null;
      if (!row) return;
      e.preventDefault();
      setOpen(row);
    };
    window.addEventListener('click', press, true);
    return () => window.removeEventListener('click', press, true);
  }, []);
  const close = () => {
    setOpen(null);
    if (promoteRowOfHash(window.location.hash)) history.replaceState(history.state, '', window.location.pathname + window.location.search);
  };
  const body: Record<PromoteRowKey, ReactNode> = { qrs, prints, gifts };
  const cur = ROWS.find((r) => r.key === open) ?? null;

  return (
    <>
      <nav aria-label="Promote" className="sn-frame sn-frame-flush px-4" data-promote-rows="">
        {ROWS.map((r) => (
          <DatesRow key={r.key} data={`promote-${r.key}`} wrap lead={<RowIcon icon={r.icon} />} title={r.title} line={r.line} onOpen={() => setOpen(r.key)} />
        ))}
        {/* 🔳 QR DESIGNS LIVE ON PROMOTE (19 Dec 2026 — the six-tile audit: the Toolkit keeps tools; a QR design is how
            the shop promotes itself). The shelf — which codes show in My QRs — moved here from the Toolkit front; its
            page keeps its address. 🔒 shop/each-shop-tile-holds-one-kind.test.ts */}
        <DatesRow data="promote-qr-designs" lead={<RowIcon icon={ScanQrCode} />} title="QR designs" line="Choose which codes show in My QRs" href={routes.vendorDashboard.shop.store.shelf('qr')} />
        {/* 📰 ARTICLES (23 Dec 2026): a shop may post there as itself, and nothing in the supplier dashboard led to it. It is
            how a shop is read about, so it is a door here, never a tab. */}
        <DatesRow data="promote-articles" lead={<RowIcon icon={Newspaper} />} title="Articles" line="Read, or post as your shop" href="/articles" />
      </nav>
      {cur ? (
        <RiseScreen title={cur.title} line={cur.line} onClose={close} data={`promote-${cur.key}`} kind="zoom">
          {/* The screen's body has no side room of its own (RiseScreen's column is bare): the section's gutters are
              drawn here, as the tile's own screen draws them — 16 px, 24 from `sm`. The section's top gap (it was drawn
              under another section) and My QRs' own repeat of the head's title step aside. */}
          <div className="px-4 pt-3 sm:px-6 [&>*:first-child]:mt-0 [&_[data-tool-section='my-qrs']]:hidden" data-promote-screen={cur.key}>
            {body[cur.key]}
          </div>
        </RiseScreen>
      ) : null}
    </>
  );
}
