'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { tileIcon } from '@/lib/taxonomy-icons';
import { logoFrameStyle } from '@/lib/open-shop-logo';
import { formatCount } from '@/lib/format-number';
import { isPassStub, type ClaimStub, type StubRow, type StubTone, type StubView } from '@/lib/claim-stubs';

/**
 * 🎟 THE CLAIM STUB, DRAWN AS A TICKET (owner 2026-12-08; approved drawing `claim_stub_tickets_2026-12-08_fable.html`,
 * frames A, B, E and F; owner "Yes, all six", 8 Dec). Words, order, torn and count are `lib/claim-stubs.ts`; this only
 * draws them. The shape and motion are `claim-stubs.css` (house tokens only), loaded once for the guest tree by
 * `[slug]/layout.tsx` (and by the dev lab) — not here, so a test can render these pieces without a stylesheet.
 *
 *   StubTicket       the slim stub in the ticket book: the supplier's part (logo · service · the supplier's own line
 *                    when they wrote one · shop · one line), the
 *                    tear line, the guest's end (status · number). Pressable: it opens big (owner answer 1).
 *   StubTicketTall   the same stub opened, as the tall ticket, in the Hub's sheet: logo and number large.
 *   StubStrip        the tear-off strip on the guest's OWN ticket (Live and Me): count, "1 ready now", the logos.
 *
 * The logo is the shop's own (`vendor_profiles.logo_url`, its saved crop); none on file, or a picture that will not
 * load, draws the service's own icon in the same round slot (owner answer 5) — the way `TicketPicture` swaps in its
 * fallback on the image's error.
 */

/** The status word's colour, the line's, and a pass's stamp — by the stub's tone (the list's words, unchanged). */
export const STUB_TONE: Record<StubTone, { badge: string; dot: string; line: string; stamp: string }> = {
  ready: { badge: 'text-terracotta-700', dot: 'bg-current', line: 'font-semibold text-terracotta-700', stamp: 'text-terracotta-700' },
  soon: { badge: 'text-warn-800', dot: 'bg-current', line: 'font-semibold text-warn-800', stamp: 'text-warn-800' },
  live: { badge: 'text-success-700', dot: 'bg-current', line: 'text-ink/65', stamp: 'text-success-700' },
  todo: { badge: 'text-ink', dot: 'ring-2 ring-inset ring-current', line: 'text-ink/65', stamp: 'text-ink/65' },
  open: { badge: 'text-ink/65', dot: 'bg-current', line: 'text-ink/65', stamp: 'text-ink/65' },
  done: { badge: 'text-ink/65', dot: 'bg-current', line: 'text-ink/65', stamp: 'text-ink/65' },
};

/** The ticket's state classes: torn · a pass · Ready's paper · used (dimmed). */
export function stubClass(stub: ClaimStub, view: StubView): string {
  return [
    view.torn ? 'st-torn' : '',
    isPassStub(stub) ? 'st-pass' : '',
    view.tone === 'ready' ? 'st-ready' : '',
    view.tone === 'done' ? 'st-done' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** The round logo slot: the shop's logo with its crop, or the service's icon. */
export function StubLogo({ stub, className = '' }: { stub: ClaimStub; className?: string }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A picture that failed before the page woke up fired its error to nobody: ask it once.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0 && el.currentSrc) setBroken(true);
  }, [stub.logo]);
  if (stub.logo && !broken) {
    return (
      <span aria-hidden className={`st-lg ${className}`} data-stub-logo="">
        {/* eslint-disable-next-line @next/next/no-img-element -- a shop logo's display URL, as VendorAvatar draws it */}
        <img ref={img} src={stub.logo} alt="" loading="lazy" decoding="async" style={logoFrameStyle(stub.logoFrame)} onError={() => setBroken(true)} />
      </span>
    );
  }
  const Icon = tileIcon(stub.tile ?? '');
  return (
    <span aria-hidden className={`st-lg st-lg-none ${className}`} data-stub-logo="icon">
      <Icon strokeWidth={1.75} />
    </span>
  );
}

function Badge({ view }: { view: StubView }) {
  const t = STUB_TONE[view.tone];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-sn-sm font-bold ${t.badge}`} data-stub-badge="">
      <i aria-hidden className={`h-2 w-2 flex-none rounded-full ${t.dot}`} />
      {view.badge}
    </span>
  );
}

/** A pass's small number and its count stamp ("×3"); nothing before its first scan. */
function PassCount({ view, big = false }: { view: StubView; big?: boolean }) {
  if (view.count === 0) return null;
  return (
    <span className="flex items-center gap-1">
      {view.number ? (
        <span data-stub-number="" className={`font-pahina tabular-nums leading-none text-ink/65 ${big ? 'text-sn-base' : 'text-sn-md'}`}>
          {view.number}
        </span>
      ) : null}
      <span data-stub-stamp="" aria-label={`Claimed ${formatCount(view.count)} ${view.count === 1 ? 'time' : 'times'}`} className={`st-stamp text-sn-xs font-extrabold ${STUB_TONE[view.tone].stamp}`}>
        ×{formatCount(view.count)}
      </span>
    </span>
  );
}

/**
 * ✍ The supplier's own one line, directly under the service name (owner 2026-12-08). Smaller, secondary, ONE line that
 * never wraps (a wide letter past the cap ends in "…", never a second line). No line → nothing at all: no gap, no
 * placeholder.
 */
export function StubLine({ stub, big = false }: { stub: Pick<ClaimStub, 'stubLine'>; big?: boolean }) {
  if (!stub.stubLine) return null;
  return (
    <span className={`block min-w-0 max-w-full truncate text-ink/65 ${big ? 'text-sn-base' : 'text-sn-sm'}`} data-stub-line="">
      {stub.stubLine}
    </span>
  );
}

/** The slim stub in the book. `onOpen` opens it big; the press is the whole ticket. */
export function StubTicket({ stub, view, onOpen }: { stub: ClaimStub; view: StubView; onOpen: () => void }) {
  const t = STUB_TONE[view.tone];
  const pass = isPassStub(stub);
  const done = view.tone === 'done';
  return (
    <li className={`st-tk ${stubClass(stub, view)}`} data-claim-stub={view.tone} data-stub-key={stub.key} data-stub-torn={view.torn ? '' : undefined}>
      <button type="button" className="st-tk-press" aria-haspopup="dialog" onClick={onOpen} data-stub-open="">
        <span className="st-tk-body" data-stub-body="">
          <StubLogo stub={stub} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={`text-sn-lg font-bold leading-tight ${done ? 'text-ink/65' : 'text-ink'}`}>{stub.service}</span>
            <StubLine stub={stub} />
            {stub.shop ? <span className="text-sn-sm text-ink/65">{stub.shop}</span> : null}
            <span className={`mt-px text-sn-md ${t.line}`}>{view.line}</span>
          </span>
        </span>
        <span className="st-tk-end" data-stub-end="">
          <Badge view={view} />
          {pass ? (
            <PassCount view={view} />
          ) : view.number ? (
            <span data-stub-number="" className={`font-pahina text-sn-3xl font-medium leading-none tabular-nums ${done ? 'text-ink/65' : 'text-ink'}`}>
              {view.number}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** The opened stub's times: when it was ordered, or every time a pass was used (from the stub's own claims). */
export function stubTimes(stub: ClaimStub, view: StubView): string | null {
  if (isPassStub(stub)) return view.count > 1 ? stub.claims.map((c) => c.at).join(' · ') : null;
  const order = stub.claims.find((c) => c.state === 'ordered' || c.state === 'ready');
  return order ? `Ordered ${order.at}` : null;
}

/** The stub opened (frame F): the tall ticket — the logo large, the number large, to hold up at the booth. */
export function StubTicketTall({
  stub,
  view,
  eventLine,
  headingId,
}: {
  stub: ClaimStub;
  view: StubView;
  /** The event's own line over the logo ("Ana & Miguel"), or null. */
  eventLine: string | null;
  headingId: string;
}) {
  const t = STUB_TONE[view.tone];
  const pass = isPassStub(stub);
  const times = stubTimes(stub, view);
  return (
    <div className={`st-bt ${stubClass(stub, view)}`} data-stub-tall={view.tone} data-stub-key={stub.key}>
      <div className="st-bt-body" data-stub-body="">
        {eventLine ? <span className="text-sn-2xs uppercase tracking-[0.2em] text-ink/65">{eventLine}</span> : null}
        <StubLogo stub={stub} />
        {stub.shop ? <span className="text-sn-md text-ink/65">{stub.shop}</span> : null}
        <h2 id={headingId} className={`font-pahina text-sn-3xl font-medium leading-tight ${view.tone === 'done' ? 'text-ink/65' : 'text-ink'}`}>
          {stub.service}
        </h2>
        <StubLine stub={stub} big />
        <span className={`mt-1.5 text-sn-base ${t.line}`}>{view.line}</span>
        {times ? <span className="mt-2 text-sn-sm tabular-nums text-ink/65">{times}</span> : null}
      </div>
      <div className="st-bt-stub" data-stub-end="">
        <span className="flex flex-col items-start leading-none">
          <small className="mb-1 text-sn-2xs uppercase tracking-[0.2em] text-ink/65">{view.number ? 'No.' : 'Your number'}</small>
          {view.number ? (
            <span data-stub-number="" className={`st-bt-num font-pahina font-medium tabular-nums ${view.tone === 'done' ? 'text-ink/65' : 'text-ink'}`}>
              {view.number}
            </span>
          ) : (
            <span className="text-sn-base font-semibold text-ink/65">Given at the booth</span>
          )}
        </span>
        <span className="flex items-center gap-2">
          <Badge view={view} />
          {pass && view.count > 0 ? (
            <span data-stub-stamp="" aria-label={`Claimed ${formatCount(view.count)} ${view.count === 1 ? 'time' : 'times'}`} className={`st-stamp text-sn-sm font-extrabold ${t.stamp}`}>
              ×{formatCount(view.count)}
            </span>
          ) : null}
        </span>
      </div>
    </div>
  );
}

/**
 * 🎫 THE TEAR-OFF STRIP on the guest's own ticket (frame E): "11 stubs · 1 ready now", up to five logos (the Ready one
 * ringed, a used one torn and dim), "+6", ›. A press jumps to Your stubs. `alone` hangs it under Me's ticket picture.
 */
export function StubStrip({
  strip,
  href,
  alone = false,
  inTicket = false,
}: {
  strip: { words: string; note: string | null; ready: boolean; logos: StubRow[]; more: number };
  href: string;
  alone?: boolean;
  /** Under the day ticket's own tear line (arrival-action.tsx): the ticket's frame holds it, so it draws no box. */
  inTicket?: boolean;
}) {
  return (
    <Link href={href} className={['st-vt-strip', alone ? 'st-alone' : null, inTicket ? 'st-strip-bare' : null].filter(Boolean).join(' ')} data-stub-strip="" aria-label={`Your stubs: ${strip.words}${strip.note ? `, ${strip.note}` : ''}`}>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <b className="text-sn-base text-ink">{strip.words}</b>
        {strip.note ? <span className={`text-sn-sm ${strip.ready ? 'font-bold text-terracotta-700' : 'text-ink/65'}`}>{strip.note}</span> : null}
      </span>
      <span className="st-logos" aria-hidden>
        {strip.logos.map(({ stub, view }) => (
          <StubLogo key={stub.key} stub={stub} className={view.tone === 'ready' ? 'st-lg-ready' : view.tone === 'done' ? 'st-lg-used' : ''} />
        ))}
        {strip.more > 0 ? <span className="ml-1.5 text-sn-sm font-bold tabular-nums text-ink/65">+{formatCount(strip.more)}</span> : null}
      </span>
      <ChevronRight aria-hidden className="h-4 w-4 flex-none text-ink/65" />
    </Link>
  );
}
