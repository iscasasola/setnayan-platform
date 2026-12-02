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
 *   fx=landing · landing-ghost                 C1/C2's design block, its couldn't-read and gone lines · C3
 */
import { useState } from 'react';
import { CoupleThreadToolsSheet, ThreadToolsSheet } from '@/app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet';
import { rememberGownTile } from '@/app/_components/gown-maker/gown-plus';
import { GownDesigner } from '@/app/_components/gown-maker/gown-designer';
import VendorInviteLoading from '@/app/vendor-invite/[slug]/loading';
import { GownChatMaker } from '@/app/_components/gown-maker/gown-chat-maker';
import type { GownDesignRead, GownLookRead, GownOpenRead, GownShareRead } from '@/app/_components/gown-maker/gown-actions';
import { GownInviteCard } from '@/app/_components/chat/cards/gown-invite-card';
import { GownDesignCard, GownLookCard } from '@/app/_components/chat/cards/gown-design-card';
import { GownShareSheet } from '@/app/vendor-dashboard/shop/_components/gown-share-sheet';
import { GownShareLanding } from '@/app/_components/gown-maker/gown-share-landing';
import { GOWN_STOCK_FABRICS, startingGownBody, startingGownConfig } from '@/lib/gown-config';

const SHOP = 'Sample Atelier';
const LOOK_ID = '00000000-0000-4000-8000-000000000001';

const OPEN: GownOpenRead = {
  ok: true,
  op: 'open',
  shopName: SHOP,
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

const SHARE_URL = 'http://localhost:3000/sample/invite?cat=attire&et=wedding&look=' + LOOK_ID;

const SHARE: GownShareRead = {
  ok: true,
  op: 'share',
  shopName: SHOP,
  looks: [
    { id: LOOK_ID, name: 'Sample look · A-line satin' },
    { id: '00000000-0000-4000-8000-000000000003', name: 'Sample look · ball gown, mikado' },
  ],
  eventTypes: [
    { key: 'wedding', label: 'Wedding' },
    { key: 'debut', label: 'Debut' },
  ],
  inviteUrl: 'http://localhost:3000/sample/invite?cat=attire',
  param: 'look',
};

const TRAY = { couple: 'lab-gown-tray-couple', vendor: 'lab-gown-tray-vendor' } as const;
// The ＋ asks `op:'status'` once per chat; the lab answers it here (the shop's Attire Maker is on).
rememberGownTile(TRAY.couple, 'couple');
rememberGownTile(TRAY.vendor, 'vendor');

export function WayInLab({ fx, qrSvg = null }: { fx: string; qrSvg?: string | null }) {
  const [open, setOpen] = useState(true);
  if (fx === 'tray-couple' || fx === 'tray-vendor') {
    return (
      <main className="mx-auto grid max-w-md gap-3 p-4" data-lab-view={fx}>
        <p className="text-sn-13 text-ink/70">Press ＋ to open the tray.</p>
        {fx === 'tray-couple' ? (
          <CoupleThreadToolsSheet eventId="lab-event" threadId={TRAY.couple} />
        ) : (
          <ThreadToolsSheet eventId="lab-event" threadId={TRAY.vendor} state={{ hasAgreement: false, askOpen: false, paymentsToConfirm: 0, guestCountChanges: 0 }} verified />
        )}
      </main>
    );
  }
  if (fx === 'send' || fx === 'send-anon') {
    return (
      <main className="mx-auto max-w-[1200px] p-4" data-lab-view={fx}>
        <GownDesigner
          seed={{ config: startingGownConfig(), body: startingGownBody() }}
          fabrics={GOWN_STOCK_FABRICS.map((f) => ({ id: f.id, label: f.label }))}
          start="send"
          shopName={SHOP}
          send={{ threadId: 'lab-sample-thread', shopName: SHOP, onSent: () => setOpen(false), anon: fx === 'send-anon' }}
        />
      </main>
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
          ? ({ s: 'ok', url: SHARE_URL, svg: qrSvg, title: 'Sample look · A-line satin', line: 'Wedding · Shortlist' } as const)
          : undefined;
    return (
      <main className="p-4">
        <GownShareSheet open={open} onClose={() => setOpen(false)} onDesignLook={() => setOpen(false)} seed={seed} madeSeed={made} />
      </main>
    );
  }
  if (fx === 'landing') {
    return (
      <main className="mx-auto grid max-w-lg gap-2 p-4">
        <GownShareLanding read={{ status: 'ok', data: { id: LOOK_ID, name: 'Sample look · A-line satin', photoKey: null, config: {}, by: null } }} shopName={SHOP} eventLabel="Wedding" />
        <GownShareLanding read={{ status: 'unread' }} shopName={SHOP} eventLabel="Wedding" />
        <GownShareLanding read={{ status: 'none' }} shopName={SHOP} eventLabel="Wedding" />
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
