/**
 * 🎟 THE GUEST'S CLAIM STUBS — one shape, every state (owner 2026-12-07, "OK all" on the drawing
 * `qr_ticket_and_event_day_2026-12-07_fable.html`, frame B: "Each scanner type a supplier picks gives this same stub").
 *
 * A stub is one service the guest can claim from at this event: the service, the shop, ONE status, ONE line, and the
 * shared number the supplier's camera showed (`scanNumberLabel` — the same #0042 on both screens). Only the status
 * changes:
 *
 *   Once (souvenirs; "1 claim gives 2" food is Once too — owner, 7 Dec) .... To claim → Claimed #0089
 *   Ordered → Received (prints) ............................................. To claim → Being made → Ready → Received
 *   Unlimited · Group session · Roaming ...................................... Unlimited, counted ("Claimed 3 times")
 *     …with the supplier's moment in the couple's schedule (owner Q3) ...... Later → Open until 9:00 pm → Ends soon → Closed
 *
 * "Ends soon" is the last 15 minutes, said on the stub only — no new notice (owner Q5). When time is up the stub says
 * Closed; the scanner still counts, the supplier decides at the booth (owner Q4).
 *
 * PURE and client-safe: the server reads once (`lib/guest-claim-stubs.server.ts`) and builds the stubs here (`buildClaimStubs`), the phone asks
 * `claimStubView` again every minute so a timed stub turns on its own — with no signal too. Times arrive already
 * written on the venue's clock; this file never formats a date.
 */
import { SCAN_MODES_BUILT, guestNumberStateWords, scanNumberLabel, type ScanMode } from './supplier-scan';
import type { GuestScanNumber } from './supplier-scan.server';

/** One number this guest holds on a stub, newest first. `at` is already the venue's clock ("7:41 pm"). */
export type StubClaim = {
  number: number;
  state: 'ordered' | 'ready' | 'received';
  /** When it was scanned (or, once received, handed over) — on the venue's clock. */
  at: string;
};

/** The supplier's moment in the couple's schedule, as real instants plus its words on the venue's clock. */
export type StubWindow = { startMs: number | null; endMs: number; start: string | null; end: string };

export type ClaimStub = {
  /** The service (`vendor_coverages.id`), or `n<number>` for an old desk number with no service. */
  key: string;
  service: string;
  /** The service's tile (`resolveCoverageLabels().tileId`) — its drawn icon is `tileIcon(tile)`; null if unknown. */
  tile: string | null;
  shop: string | null;
  /** The scanner's mode; null when only an old claim is known. */
  mode: ScanMode | null;
  claims: StubClaim[];
  window: StubWindow | null;
};

/** ready lifts to the top in the accent; soon is the warn word; live (Open · Unlimited, counted) has the green dot;
 *  todo (To claim · Unlimited, not used yet) has the hollow dot; open (Being made · Later) is plain; done is dimmed, still showing its number. */
export type StubTone = 'ready' | 'soon' | 'live' | 'todo' | 'open' | 'done';

export type StubView = { badge: string; tone: StubTone; number: string | null; line: string };

/** "Ends soon": the last fifteen minutes (owner Q5, 7 Dec). */
export const STUB_ENDS_SOON_MS = 15 * 60_000;

const REPEATABLE: ReadonlySet<string> = new Set(['unlimited', 'group_session', 'roaming']);

function counted(claims: StubClaim[]): string {
  const latest = claims[0]!;
  return claims.length === 1 ? `Claimed once · ${latest.at}` : `Claimed ${claims.length} times · last ${latest.at}`;
}

/** The stub's status, number and line at `nowMs`. */
export function claimStubView(stub: ClaimStub, nowMs: number): StubView {
  const latest = stub.claims[0] ?? null;
  const number = latest ? scanNumberLabel(latest.number) : null;

  // Something made for this guest is waiting: it outranks everything else the stub could say.
  const ready = stub.claims.find((c) => c.state === 'ready');
  if (ready) return { badge: 'Ready', tone: 'ready', number: scanNumberLabel(ready.number), line: guestNumberStateWords('ready')! };
  const making = stub.claims.find((c) => c.state === 'ordered');
  if (making) return { badge: 'Being made', tone: 'open', number: scanNumberLabel(making.number), line: guestNumberStateWords('ordered')! };

  if (stub.mode && REPEATABLE.has(stub.mode)) {
    const w = stub.window;
    if (w) {
      if (nowMs >= w.endMs) return { badge: 'Closed', tone: 'done', number, line: `Closed · ended ${w.end}` };
      if (w.startMs != null && w.start && nowMs < w.startMs) return { badge: 'Later', tone: 'open', number, line: `Open ${w.start} to ${w.end}` };
      const left = w.endMs - nowMs;
      if (left <= STUB_ENDS_SOON_MS) {
        const min = Math.max(1, Math.ceil(left / 60_000));
        return { badge: 'Ends soon', tone: 'soon', number, line: `Ends in ${min} min` };
      }
      return { badge: 'Open', tone: 'live', number, line: `Open until ${w.end}` };
    }
    return latest
      ? { badge: 'Unlimited', tone: 'live', number, line: counted(stub.claims) }
      : { badge: 'Unlimited', tone: 'todo', number: null, line: 'Claim as often as you like.' };
  }

  if (!latest) return { badge: 'To claim', tone: 'todo', number: null, line: 'Show your QR at the booth.' };
  if (stub.mode === 'ordered_received') return { badge: 'Received', tone: 'done', number, line: `Received ${latest.at}` };
  return { badge: 'Claimed', tone: 'done', number, line: `Claimed ${latest.at}` };
}

const RANK: Record<StubTone, number> = { ready: 0, soon: 1, live: 2, todo: 2, open: 2, done: 3 };

/** Ready first, then what ends soon, then what is open, then what is done — each group in the order given. */
export function sortedStubViews(stubs: ClaimStub[], nowMs: number): { stub: ClaimStub; view: StubView }[] {
  return stubs
    .map((stub, i) => ({ stub, view: claimStubView(stub, nowMs), i }))
    .sort((a, b) => RANK[a.view.tone] - RANK[b.view.tone] || a.i - b.i)
    .map(({ stub, view }) => ({ stub, view }));
}

const MODES: ReadonlySet<string> = new Set(SCAN_MODES_BUILT);
const asMode = (m: string | null | undefined): ScanMode | null => (m && MODES.has(m) ? (m as ScanMode) : null);

/**
 * The stubs from what was read — pure, so the guard runs it on fixtures. One stub per service the guest can claim
 * from, in the services' order; a number on a service no longer listed (unbooked, scanner switched off) still shows
 * as its own stub, so a claim the guest holds never disappears.
 */
export function buildClaimStubs({
  services,
  numbers,
  clock,
}: {
  services: { key: string; service: string; tile: string | null; shop: string | null; mode: string; window: StubWindow | null }[];
  numbers: GuestScanNumber[];
  /** A real instant → the venue's clock ("7:41 pm"). */
  clock: (iso: string) => string;
}): ClaimStub[] {
  const claimOf = (n: GuestScanNumber): StubClaim => ({
    number: n.number,
    state: n.state,
    at: clock(n.state === 'received' && n.receivedAt ? n.receivedAt : n.at),
  });
  const byService = new Map<string, GuestScanNumber[]>();
  for (const n of numbers) {
    const key = n.coverageId ?? `n${n.number}`;
    byService.set(key, [...(byService.get(key) ?? []), n]);
  }
  const newestFirst = (list: GuestScanNumber[]) => [...list].sort((a, b) => b.at.localeCompare(a.at)).map(claimOf);
  const stubs: ClaimStub[] = services.map((s) => ({
    key: s.key,
    service: s.service,
    tile: s.tile,
    shop: s.shop,
    mode: asMode(s.mode),
    claims: newestFirst(byService.get(s.key) ?? []),
    window: s.window,
  }));
  const listed = new Set(services.map((s) => s.key));
  for (const [key, list] of byService) {
    if (listed.has(key)) continue;
    const first = list[0]!;
    stubs.push({ key, service: first.service, tile: null, shop: first.shop, mode: asMode(first.mode), claims: newestFirst(list), window: null });
  }
  return stubs;
}
