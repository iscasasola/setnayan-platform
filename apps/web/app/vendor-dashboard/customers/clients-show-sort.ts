/**
 * ⇅ THE CLIENTS LIST'S "SHOW & SORT" — what the sheet's rows mean (v113 Show & sort; spec §9 #7, owner 2026-11-08):
 * Show · Service ▾ · Status · Client · Handled by, then Group by (Day / Status / Handled by) and Sort.
 *
 * PURE. Two kinds of choice:
 *   · SHOW is a list the page already drew (a tile's, Done's, Overdue's, Unread's) — picking it shows that list IN
 *     PLACE, no request (`CustomersPin`).
 *   · Service · Status · Client · Handled by · Group by · Sort narrow and order the WHOLE roster before it is paged, so
 *     they ride the address (`?svc=&st=&client=&who=&group=&sort=`) — the one read the page already makes, applied to
 *     every event, never just to the page on screen.
 *
 * 👥 HANDLED BY is the shop's OWN assignment, never a guess: an event is handled by the seats assigned to the service it
 * booked (`event_vendors.service_id` → `vendor_service_agents`, the same pair `agent_customer_event_ids()` scopes an
 * agent's RLS by). An event with no booked service, or a service nobody is assigned to, is "Not given to a seat".
 * Owners and admins pick any seat; an agent sees only theirs (v113: "Your clients only").
 *
 * 🔒 customers/the-clients-list-is-v113.test.ts
 */
import { CUSTOMER_LANES, clientFilingDate, type CustomerLane, type PipelineCustomer } from '@/lib/vendor-customer-pipeline';

/**
 * 🗂 FIVE TABS (owner 1 Dec 2026, drawing `supplier_five_tabs_2026-12-01` clients-show): every filter the old face drew
 * lives here now — the tiles (Asked · Booked · To collect · Overdue · Unread), Done, and three lists that were folds or
 * another tab's section: Archived (the "Archived and closed chats" fold), Notes kept (the "Kept notes" fold) and
 * Coordinating (Today's "Events you run"). Schedules (the meetings still to come) keeps its row: it has no other home.
 */
export const CLIENTS_SHOW = [
  { key: 'all', label: 'All' },
  { key: 'asking', label: 'Asked' },
  { key: 'booked', label: 'Booked' },
  { key: 'done', label: 'Done' },
  { key: 'collect', label: 'To collect' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'unread', label: 'Unread' },
  { key: 'archived', label: 'Archived' },
  { key: 'notes', label: 'Notes kept' },
  { key: 'coordinating', label: 'Coordinating' },
  { key: 'schedules', label: 'Schedules' },
] as const;
export type ClientsShow = (typeof CLIENTS_SHOW)[number]['key'];

/** The lane words the rows wear (`LANE_BADGE`), so Status says what the badge says. */
export const CLIENTS_STATUS: readonly { key: CustomerLane; label: string }[] = [
  { key: 'waiting', label: 'Asking' },
  { key: 'holding', label: 'Holding' },
  { key: 'talking', label: 'Talking' },
  { key: 'booked', label: 'Booked' },
  { key: 'finished', label: 'Done' },
];

export const CLIENTS_GROUP = [
  { key: 'month', label: 'Date' },
  { key: 'status', label: 'Status' },
  { key: 'day', label: 'Day' },
  { key: 'seat', label: 'Handled by' },
  // 👤 Supplier roles d–h (#8013 (f)): a shop with branches and cards groups by where the client's card is filed.
  { key: 'branch', label: 'Branch' },
  { key: 'card', label: 'Card' },
] as const;
export type ClientsGroup = (typeof CLIENTS_GROUP)[number]['key'];
/**
 * 🗓 THE PLAIN LIST IS ONE LIST BY DATE (five tabs, owner 1 Dec 2026): This week · <Month> · … · No date yet · Earlier,
 * the coming days first (`clientDateHead`). Day ("SUN 8 NOV", v113) and Status stay Group by choices.
 */
export const DEFAULT_CLIENTS_GROUP: ClientsGroup = 'month';

export const CLIENTS_SORT = [
  { key: 'soon', label: 'Soonest first' },
  { key: 'waiting', label: 'Waiting first' },
  { key: 'date', label: 'Event date' },
  { key: 'newest', label: 'Newest message' },
  { key: 'name', label: 'Name' },
] as const;
export type ClientsSort = (typeof CLIENTS_SORT)[number]['key'];
export const DEFAULT_CLIENTS_SORT: ClientsSort = 'soon';

/**
 * 📅 FROM DATE (five tabs): `?from=YYYY-MM-DD` — the list shows from that day onward. Written by Show and sort's From
 * date row (the one date sheet) and by the month sheet's "Show clients from <date>".
 */
export const CLIENTS_FROM_PARAM = 'from';
/** "See the month" in Show and sort opens THE month sheet — the same one as the thumb row's calendar button. */
export const CLIENTS_MONTH_EVENT = 'customers:month';

/** The heading a client sits under on the plain list. */
export function clientDateHead(date: string | null, today: string): string {
  if (!date) return 'No date yet';
  if (isBefore(date, today)) return 'Earlier';
  if (date.length === 4) return date; // only the year is known
  if (date.length === 10 && date < addDays(today, 7)) return 'This week';
  const name = MONTH_NAMES[Number(date.slice(5, 7)) - 1] ?? date.slice(0, 7);
  return date.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${date.slice(0, 4)}`;
}
/** A year or a month is before today only once all of it has passed. */
const isBefore = (date: string, today: string) => date < today.slice(0, date.length);
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * 🏷 A CLIENT'S ONE STATUS WORD (drawing clients: Asked · Booked · To collect · Overdue · Done). The lane says asked,
 * booked or done; Money's own badges (`moneyBadge` — Overdue, Due today, Due soon) say a booked client owes now.
 */
export type ClientStatus = 'asked' | 'booked' | 'collect' | 'overdue' | 'done' | 'ended';
export const CLIENT_STATUS_WORD: Readonly<Record<ClientStatus, string>> = {
  asked: 'Asked',
  booked: 'Booked',
  collect: 'To collect',
  overdue: 'Overdue',
  done: 'Done',
  ended: 'Ended',
};
/** `ended` = this client's booking ended (`askEnded`): not one that asks. */
export function clientStatusOf(lane: CustomerLane, money: { overdue: boolean; collect: boolean }, ended = false): ClientStatus {
  if (lane !== 'booked' && lane !== 'finished') return ended ? 'ended' : 'asked';
  if (money.overdue) return 'overdue';
  if (money.collect) return 'collect';
  return lane === 'booked' ? 'booked' : 'done';
}

/** The pinned row hears a Show pick on this, and says what it shows on the other (`CustomersPin`). */
export const CLIENTS_SHOW_EVENT = 'customers:show';
export const CLIENTS_SHOWING_EVENT = 'customers:showing';

/**
 * 📅 SCHEDULE ▾ — which schedules the month marks (controller 2026-11-12, DECISION_LOG "CLIENTS SCHEDULE PICKER → SHOW &
 * SORT", prototype `Build_Schedules_2026-11-12/schedules-hand-in-hand.html` part a). The "All schedules ▾" that sat
 * ABOVE the month moved into Show & sort as a Schedule row, and a chip under the month says the pick and opens the SAME
 * choices. Like Show it is ON-SCREEN, never the address: it changes the month's marks, not the list, so no request.
 *   · the sheet's row → `CLIENTS_SCHEDULE_EVENT` (the month hears the pick);
 *   · the month (its chip, or the sheet's pick landing) → `CLIENTS_SCHEDULING_EVENT` (the sheet hears what is shown).
 */
export const CLIENTS_SCHEDULE_EVENT = 'customers:schedule';
export const CLIENTS_SCHEDULING_EVENT = 'customers:scheduling';
export const ALL_SCHEDULES = 'all';

/** The Schedule choices — every schedule, each one, (Pro+) one seat's work. ONE list for the sheet's row and the chip. */
export function scheduleScopeOptions({
  pools,
  agents = [],
  halls = false,
}: {
  pools: readonly { poolId: string; label: string }[];
  agents?: readonly { value: string; label: string }[];
  halls?: boolean;
}): { key: string; label: string }[] {
  return [
    { key: ALL_SCHEDULES, label: halls ? 'All halls' : 'All schedules' },
    ...pools.map((p) => ({ key: `pool:${p.poolId}`, label: halls ? p.label : `${p.label} schedule` })),
    ...agents.map((a) => ({ key: `agent:${a.value}`, label: `${a.label}’s work` })),
  ];
}

/** A choice is worth offering only when there is more than one thing to pick between (one schedule: no row, no chip). */
export const schedulesOffered = (options: readonly unknown[]): boolean => options.length > 2;

/** "Not given to a seat" — the Handled by value for an event no seat is assigned. */
export const NO_SEAT = 'none';

export type ClientsChoice = {
  svc: string | null;
  st: CustomerLane | null;
  client: string | null;
  /** 'me' · a seat's id · NO_SEAT · null = every seat. */
  who: string | null;
  group: ClientsGroup;
  sort: ClientsSort;
  /** `?from=` — the list from this day onward (null = every day). */
  from: string | null;
};

const one = (v: string | string[] | undefined): string => (typeof v === 'string' ? v : Array.isArray(v) ? (v[0] ?? '') : '');

export function clientsChoiceOf(sp: Record<string, string | string[] | undefined>): ClientsChoice {
  const st = one(sp.st);
  const group = one(sp.group);
  const sort = one(sp.sort);
  const from = one(sp.from);
  return {
    svc: one(sp.svc) || null,
    st: (CUSTOMER_LANES as readonly string[]).includes(st) ? (st as CustomerLane) : null,
    client: one(sp.client) || null,
    who: one(sp.who) || null,
    group: CLIENTS_GROUP.some((g) => g.key === group) ? (group as ClientsGroup) : DEFAULT_CLIENTS_GROUP,
    sort: CLIENTS_SORT.some((s) => s.key === sort) ? (sort as ClientsSort) : DEFAULT_CLIENTS_SORT,
    from: /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : null,
  };
}

/** How many choices differ from the plain list ("· N applied"). An agent's own seat is not a choice they made. */
export function clientsChoiceApplied(c: ClientsChoice, agent: boolean): number {
  return [c.svc, c.st, c.client, agent ? null : c.who, c.group !== DEFAULT_CLIENTS_GROUP ? 1 : null, c.sort !== DEFAULT_CLIENTS_SORT ? 1 : null, c.from].filter(
    (v) => v !== null,
  ).length;
}

/** The address's params for a choice — only what differs from the plain list. */
export function clientsChoiceParams(c: ClientsChoice): [string, string][] {
  const out: [string, string][] = [];
  if (c.svc) out.push(['svc', c.svc]);
  if (c.st) out.push(['st', c.st]);
  if (c.client) out.push(['client', c.client]);
  if (c.who) out.push(['who', c.who]);
  if (c.group !== DEFAULT_CLIENTS_GROUP) out.push(['group', c.group]);
  if (c.sort !== DEFAULT_CLIENTS_SORT) out.push(['sort', c.sort]);
  if (c.from) out.push([CLIENTS_FROM_PARAM, c.from]);
  return out;
}

export type ClientsContext = {
  /** The service an event booked (`event_vendors.service_id`), null when it booked none. */
  serviceOf: (eventId: string) => string | null;
  /** The seats assigned to that service. */
  seatsOf: (eventId: string) => readonly string[];
  /** The viewer's own seat (null = the shop's owner with no seat row). */
  meSeat: string | null;
  /** An agent sees only their own clients. */
  agent: boolean;
  /** For that agent: the clients that open for them, the page's own question. Given → it narrows, not the seat. */
  given?: ReadonlySet<string>;
  /** The chat's last activity, for "Newest message". */
  lastActivity: (eventId: string) => string | null;
  /** PH civil today — Day headings put the coming days first, then no date, then the past (newest first). */
  today?: string;
};

/** Whose seat a choice names — "me" resolved; an agent is always held to their own. */
function seatChosen(c: ClientsChoice, ctx: ClientsContext): string | null {
  if (ctx.agent) return ctx.meSeat ?? NO_SEAT;
  if (c.who === 'me') return ctx.meSeat ?? NO_SEAT;
  return c.who;
}

/** Narrow every event by Service · Status · Client · Handled by. */
export function narrowClients<R extends PipelineCustomer>(rows: readonly R[], c: ClientsChoice, ctx: ClientsContext): R[] {
  const seat = ctx.given ? null : seatChosen(c, ctx);
  return rows.filter((r) => {
    if (ctx.given && !ctx.given.has(r.eventId)) return false;
    if (c.svc && ctx.serviceOf(r.eventId) !== c.svc) return false;
    if (c.st && r.lane !== c.st) return false;
    if (c.client && r.eventId !== c.client) return false;
    if (c.from) {
      const d = clientFilingDate(r);
      if (!d || isBefore(d, c.from)) return false;
    }
    if (seat) {
      const seats = ctx.seatsOf(r.eventId);
      if (seat === NO_SEAT ? seats.length > 0 : !seats.includes(seat)) return false;
    }
    return true;
  });
}

/** The heading a row sits under for a Group by (Status draws the shipped list — no headings of its own). */
export function groupKeyOf(
  group: ClientsGroup,
  ctx: Pick<ClientsContext, 'seatsOf' | 'today'>,
  seatName: (id: string) => string,
  where?: { branchOf: (eventId: string) => string | null; cardOf: (eventId: string) => string | null },
): ((r: PipelineCustomer) => string) | null {
  if (group === 'month') return (r) => clientDateHead(clientFilingDate(r), ctx.today ?? '0000-00-00');
  if (group === 'day') return (r) => clientFilingDate(r) ?? 'No date yet';
  if (group === 'branch') return (r) => where?.branchOf(r.eventId) ?? 'No card yet';
  if (group === 'card') return (r) => where?.cardOf(r.eventId) ?? 'No card yet';
  if (group === 'seat')
    return (r) => {
      const seats = ctx.seatsOf(r.eventId);
      return seats.length ? seats.map(seatName).join(' · ') : 'Not given to a seat';
    };
  return null;
}

/**
 * The order of one list: grouped rows sit together (a heading never repeats), then the Sort inside each heading.
 * "Waiting first" keeps the derivation's own order (the lanes, waiting first) — the shipped list, unchanged.
 */
export function orderClients<R extends PipelineCustomer>(rows: readonly R[], c: ClientsChoice, ctx: ClientsContext, groupKey: ((r: PipelineCustomer) => string) | null): R[] {
  const at = new Map(rows.map((r, i) => [r, i]));
  const today = ctx.today ?? '0000-00-00';
  /** Soonest first: the coming days in date order, then no date, then the days gone by, newest first. */
  const soon = (a: R, b: R): number => {
    const da = clientFilingDate(a);
    const db = clientFilingDate(b);
    const bucket = (d: string | null) => (d === null ? 1 : isBefore(d, today) ? 2 : 0);
    const ba = bucket(da);
    const bb = bucket(db);
    if (ba !== bb) return ba - bb;
    if (da === null || db === null) return at.get(a)! - at.get(b)!;
    return (ba === 2 ? db.localeCompare(da) : da.localeCompare(db)) || at.get(a)! - at.get(b)!;
  };
  const within = (a: R, b: R): number => {
    if (c.sort === 'soon') return soon(a, b);
    if (c.sort === 'date') return (clientFilingDate(a) ?? '9999').localeCompare(clientFilingDate(b) ?? '9999') || at.get(a)! - at.get(b)!;
    if (c.sort === 'name') return a.title.localeCompare(b.title) || at.get(a)! - at.get(b)!;
    if (c.sort === 'newest') return (ctx.lastActivity(b.eventId) ?? '').localeCompare(ctx.lastActivity(a.eventId) ?? '') || at.get(a)! - at.get(b)!;
    return at.get(a)! - at.get(b)!;
  };
  if (!groupKey) return [...rows].sort(within);
  const key = (r: R) => groupKey(r);
  // Date headings (This week · December · … · Earlier) follow the days themselves: the headings take the order the
  // soonest-first list meets them, and each keeps its rows in the Sort's order.
  if (c.group === 'month') {
    const firstAt = new Map<string, number>();
    [...rows].sort(soon).forEach((r, i) => {
      const k = key(r);
      if (!firstAt.has(k)) firstAt.set(k, i);
    });
    return [...rows].sort((a, b) => firstAt.get(key(a))! - firstAt.get(key(b))! || within(a, b));
  }
  // Days in date order (no date last); other headings in name order.
  // Day: the coming days first (soonest on top, v113 `x.d>=NOWD`), then "No date yet", then days gone by, newest first —
  // a finished event never heads the list above tomorrow's.
  const dayBucket = (k: string) => (k === 'No date yet' ? 1 : ctx.today && k < ctx.today ? 2 : 0);
  const headOrder = (a: string, b: string) =>
    c.group === 'day'
      ? dayBucket(a) - dayBucket(b) || (dayBucket(a) === 2 ? b.localeCompare(a) : a.localeCompare(b))
      : a === 'Not given to a seat' ? 1 : b === 'Not given to a seat' ? -1 : a.localeCompare(b);
  return [...rows].sort((a, b) => headOrder(key(a), key(b)) || within(a, b));
}
