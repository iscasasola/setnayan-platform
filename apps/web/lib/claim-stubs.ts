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
import { SCAN_MODES_BUILT, guestNumberStateWords, scanNumberLabel, stubLineOf, type ScanMode } from './supplier-scan';
import type { GuestScanNumber } from './supplier-scan.server';
import type { LogoFrame } from './open-shop-logo';
import { formatCount } from './format-number';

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
  /**
   * ✍ The supplier's own one line for this service, shown under the service name (owner 2026-12-08: "add the
   * supplier's one line under the service name"). `supplier_scan_settings.stub_line` — one row per service, the stub's
   * own grain — read on the same list (`event_claim_stub_services`). Trimmed; null = the supplier wrote none, and the
   * stub then draws nothing in its place (no gap, no placeholder).
   */
  stubLine: string | null;
  /** The service's tile (`resolveCoverageLabels().tileId`) — its drawn icon is `tileIcon(tile)`; null if unknown. */
  tile: string | null;
  shop: string | null;
  /**
   * 🎫 The shop's own logo (`vendor_profiles.logo_url`), already a display URL — the stub's one brand colour (tickets
   * drawing 2026-12-08, owner answer 5: no logo → the service's own icon, `tileIcon(tile)`; answer 6: the shop logo
   * only, never a picture picked for the stub). Null = none on file, or it could not be read: the icon stands in.
   */
  logo: string | null;
  /** The logo's saved crop (`readLogoFrame`): the same framing as every other place the logo shows. */
  logoFrame: LogoFrame | null;
  /** The scanner's mode; null when only an old claim is known. */
  mode: ScanMode | null;
  claims: StubClaim[];
  window: StubWindow | null;
};

/** ready lifts to the top in the accent; soon is the warn word; live (Open · Unlimited, counted) has the green dot;
 *  todo (To claim · Unlimited, not used yet) has the hollow dot; open (Being made · Later) is plain; done is dimmed, still showing its number. */
export type StubTone = 'ready' | 'soon' | 'live' | 'todo' | 'open' | 'done';

export type StubView = {
  badge: string;
  tone: StubTone;
  number: string | null;
  line: string;
  /** 🎫 The guest's end has come free: a claim-once or ordered stub after its first scan. A pass is never torn. */
  torn: boolean;
  /** 🎫 A pass's claims (Unlimited · Group session · Roaming) — its count stamp ("×3"); 0 for every other stub. */
  count: number;
};

/** "Ends soon": the last fifteen minutes (owner Q5, 7 Dec). */
export const STUB_ENDS_SOON_MS = 15 * 60_000;

const REPEATABLE: ReadonlySet<string> = new Set(['unlimited', 'group_session', 'roaming']);

function counted(claims: StubClaim[]): string {
  const latest = claims[0]!;
  return claims.length === 1 ? `Claimed once · ${latest.at}` : `Claimed ${claims.length} times · last ${latest.at}`;
}

/** Unlimited · Group session · Roaming: a pass, used again and again — stamped and counted, never torn. */
export function isPassStub(stub: Pick<ClaimStub, 'mode'>): boolean {
  return stub.mode != null && REPEATABLE.has(stub.mode);
}

/** The stub's status, number and line at `nowMs` — and whether it is torn, or how often a pass was stamped. */
export function claimStubView(stub: ClaimStub, nowMs: number): StubView {
  const pass = isPassStub(stub);
  return { ...stubWords(stub, nowMs), torn: !pass && stub.claims.length > 0, count: pass ? stub.claims.length : 0 };
}

function stubWords(stub: ClaimStub, nowMs: number): Omit<StubView, 'torn' | 'count'> {
  const latest = stub.claims[0] ?? null;
  const number = latest ? scanNumberLabel(latest.number) : null;

  // Something made for this guest is waiting: it outranks everything else the stub could say.
  const ready = stub.claims.find((c) => c.state === 'ready');
  if (ready) return { badge: 'Ready', tone: 'ready', number: scanNumberLabel(ready.number), line: guestNumberStateWords('ready')! };
  const making = stub.claims.find((c) => c.state === 'ordered');
  if (making) return { badge: 'Being made', tone: 'open', number: scanNumberLabel(making.number), line: guestNumberStateWords('ordered')! };

  if (isPassStub(stub)) {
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
  services: {
    key: string;
    service: string;
    /** The supplier's raw line as read (`stub_line`); `stubLineOf` (lib/supplier-scan.ts) makes it the stub's. */
    stubLine?: string | null;
    tile: string | null;
    shop: string | null;
    logo: string | null;
    logoFrame: LogoFrame | null;
    mode: string;
    window: StubWindow | null;
  }[];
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
    stubLine: stubLineOf(s.stubLine),
    tile: s.tile,
    shop: s.shop,
    logo: s.logo,
    logoFrame: s.logoFrame,
    mode: asMode(s.mode),
    claims: newestFirst(byService.get(s.key) ?? []),
    window: s.window,
  }));
  const listed = new Set(services.map((s) => s.key));
  for (const [key, list] of byService) {
    if (listed.has(key)) continue;
    const first = list[0]!;
    stubs.push({
      key,
      service: first.service,
      stubLine: null,
      tile: null,
      shop: first.shop,
      logo: null,
      logoFrame: null,
      mode: asMode(first.mode),
      claims: newestFirst(list),
      window: null,
    });
  }
  return stubs;
}

// ─── 🎫 THE TICKET BOOK (tickets drawing 2026-12-08, frames D and E; owner answers 2 and 3, 8 Dec) ─────────────────

/** Used stubs tuck into one pile only PAST six stubs (owner answer 3); with six or fewer every stub stays in view. */
export const STUB_PILE_AFTER = 6;
/** …and only when at least two are used — a pile of one is just a stub behind a press (drawing § 9, the threshold). */
export const STUB_PILE_MIN_USED = 2;

export type StubRow = { stub: ClaimStub; view: StubView };

/**
 * The ticket book: what is still in use on top (Ready first — `sortedStubViews`), and the used stubs (Claimed ·
 * Received · Closed — the `done` tone) folded into one "N used" pile when there are more than six stubs. `pile` is
 * empty when nothing folds: every row is then in `inUse`, in the list's own order.
 */
export function stubBook(rows: StubRow[]): { inUse: StubRow[]; pile: StubRow[] } {
  const used = rows.filter((r) => r.view.tone === 'done');
  if (rows.length <= STUB_PILE_AFTER || used.length < STUB_PILE_MIN_USED) return { inUse: rows, pile: [] };
  return { inUse: rows.filter((r) => r.view.tone !== 'done'), pile: used };
}

/** What the open page last showed of each stub: torn, and a pass's count. */
export type StubSeen = ReadonlyMap<string, { torn: boolean; count: number; tone: StubTone }>;

export function stubSeen(rows: StubRow[]): Map<string, { torn: boolean; count: number; tone: StubTone }> {
  return new Map(rows.map((r) => [r.stub.key, { torn: r.view.torn, count: r.view.count, tone: r.view.tone }]));
}

/**
 * 🎞 Which stubs the phone has just learned were scanned (owner answer 2): a stub that tore since the page last showed
 * it, or a pass whose count rose. A stub the page has never shown is NOT news — a stub already used when the page
 * opens is drawn torn, with no motion. `tear` plays the tear (or the stamp, for a pass); `lift` is a stub that turned
 * Ready, which moves to the top.
 */
export function stubNews(seen: StubSeen, rows: StubRow[]): { tear: string[]; lift: string[] } {
  const tear: string[] = [];
  const lift: string[] = [];
  for (const { stub, view } of rows) {
    const was = seen.get(stub.key);
    if (!was) continue;
    if ((view.torn && !was.torn) || view.count > was.count) tear.push(stub.key);
    if (view.tone === 'ready' && was.tone !== 'ready') lift.push(stub.key);
  }
  return { tear, lift };
}

/** The tear-off strip on the guest's own ticket shows at most five logos, then "+N" (frame E). */
export const STUB_STRIP_LOGOS = 5;

/**
 * 🎫 THE STRIP ON THE GUEST'S TICKET (frame E): how many stubs, the one fact worth saying under it, and the logos —
 * Ready first (ringed), then in the book's order. "1 ready now" when something waits; "All used" once every stub is
 * done; otherwise nothing more. Null when the event gives no stub: the ticket then looks as it does today.
 */
export function stubStrip(
  rows: StubRow[],
): { words: string; note: string | null; ready: boolean; logos: StubRow[]; more: number } | null {
  if (rows.length === 0) return null;
  const ready = rows.filter((r) => r.view.tone === 'ready').length;
  const allUsed = rows.every((r) => r.view.tone === 'done');
  return {
    words: rows.length === 1 ? '1 stub' : `${formatCount(rows.length)} stubs`,
    note: ready > 0 ? `${formatCount(ready)} ready now` : allUsed ? 'All used' : null,
    ready: ready > 0,
    logos: rows.slice(0, STUB_STRIP_LOGOS),
    more: Math.max(0, rows.length - STUB_STRIP_LOGOS),
  };
}

/** Your stubs' own mark on the page — where the strip on the guest's ticket jumps to. */
export const STUB_YOUR_STUBS_ID = 'your-stubs';

/**
 * 🎞 The guest's own stubs, asked again by their open page on the event day (`app/api/guest/stubs/route.ts`; the
 * caller adds `?event=` with `passRouteForEvent`). Owner answer 2: a stub tears "within about ten seconds" of the scan.
 */
export const GUEST_STUBS_ROUTE = '/api/guest/stubs';
/** …about every ten seconds (spread 8–10 s so phones drift apart), only while the page is visible. */
export const STUB_ASK_MS = 10_000;
