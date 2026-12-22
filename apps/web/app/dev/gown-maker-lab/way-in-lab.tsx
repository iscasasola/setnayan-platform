'use client';

/**
 * /dev/gown-maker-lab?view=wayin&fx=<frame> — the way in and the gown share QR (drawing
 * `prototypes/gown_maker_way_in_2026-12-03/`) on SAMPLE reads, no sign-in, no database. Every press runs the shipped
 * component; a press that would call the server answers with its own plain refusal (no chat behind the lab).
 *
 *   fx=maker · maker-loading · maker-failed   A5 · A4 · A6 — the Gown Maker opened from the chat
 *   fx=tray-couple · tray-vendor               A2 · A3 — the chat's ＋ with the shop's Attire Maker on (press ＋)
 *   fx=send · send-anon                        A7 · A8 — Review and send, signed in and with no account yet
 *   fx=cards                                   A1 (both sides) · A9 · A10 · A11 · C6 (both sides)
 *   fx=share · share-loading · share-making · share-done · share-empty · share-failed
 *                                              B2 (B3/B4 by pressing) · Ghost · B5 · B6 · B7 · B8 — Share a design
 *   fx=landing-out · landing-in · landing-ghost · landing-unread · lock-used   C1 · C2 · C3 · C4 · C5
 *   fx=look-unread · look-gone                  the shared look could not be read · is no longer shared (one each)
 */
import { useState } from 'react';
import { CoupleThreadToolsSheet, ThreadToolsSheet } from '@/app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet';
import { rememberGownTile } from '@/app/_components/gown-maker/gown-plus';
import VendorInviteLoading from '@/app/vendor-invite/[slug]/loading';
import { GownLookLanding, InviteEventForm, InviteReadFailed, InviteStartPlan } from '@/app/vendor-invite/[slug]/_components/gown-look-landing';
import { LockCodeDone } from '@/app/vendor/lock/[token]/_components/lock-code-done';
import { GownChatMaker } from '@/app/_components/gown-maker/gown-chat-maker';
import type { GownDesignRead, GownLookRead, GownOpenRead, GownShareRead } from '@/app/_components/gown-maker/gown-actions';
import { GownInviteCard } from '@/app/_components/chat/cards/gown-invite-card';
import { GownDesignCard, GownLookCard } from '@/app/_components/chat/cards/gown-design-card';
import { GownShareSheet } from '@/app/vendor-dashboard/shop/_components/gown-share-sheet';
import { GownShareLanding } from '@/app/_components/gown-maker/gown-share-landing';
import { startingGownBody, startingGownConfig } from '@/lib/gown-config';

const SHOP = 'Sample Atelier';
const LOOK_ID = '00000000-0000-4000-8000-000000000001';

const OPEN: GownOpenRead = {
  ok: true,
  op: 'open',
  shopName: SHOP,
  logoUrl: null,
  floorLogo: true,
  offer: { fabricTypes: ['satin', 'mikado', 'crepe'], fabricRefs: [], laceRefs: [], lookRefs: [LOOK_ID] },
  fabrics: [],
  cloths: [],
  looks: [{ id: LOOK_ID, name: 'Sample look · A-line satin', photoKey: null, config: { sil: 'aline', fabric: 'satin' } }],
  addOns: [],
  fabricGroups: { gown: [], accent: [], lining: [] },
};

const ROWS = [
  { label: 'Shape', words: 'A-line' },
  { label: 'Fabric', words: 'Satin' },
  { label: 'Neckline', words: 'Sweetheart' },
  { label: 'Sleeves', words: 'Long' },
];

const design = (viewer: 'couple' | 'vendor'): GownDesignRead =>
  ({
    ok: true,
    op: 'design',
    viewer,
    designId: '00000000-0000-4000-8000-000000000002',
    config: startingGownConfig(),
    body: startingGownBody(),
    measures: {},
    estimateCentavos: null,
    forShop: null,
    hand: { s: 'none' },
    tape: null,
    pattern: null,
    rows: ROWS,
    quote: viewer === 'vendor' ? { offerCentavos: 0, note: '', lines: [] } : null,
    replaced: false,
    sentAt: '2026-12-03T02:24:00Z',
  }) as GownDesignRead;

const look = (viewer: 'couple' | 'vendor'): GownLookRead => ({ ok: true, op: 'look', viewer, lookId: LOOK_ID, name: 'Sample look · A-line satin', shopName: SHOP, rows: ROWS.slice(0, 2) });

/** The share read on the app's own address (`siteOrigin()`, read by the server page and handed down). */
const shareRead = (origin: string): GownShareRead => ({
  ok: true,
  op: 'share',
  shopName: SHOP,
  looks: [
    { id: LOOK_ID, name: 'Sample look · A-line satin', photoUrl: null, config: { sil: 'aline', fabric: 'satin' } },
    { id: '00000000-0000-4000-8000-000000000003', name: 'Sample look · ball gown, mikado', photoUrl: null, config: { sil: 'ball', fabric: 'mikado' } },
  ],
  eventTypes: [
    { key: 'wedding', label: 'Wedding' },
    { key: 'debut', label: 'Debut' },
  ],
  inviteUrl: `${origin}/sample/invite?cat=attire`,
  param: 'look',
});

const TRAY = { couple: 'lab-gown-tray-couple', vendor: 'lab-gown-tray-vendor' } as const;
// The ＋ asks `op:'status'` once per chat; the lab answers it here (the shop's Attire Maker is on).
rememberGownTile(TRAY.couple, 'couple');
rememberGownTile(TRAY.vendor, 'vendor');

export function WayInLab({ fx, qrSvg = null, origin = '' }: { fx: string; qrSvg?: string | null; origin?: string }) {
  const SHARE = shareRead(origin);
  const [open, setOpen] = useState(true);
  if (fx === 'tray-couple' || fx === 'tray-vendor') {
    return (
      <main className="mx-auto grid max-w-md gap-3 p-4" data-lab-view={fx}>
        <p className="text-sn-md text-ink/70">Press ＋ to open the tray.</p>
        {fx === 'tray-couple' ? (
          <CoupleThreadToolsSheet eventId="lab-event" threadId={TRAY.couple} />
        ) : (
          <ThreadToolsSheet eventId="lab-event" threadId={TRAY.vendor} state={{ hasAgreement: false, askOpen: false, paymentsToConfirm: 0, guestCountChanges: 0 }} verified />
        )}
      </main>
    );
  }
  if (fx === 'send' || fx === 'send-anon') {
    // A7 · A8 through the chat's own Gown Maker (its head: ✕ · Gown Maker over the shop · Undo), opened on Review and send.
    return open ? (
      <GownChatMaker threadId="lab-sample-thread" shopName={SHOP} seed={OPEN} seedTab="send" seedAnon={fx === 'send-anon'} onClose={() => setOpen(false)} />
    ) : (
      <p className="p-4">Closed. Reload to open again.</p>
    );
  }
  if (fx === 'landing-ghost') return <VendorInviteLoading />;
  if (fx.startsWith('maker')) {
    const seed = fx === 'maker-failed' ? 'failed' : fx === 'maker-loading' ? 'loading' : OPEN;
    return open ? <GownChatMaker threadId="lab-sample-thread" shopName={SHOP} seed={seed} onClose={() => setOpen(false)} /> : <p className="p-4">Closed. Reload to open again.</p>;
  }
  if (fx.startsWith('share')) {
    const seed = fx === 'share-failed' ? 'failed' : fx === 'share-loading' ? 'loading' : fx === 'share-empty' ? { ...SHARE, looks: [] } : SHARE;
    const made =
      fx === 'share-making'
        ? ({ s: 'making' } as const)
        : fx === 'share-done' && qrSvg
          ? ({ s: 'ok', url: `${origin}/sample/invite?cat=attire&et=wedding&look=${LOOK_ID}`, svg: qrSvg, title: 'Sample look · A-line satin', line: 'Wedding · Shortlist' } as const)
          : undefined;
    return (
      <main className="p-4">
        <GownShareSheet open={open} onClose={() => setOpen(false)} onDesignLook={() => setOpen(false)} seed={seed} madeSeed={made} />
      </main>
    );
  }
  // C1 · C2 · C4 · C5 — through the page's own parts (`vendor-invite/[slug]/_components/gown-look-landing.tsx`,
  // `vendor/lock/[token]/_components/lock-code-done.tsx`), one state per picture.
  const shop = { name: SHOP, logoUrl: null, categoryLabel: 'Attire', city: 'Makati' };
  const landingLook = { id: LOOK_ID, name: 'Sample look · A-line satin', photoUrl: null, config: { sil: 'aline', fabric: 'satin' } };
  if (fx === 'landing-out') {
    return (
      <GownLookLanding shop={shop} look={landingLook} eventLabel="Wedding">
        <InviteStartPlan href="/onboarding/wedding" eventLabel="Wedding" loginHref="/login" />
      </GownLookLanding>
    );
  }
  if (fx === 'landing-in') {
    return (
      <GownLookLanding shop={shop} look={landingLook} eventLabel="Wedding">
        <InviteEventForm
          slug="sample-atelier"
          pickedCategory="attire"
          et="wedding"
          ci={null}
          lookId={LOOK_ID}
          events={[
            { id: 'lab-event-1', name: 'Sample wedding', primary: true, date: 'Sat, 17 Oct 2027' },
            { id: 'lab-event-2', name: 'Sample debut', primary: false, date: 'Date TBD' },
          ]}
          submitLabel="Add and open the chat"
          createHref="/dashboard/create-event"
        />
      </GownLookLanding>
    );
  }
  if (fx === 'landing-unread') return <InviteReadFailed lookShared retryHref="/sample-atelier/invite" />;
  if (fx === 'lock-used') return <LockCodeDone claimed shopName={SHOP} ownEventId={null} />;
  if (fx === 'look-unread' || fx === 'look-gone') {
    // Under the shop's shipped head: a look that could not be read, or is no longer shared (one state each).
    return (
      <main className="mx-auto grid max-w-lg gap-2 p-4">
        <GownShareLanding read={fx === 'look-unread' ? { status: 'unread' } : { status: 'none' }} shopName={SHOP} eventLabel="Wedding" />
      </main>
    );
  }
  return (
    <main className="mx-auto grid max-w-md gap-4 p-4" data-lab-view="wayin-cards">
      <GownInviteCard threadId="lab-sample-thread" viewer="couple" shopName={SHOP} stamp={`${SHOP} · 10:12`} />
      <GownInviteCard threadId="lab-sample-thread" viewer="vendor" shopName="Your shop" stamp="You · 10:12" />
      <GownDesignCard threadId="lab-sample-thread" messageId="m1" seed={design('couple')} stamp="You · sent from the Gown Maker · 10:24" />
      <GownDesignCard threadId="lab-sample-thread" messageId="m2" seed={design('vendor')} stamp="Sample bride · sent from the Gown Maker · 10:24" />
      <GownDesignCard threadId="lab-sample-thread" messageId="m3" seed="failed" />
      <GownLookCard threadId="lab-sample-thread" messageId="m4" seed={look('couple')} stamp={`${SHOP} · shared by QR · 10:02`} />
      <GownLookCard threadId="lab-sample-thread" messageId="m5" seed={look('vendor')} stamp="You · shared by QR · 10:02" />
    </main>
  );
}
