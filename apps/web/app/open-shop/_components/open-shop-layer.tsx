'use client';

/**
 * ⤴ OPEN A SHOP IS ONE LAYER (final check B1–B3, drawing `prototypes/final-check-area-5_2026-11-25/` § B1 · B2 · B3,
 * approved by the owner 25 Nov). The five steps, "Add your logo" and "Invite shops you trust" draw inside ONE shared
 * layer — the shipped `ShopDoorScreen`: the `RiseScreen` on a phone and a tablet, the large centred form dialog (`Sheet`
 * `page`) from the desktop line. It is mounted by `app/open-shop/layout.tsx`, so it stays up while the steps change
 * underneath it (the layer rises once; a step swaps only its content).
 *
 * THE HEAD carries each step's title and its one line (the drawing: the in-body title went into the head). A step names
 * its head with `useOpenShopHead`; until it does, the head is the one its address implies (`headForPath`), so the first
 * paint already has a title.
 *
 * ✕ leaves to where the person came from — stepping back past every /open-shop entry the door made (a refused form is
 * one: `stepOutOfOpenShop`) — or Home on a direct visit. A step that has opened the shop (the logo, the invite) names its
 * own way out (`leaveTo`): the shop is open, so ✕ lands on Today like Later and Done. While it leaves, ✕ says
 * "Closing…" (`closing`) — the layer stays up until the page under it changes.
 *
 * The page's own `<main>` shells and the desktop brand strip are gone; the SETNAYAN line stays above the step bars
 * (owner 25 Nov: keep the 21 Oct "make sure there is Setnayan" rule). 🔒 app/open-shop/one-layer.test.ts
 */
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ShopDoorScreen } from '@/app/vendor-dashboard/_components/shop-door-screen';
import { INVITE_SHOPS_HEAD, LOGO_AND_COVER_TITLE, OPEN_SHOP_STEP_HEADS } from '@/lib/supplier-onboarding';
import { stepOutOfOpenShop } from './step-out-of-open-shop';

export type OpenShopHead = {
  title: string;
  line?: string | null;
  /** The head's own action (the desktop "Have an account? Sign in"). */
  actions?: ReactNode;
  /**
   * The step draws its own `<h1>` in the body (the claim door's screen title, the "We sent a link" card), so the head's
   * title stays bold words: one h1 a page, never two. Absent: the head's title IS the page's h1.
   */
  ownHeading?: boolean;
  /** Where ✕ lands once the shop is open. Absent: back to where the person came from, or Home. */
  leaveTo?: string | null;
};

const SetHead = createContext<((head: OpenShopHead) => void) | null>(null);

/** The head the address implies, before the step names its own (the first paint). */
export function headForPath(path: string): OpenShopHead {
  if (path.startsWith('/open-shop/logo')) return { title: LOGO_AND_COVER_TITLE };
  if (path.startsWith('/open-shop/invite')) return { title: INVITE_SHOPS_HEAD[0], line: INVITE_SHOPS_HEAD[1] };
  return { title: OPEN_SHOP_STEP_HEADS.shop[0], line: OPEN_SHOP_STEP_HEADS.shop[1] };
}

/** A step names the layer's head (title · line · action · where ✕ lands). Outside the layer it does nothing. */
export function useOpenShopHead(head: OpenShopHead): void {
  const set = useContext(SetHead);
  const { title, line, actions, leaveTo, ownHeading } = head;
  useLayoutEffect(() => {
    set?.({ title, line, actions, leaveTo, ownHeading });
  }, [set, title, line, actions, leaveTo, ownHeading]);
}

/** Home on a direct visit: the history holds nothing of ours before this layer. */
const HOME = '/';

export function OpenShopLayer({ children }: { children: ReactNode }) {
  const path = usePathname() ?? '/open-shop';
  const router = useRouter();
  const [head, setHead] = useState<OpenShopHead>(() => headForPath(path));
  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    setLeaving(true);
    // One tick later: on a direct visit there is no close to play, so this runs inside the layer's own step back, which
    // Next treats as a navigation and which would drop ours ("Closing…" stayed up, 25 Dec 2026).
    const go = (to: string) => window.setTimeout(() => router.replace(to), 0);
    if (head.leaveTo) go(head.leaveTo);
    // The layer's own Back entry is already off (the close played). Back past the door's own entries to the page the
    // person came from; Home when there is none.
    else stepOutOfOpenShop(window, () => go(HOME));
  };
  return (
    <SetHead.Provider value={setHead}>
      <ShopDoorScreen
        at="lg"
        page
        fill
        kind="stack"
        title={head.title}
        // 🏷 The layer is the page: its title is the one <h1> (Dec 20 walk: /open-shop had none).
        pageTitle={!head.ownHeading}
        line={head.line ?? undefined}
        actions={head.actions}
        onClose={leave}
        closing={leaving}
        data="open-shop"
      >
        {children}
      </ShopDoorScreen>
    </SetHead.Provider>
  );
}

/** The same, for a server page: draws nothing, names the head. */
export function OpenShopHeadMark(head: OpenShopHead) {
  useOpenShopHead(head);
  return null;
}
