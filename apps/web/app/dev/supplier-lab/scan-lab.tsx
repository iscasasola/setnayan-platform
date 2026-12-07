import { YourNumberCardView } from '@/app/[slug]/_components/your-number-card';
import { SupplierScanList } from '@/app/dashboard/[eventId]/guests/souvenirs/_components/supplier-scan-list';
import type { CoupleScanClaim } from '@/lib/supplier-scan.server';
import type { ClaimStub, StubWindow } from '@/lib/claim-stubs';

/**
 * /dev/supplier-lab?s=scan-guest | scan-couple — 🎟 the guest's CLAIM STUBS and the couple's scan list on fixture data
 * (approved drawings `qr_ticket_and_event_day_2026-12-07_fable.html` frame B, and `supplier_scan_2026-10-03_fable.html`
 * frame E). DEV-ONLY (the lab page 404s in production). It draws the REAL pieces — the guest's `YourNumberCardView`
 * and the couple's `SupplierScanList` — over lab data; nothing is read or written. The timed stubs
 * sit around the real clock (the list keeps the phone's clock), so each lands on its state. The supplier's side is
 * `/dev/supplier-lab?s=event-hub&view=scanner&scan=on` and `/dev/supplier-lab?s=services`.
 *
 *   (side = guest for s=scan-guest, couple for s=scan-couple)
 *   ?side=guest            mid-evening: Ready prints, a booth ending soon, donuts counted, a souvenir claimed, To claim
 *   ?side=guest&stubs=all  every state of the stub (frame B), one each
 *   ?side=guest&stubs=arrival   on arrival: nothing claimed yet, every stub "To claim"
 *   ?side=guest&stubs=unread    the read failed: "Couldn't read your stubs" + Try again
 *   ?side=guest&state=ordered|ready   Ordered → Received: "Being prepared" · "Ready — claim it now" + the guest's notice
 *   ?s=scan-guest&review=1 ⭐ slice 5 — "How was the Photo booth?" under the stubs (nothing is sent from the lab).
 *                          Where the review lands — the shop page's one "From guests" group — is /dev/review-lab?s=shop.
 *   ?side=couple           the couple's souvenir table › Suppliers' scans, with names
 *   ?side=couple&state=empty|unread
 */
const MIN = 60_000;
/** A window around the lab's NOW (the stub list keeps the phone's real clock, as on a saved page), with sample words. */
const win = (startMin: number, endMin: number, start: string, end: string): StubWindow => ({
  startMs: Date.now() + startMin * MIN,
  endMs: Date.now() + endMin * MIN,
  start,
  end,
});
type StubBits = Omit<ClaimStub, 'claims' | 'window'> & { claims?: ClaimStub['claims']; window?: StubWindow | null };
const stub = (s: StubBits): ClaimStub => ({ claims: [], window: null, ...s });

const SOUVENIR = { key: 'souvenir', service: 'Souvenir / Giveaways', tile: 'souvenir_giveaways', shop: 'Pabaon PH', mode: 'once' } as const;
const PRINTS = { key: 'prints', service: 'Photo prints', tile: 'prints', shop: 'Lumina Studio', mode: 'ordered_received' } as const;
const DONUTS = { key: 'donuts', service: 'Donut wall', tile: 'dessert', shop: 'Sample Donuts', mode: 'unlimited' } as const;
const BOOTH = { key: 'booth', service: 'Photo booth', tile: 'photo_booth', shop: 'Lumina Studio', mode: 'unlimited' } as const;
const FOOD = { key: 'food', service: 'Food cart', tile: 'food_cart', shop: 'Sample Kitchen', mode: 'once' } as const;

/** Mid-evening (the default). */
const EVENING = (): ClaimStub[] => [
  stub({ ...SOUVENIR, claims: [{ number: 88, state: 'received', at: '6:05 pm' }] }),
  stub({ ...PRINTS, claims: [{ number: 42, state: 'ready', at: '7:41 pm' }] }),
  stub({ ...BOOTH, claims: [{ number: 42, state: 'received', at: '7:41 pm' }], window: win(-120, 12, '6:30 pm', '8:42 pm') }),
  stub({
    ...DONUTS,
    claims: [
      { number: 131, state: 'received', at: '8:12 pm' },
      { number: 97, state: 'received', at: '7:20 pm' },
      { number: 54, state: 'received', at: '6:48 pm' },
    ],
  }),
  stub({ ...FOOD }),
];
/** Every state, one each (frame B). */
const ALL = (): ClaimStub[] => [
  stub({ ...SOUVENIR }),
  stub({ ...SOUVENIR, key: 'souvenir-claimed', claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }),
  stub({ ...PRINTS, key: 'prints-made', claims: [{ number: 42, state: 'ordered', at: '7:41 pm' }] }),
  stub({ ...PRINTS, key: 'prints-ready', claims: [{ number: 43, state: 'ready', at: '7:50 pm' }] }),
  stub({ ...PRINTS, key: 'prints-received', claims: [{ number: 41, state: 'received', at: '8:20 pm' }] }),
  stub({ ...DONUTS }),
  stub({ ...DONUTS, key: 'donuts-counted', claims: [{ number: 131, state: 'received', at: '8:12 pm' }, { number: 97, state: 'received', at: '7:20 pm' }, { number: 54, state: 'received', at: '6:48 pm' }] }),
  stub({ ...BOOTH, key: 'booth-later', window: win(30, 150, '9:00 pm', '11:00 pm') }),
  stub({ ...BOOTH, key: 'booth-open', window: win(-60, 30, '7:30 pm', '9:00 pm') }),
  stub({ ...BOOTH, key: 'booth-soon', claims: [{ number: 44, state: 'received', at: '8:02 pm' }], window: win(-120, 12, '6:30 pm', '8:42 pm') }),
  stub({ ...BOOTH, key: 'booth-closed', claims: [{ number: 40, state: 'received', at: '7:10 pm' }], window: win(-150, -30, '6:00 pm', '8:00 pm') }),
];

const CLAIMS: CoupleScanClaim[] = [
  { state: 'ready', number: 44, guestName: 'Bea Cruz', service: 'Photo booth prints', shop: 'Lumina Studio', method: 'supplier_qr', at: '2026-12-18T12:10:00Z' },
  { state: 'received', number: 43, guestName: 'Paolo Reyes', service: 'Photo booth', shop: 'Lumina Studio', method: 'supplier_qr', at: '2026-12-18T12:05:00Z' },
  { state: 'received', number: 42, guestName: 'Ana Reyes', service: 'Photo booth', shop: 'Lumina Studio', method: 'supplier_nfc', at: '2026-12-18T11:41:00Z' },
  { state: 'received', number: 88, guestName: 'Ana Reyes', service: 'Souvenir / Giveaways', shop: 'Pabaon PH', method: 'supplier_qr', at: '2026-12-18T10:05:00Z' },
  { state: 'received', number: 41, guestName: 'Lito Santos', service: 'Photo booth', shop: 'Lumina Studio', method: 'supplier_qr', at: '2026-12-18T11:36:00Z' },
];

export function ScanLab(q: { side?: string; stubs?: string; state?: string; review?: string }) {
  if (q.side === 'couple') {
    const claims = q.state === 'unread' ? null : q.state === 'empty' ? [] : CLAIMS;
    return (
      <main className="mx-auto min-h-screen w-full max-w-2xl bg-paper px-4 py-6 text-ink" data-lab="supplier-scan-couple">
        <h1 className="text-2xl font-semibold tracking-tight">Souvenir table</h1>
        <p className="mt-1 text-sm text-ink/60">The desk (scan · search · Mark) draws here — it reads the guest list itself.</p>
        <SupplierScanList claims={claims} />
      </main>
    );
  }
  return (
    <main className="mx-auto min-h-screen w-full max-w-md bg-paper px-4 py-8 text-ink" data-lab="supplier-scan-guest">
      <p className="text-center text-sn-sm uppercase tracking-[0.16em] text-ink/55">Ana &amp; Miguel · Today</p>
      <section className="mt-6 text-center" aria-label="Now">
        <span className="block text-sn-sm uppercase tracking-[0.16em] text-ink/55">Now</span>
        <span className="block font-pahina text-2xl text-ink">First dance</span>
        <span className="block text-sn-md text-ink/60">The garden · 8:00 pm</span>
      </section>
      <YourNumberCardView
        stubs={
          q.stubs === 'unread'
            ? null
            : q.stubs === 'all'
              ? ALL()
              : q.stubs === 'arrival'
                ? [stub(SOUVENIR), stub(PRINTS), stub({ ...BOOTH, window: win(-60, 150, '7:30 pm', '11:00 pm') }), stub(DONUTS), stub(FOOD)]
                : q.state === 'ordered' || q.state === 'ready'
                  ? [stub({ ...PRINTS, claims: [{ number: 42, state: q.state, at: '7:41 pm' }] })]
                  : EVENING()
        }
        nowMs={Date.now()}
        asks={
          q.review === '1'
            ? [
                {
                  vendorProfileId: '00000000-0000-4000-8000-000000000001',
                  service: 'Photo booth',
                  shop: 'Lumina Studio',
                  names: { name: 'Ana R.', initials: 'A. R.' },
                },
              ]
            : []
        }
        eventId="lab"
        className="mt-8"
      />
      {q.state === 'ready' ? (
        <p className="mt-6 border-y border-ink/15 px-4 py-3 text-center text-sn-base text-ink" data-lab-stand-in="announcement">
          #0042 is ready — claim it at Photo booth prints (Lumina Studio).
          <span className="block text-sn-sm text-ink/55">(the Event Hub&rsquo;s announcement card, as this guest sees it)</span>
        </p>
      ) : null}
    </main>
  );
}
