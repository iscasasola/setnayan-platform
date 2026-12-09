import { YourNumberCardView } from '@/app/[slug]/_components/your-number-card';
import { ArrivalActionRow } from '@/app/[slug]/_components/arrival-action';
import { StubStrip } from '@/app/[slug]/_components/claim-stub-ticket';
import { SupplierScanList } from '@/app/dashboard/[eventId]/guests/souvenirs/_components/supplier-scan-list';
import type { CoupleScanClaim } from '@/lib/supplier-scan.server';
import { STUB_YOUR_STUBS_ID, sortedStubViews, stubStrip, type ClaimStub, type StubWindow } from '@/lib/claim-stubs';
import { ScanLabPlay } from './scan-lab-play';
import '@/app/[slug]/_components/claim-stubs.css';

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
 *   🎫 THE TICKETS (drawing `claim_stub_tickets_2026-12-08_fable.html`, owner "Yes, all six" 8 Dec):
 *   ?side=guest&stubs=book      eleven stubs, three used: the ticket book with its "3 used" pile (frame D), under the
 *                               guest's own Live ticket with the stubs' strip (frame E). Press a stub: it opens big (F).
 *   ?side=guest&stubs=me        Me: the strip under the ticket picture (a stand-in box here), then Your stubs (frame E)
 *   ?side=guest&stubs=used      after the night: every stub used — "5 stubs · All used" on the ticket
 *   ?side=guest&stubs=tear      🎞 the tear, walked: "booth scans" presses hand the list a new copy (frame C)
 *   ✍ Four services carry the supplier's own one line (owner 2026-12-08); the rest have none and draw nothing for it.
 *   The shops' logos are sample marks; the coffee cart and the food cart have none (the service's icon stands in).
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
type StubBits = Omit<ClaimStub, 'claims' | 'window' | 'logo' | 'logoFrame' | 'stubLine'> & {
  claims?: ClaimStub['claims'];
  stubLine?: string | null;
  window?: StubWindow | null;
  logo?: string | null;
};
const stub = (s: StubBits): ClaimStub => ({ claims: [], window: null, logo: null, logoFrame: null, stubLine: null, ...s });

/** Sample shop logos (`public/demo/stub-logos/`): the stub wears a shop's own picture; two lab shops have none. */
const LOGO = Object.fromEntries(
  (['pabaon', 'prints', 'lumina', 'donuts', 'kraft', 'ikot', 'sorbetes', 'hapag'] as const).map((k) => [k, `/demo/stub-logos/${k}.svg`]),
) as Record<'pabaon' | 'prints' | 'lumina' | 'donuts' | 'kraft' | 'ikot' | 'sorbetes' | 'hapag', string>;

const SOUVENIR = { key: 'souvenir', service: 'Souvenir / Giveaways', tile: 'souvenir_giveaways', shop: 'Pabaon PH', mode: 'once', logo: LOGO.pabaon, stubLine: 'One jar of ube jam each' } as const;
const PRINTS = { key: 'prints', service: 'Photo prints', tile: 'printing', shop: 'Print Hause', mode: 'ordered_received', logo: LOGO.prints, stubLine: 'Two 4R prints in 10 min' } as const;
const DONUTS = { key: 'donuts', service: 'Donut wall', tile: 'dessert', shop: 'Dough Day', mode: 'unlimited', logo: LOGO.donuts, stubLine: 'Glazed, ube or choco' } as const;
const BOOTH = { key: 'booth', service: 'Photo booth', tile: 'photo_booth', shop: 'Lumina Studio', mode: 'unlimited', logo: LOGO.lumina } as const;
const FOOD = { key: 'food', service: 'Food cart', tile: 'food_cart', shop: 'Sample Kitchen', mode: 'once' } as const;
const COFFEE = { key: 'coffee', service: 'Coffee cart', tile: 'coffee_espresso', shop: 'Kape Kariton', mode: 'unlimited' } as const;
const KIT = { key: 'kit', service: 'Welcome kit', tile: 'souvenir_giveaways', shop: 'Kraft & Co.', mode: 'once', logo: LOGO.kraft } as const;
const CARICATURE = { key: 'caricature', service: 'Caricature', tile: 'caricature_calligraphy_painting', shop: 'Guhit Studio', mode: 'ordered_received' } as const;
const V360 = { key: 'v360', service: '360 video booth', tile: 'photo_booth', shop: 'Ikot 360', mode: 'unlimited', logo: LOGO.ikot, stubLine: 'Slow-mo spins to keep' } as const;
const ICECREAM = { key: 'icecream', service: 'Ice cream cart', tile: 'dessert', shop: 'Sorbetes ni Mang Ben', mode: 'unlimited', logo: LOGO.sorbetes } as const;
const STRIP = { key: 'strip', service: 'Photo strip', tile: 'printing', shop: 'Lumina Studio', mode: 'ordered_received', logo: LOGO.lumina } as const;
const GRAZING = { key: 'grazing', service: 'Grazing table', tile: 'catering', shop: 'Hapag Co.', mode: 'unlimited', logo: LOGO.hapag } as const;

/** Frame D: the same eleven stubs — eight still in use, three used. */
const BOOK = (): ClaimStub[] => [
  stub({ ...PRINTS, claims: [{ number: 43, state: 'ready', at: '7:52 pm' }] }),
  stub({ ...BOOTH, claims: [{ number: 44, state: 'received', at: '8:02 pm' }, { number: 31, state: 'received', at: '7:40 pm' }], window: win(-120, 12, '6:30 pm', '8:42 pm') }),
  stub({ ...SOUVENIR }),
  stub({ ...CARICATURE, claims: [{ number: 42, state: 'ordered', at: '7:41 pm' }] }),
  stub({
    ...DONUTS,
    claims: [
      { number: 131, state: 'received', at: '8:12 pm' },
      { number: 97, state: 'received', at: '8:02 pm' },
      { number: 54, state: 'received', at: '7:40 pm' },
    ],
  }),
  stub({ ...COFFEE }),
  stub({ ...V360, window: win(30, 150, '9:00 pm', '11:00 pm') }),
  stub({ ...ICECREAM, window: win(-60, 60, '7:00 pm', '9:00 pm') }),
  stub({ ...KIT, claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }),
  stub({ ...STRIP, claims: [{ number: 41, state: 'received', at: '8:20 pm' }] }),
  stub({ ...GRAZING, claims: [{ number: 40, state: 'received', at: '7:10 pm' }], window: win(-150, -30, '6:00 pm', '8:00 pm') }),
];
/** After the night: every stub used. */
const USED = (): ClaimStub[] => [
  stub({ ...KIT, claims: [{ number: 89, state: 'received', at: '6:05 pm' }] }),
  stub({ ...STRIP, claims: [{ number: 41, state: 'received', at: '8:20 pm' }] }),
  stub({ ...GRAZING, claims: [{ number: 40, state: 'received', at: '7:10 pm' }], window: win(-150, -30, '6:00 pm', '8:00 pm') }),
  stub({ ...SOUVENIR, claims: [{ number: 88, state: 'received', at: '6:10 pm' }] }),
  stub({ ...DONUTS, claims: [{ number: 54, state: 'received', at: '7:40 pm' }], window: win(-200, -10, '6:00 pm', '9:00 pm') }),
];
/** The tear, walked: one of each way a stub is used. */
const TEAR = (): ClaimStub[] => [stub(SOUVENIR), stub(PRINTS), stub(DONUTS), stub(COFFEE)];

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
  stub({ ...COFFEE }),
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
  const EVENT_LINE = 'Ana & Miguel · Today';
  const SHOW = '#lab-qr';
  const day = (
    <p className="text-center text-sn-sm uppercase tracking-[0.16em] text-ink/55">Ana &amp; Miguel · Today</p>
  );
  if (q.stubs === 'tear') {
    return (
      <main className="mx-auto min-h-screen w-full max-w-md bg-paper px-4 py-8 text-ink" data-lab="supplier-scan-guest">
        {day}
        <div className="mt-8">
          <ScanLabPlay initial={TEAR()} showHref={SHOW} eventLine={EVENT_LINE} />
        </div>
      </main>
    );
  }
  if (q.stubs === 'book' || q.stubs === 'used' || q.stubs === 'me') {
    const list = q.stubs === 'used' ? USED() : BOOK();
    const strip = stubStrip(sortedStubViews(list, Date.now()));
    return (
      <main className="mx-auto min-h-screen w-full max-w-md bg-paper px-4 py-8 text-ink" data-lab="supplier-scan-guest">
        {day}
        {q.stubs === 'me' ? (
          <section className="mt-6" aria-label="Your Digital ticket">
            {/* Stand-in for the ticket picture (the one PNG "Save my ticket" keeps — unchanged, owner answer 4). */}
            <div data-lab-stand-in="ticket-picture" className="mx-auto flex aspect-[3/4] w-[min(300px,100%)] flex-col items-center justify-center gap-2 bg-ink/5 text-center">
              <span className="text-sn-2xs uppercase tracking-[0.22em] text-ink/65">Ana &amp; Miguel</span>
              <span className="font-pahina text-sn-3xl text-ink">Digital ticket</span>
              <span className="text-sn-sm text-ink/65">(the ticket picture)</span>
            </div>
            {strip ? (
              <div className="st-vt">
                <StubStrip strip={strip} href={`#${STUB_YOUR_STUBS_ID}`} alone />
              </div>
            ) : null}
          </section>
        ) : (
          <ArrivalActionRow
            action={{ kind: 'day-of', label: 'Show my QR', href: SHOW, note: null }}
            strip={{ name: 'Ana Reyes', table: 'Table 7', tableUnreadable: false, extraSeats: 1 }}
            stubs={strip ? { strip, href: `#${STUB_YOUR_STUBS_ID}` } : null}
          />
        )}
        <section className="mt-6 text-center" aria-label="Now">
          <span className="block text-sn-sm uppercase tracking-[0.16em] text-ink/55">Now</span>
          <span className="block font-pahina text-2xl text-ink">{q.stubs === 'used' ? 'Thank you for coming' : 'First dance'}</span>
          <span className="block text-sn-md text-ink/60">{q.stubs === 'used' ? 'The night has ended' : 'The garden · 8:00 pm'}</span>
        </section>
        <YourNumberCardView stubs={list} nowMs={Date.now()} eventId="lab" showHref={SHOW} eventLine={EVENT_LINE} className="mt-8" />
        <p id="lab-qr" className="mt-10 text-center text-sn-sm text-ink/55" data-lab-stand-in="show-my-qr">
          (Show my QR lands here — the guest&rsquo;s one code)
        </p>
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
        showHref={SHOW}
        eventLine={EVENT_LINE}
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
