'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { pressedDoor } from '@/app/_components/panels/use-panel-doors';
import { SHOP_GEAR_SECTIONS } from './shop-gear-sections';

const foldOf = (hash: string): string | null => {
  const at = hash.replace(/^#/, '');
  return (SHOP_GEAR_SECTIONS as readonly string[]).includes(at) ? at : null;
};

/**
 * A pressed link that names one of the ⚙'s folds on THIS address ("0/4 papers" → `#docs`), or null. The browser says
 * nothing when Next moves to a `#part` of the page already open, so the press itself is read (shop walk, 25 Dec 2026).
 */
function pressedFold(e: MouseEvent): string | null {
  const raw = e.defaultPrevented ? null : pressedDoor(e.target as Element | null, e);
  if (!raw) return null;
  const url = new URL(raw, window.location.href);
  return url.origin === window.location.origin && url.pathname === window.location.pathname ? foldOf(url.hash) : null;
}

/**
 * ⚙ SHOP SETTINGS (owner 2026-10-31, verbatim *"Yes follow your recommendation"* — DECISION_LOG "SHOP ⚙ — WHAT A
 * SUPPLIER SETS ONCE"). The house ⚙ (`MenuSettingsButton`, menu `shop`), mounted ONCE here, at the right end of Shop's
 * pinned row on every Shop section (`ShopSegments` draws it). What a supplier sets once and rarely touches: Plan and
 * billing · Team · Verification and documents · Notifications (· Shop status — see the body). The Home rule: the ⚙ is
 * for rare, account-level things; the page is for the work.
 *
 * 🔑 THE SHEET IS READ ONLY WHEN IT IS OPEN (the Customers ⚙'s pattern, `customers-settings.tsx`): its rows are the
 * SHIPPED editors (the Plan screen, the Helpers screen, the documents, the push switch) and they need reads no Shop
 * section makes. The ⚙ writes `?gear=1` into the address (no scroll); the server draws the rows for that address. A save
 * inside comes back to the same address (`lib/gear-return.server.ts`), sheet open on its fold (`gsec`).
 *
 * 🔗 EVERY OLD LINK STILL LANDS: `/vendor-dashboard/profile#docs` (Get verified, the Hub, the Plan picker, `/verify`)
 * named the Your-documents fold that lived on Shop › Details. That fold lives HERE now — an address that names one of
 * the ⚙'s folds (`#plan` · `#team` · `#docs` · `#notifications`) opens the sheet on it.
 */
export function ShopSettings({
  body,
  local = false,
  bare = false,
}: {
  body: ReactNode | null;
  /**
   * On a page RISEN full screen the ⚙ itself steps aside, but its folds are still asked for there (Today's "Send your
   * documents" → `/vendor-dashboard/profile#docs`): the sheet without its button.
   */
  bare?: boolean;
  /**
   * The body came WITH the page (the Shop tab, `shopGearBodyAlways`): open/close is client state + `history.replaceState`
   * — no request (8 Nov release gate). Without it (Promote, the Portfolio's albums) the server draws the rows for
   * `?gear=1`, so the address must be NAVIGATED to (`router.replace`). 🔑 A page that also RISES (`@rise/(.)…`: Your
   * details, Your page) is ALWAYS local: going to its own address raised a second copy whose ⚙ had no rows, and the
   * sheet said "Opening your settings…" for good (shop walk, 25 Dec 2026).
   */
  local?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The page this ⚙ is on. While another page stands risen over it, the address is that page's, and so is `?gear=1`.
  const home = useRef(pathname).current;
  const inUrl = pathname === home && params.get('gear') === '1';
  const section = params.get('gsec');
  const [open, setOpen] = useState(inUrl);
  useEffect(() => setOpen(inUrl), [inUrl]);

  const go = (next: boolean, fold?: string) => {
    setOpen(next);
    const q = new URLSearchParams(window.location.search);
    for (const k of ['gsec', 'saved', 'invited', 'error', 'motion', 'voted', 'wallet']) q.delete(k);
    if (next) q.set('gear', '1');
    else q.delete('gear');
    const qs = q.toString();
    const href = `${pathname}${qs ? `?${qs}` : ''}${next && fold ? `#${fold}` : ''}`;
    // `null` state: Next.js copies its own history state and keeps `useSearchParams` in step — a restore, never a fetch.
    if (local) window.history.replaceState(null, '', href);
    else router.replace(href, { scroll: false });
  };

  // An old link names a fold that moved in here (`#docs`) — on arrival, or from this same page (a figure, Get verified):
  // open the sheet on it.
  useEffect(() => {
    if (pathname !== home) return;
    const check = () => {
      const at = window.location.hash.slice(1);
      if (new URLSearchParams(window.location.search).get('gear') !== '1' && (SHOP_GEAR_SECTIONS as readonly string[]).includes(at)) go(true, at);
    };
    const press = (e: MouseEvent) => {
      const fold = pressedFold(e);
      if (!fold) return;
      e.preventDefault();
      go(true, fold);
    };
    check();
    window.addEventListener('hashchange', check);
    window.addEventListener('click', press, true);
    return () => {
      window.removeEventListener('hashchange', check);
      window.removeEventListener('click', press, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, home]);

  // A save came back (`gsec`): the fold it was saved in opens again (the shared Fold opens on its `#anchor`).
  useEffect(() => {
    if (open && section && (SHOP_GEAR_SECTIONS as readonly string[]).includes(section) && window.location.hash !== `#${section}`) {
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}#${section}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, [open, section, body]);

  const sheet = (
    // ⤴ Rise full screen (Build 5 · Lane A, owner 2026-11-10 "fullscreen everything"): the ⚙ — the pinned row's, or the
    // cover's through `?gear=1` — rises into the ONE full screen out of the ⚙ that was tapped; never a popup sheet.
    <MenuSettingsButton menu="shop" open={open} onOpenChange={(next) => go(next)}>
      <div className="px-4 pb-6 pt-2" data-shop-settings="">
        {body ?? (
          <p role="status" className="py-4 text-[13.5px] text-ink/70" data-shop-settings-loading="">
            Opening your settings…
          </p>
        )}
      </div>
    </MenuSettingsButton>
  );
  return bare ? (
    <span className="hidden" data-shop-settings-bare="">
      {sheet}
    </span>
  ) : (
    sheet
  );
}
