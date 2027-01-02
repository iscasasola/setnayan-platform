/**
 * lib/event-today.ts — THE EVENT'S TODAY AS ONE LIST (pure: no I/O, no clock of its own).
 *
 * Owner, 20 Nov 2026: *"make the Today of the event dashboard run like the Focus of Admin and Today of Suppliers
 * Dashboard"* · *"Yes, build it"*. Drawing `prototypes/event_today_focus_2026-11-20/` v3, part D ("Where each row comes
 * from"). The 19 Nov Today v3 rules apply as they do for a shop and for admin Focus:
 *
 *   · ONE list by urgency — red (Overdue · Today), amber (Soon), then the rest (`orderByUrgency`), always a word plus
 *     the colour;
 *   · the item the event card's strip holds is LEFT OUT ("Now never repeats below");
 *   · a row put off with "Do it tomorrow" sits under "Tomorrow N", out of the count — for THE PERSON WHO PUSHED IT only
 *     (`event_today_put_offs`); a RED row ignores any record, and an UNREAD record list holds nothing off;
 *   · a read that failed is a "Couldn't load …" row — never folded into "nothing needs you";
 *   · NO NEW NUMBER: every red or amber comes from a deadline the app already keeps (a payment's `dueState` /
 *     `daysUntilDue`, a plan task's `daysUntilDue` and the shipped seven-day "this week", a date change's `dueAt`).
 *
 * Everything here is worded from what Home ALREADY read (`HomeControlInput`, `homeToday`); the only new read behind it
 * is the person's own put-off records.
 *
 * 🔒 lib/event-today.test.ts · app/dashboard/[eventId]/event-today-is-focus-shaped.test.ts
 */
import type { DelegateArea } from '@/lib/delegate-areas';
import { formatCount } from '@/lib/format-number';
import { formatPhpCompact, formatPhpRounded } from '@/lib/php';
import { planningTodoHref } from '@/lib/checklist-anchor';
import { budgetPageHref, schedulePageHref } from '@/lib/pillar-parts';
import { guestsViewHref } from '@/lib/guests-views';
import { glanceLineText, type HomeService } from '@/lib/home-first-screen';
import { liveStudioControlPath } from '@/lib/live-studio-control';
import { orderByUrgency, type TodayUrgency } from '@/lib/supplier-today-v2';
import { EVENT_PUT_OFF_KEY, activePutOffs, canPutOff, type PutOffRecord } from '@/lib/today-put-off';
import {
  countdownDoor,
  dueWords,
  homeNowAction,
  homeToday,
  paymentsToSettle,
  paysHeldByToday,
  payUrgency,
  shortDay,
  type HomeChecklistFacts,
  type HomeControlInput,
  type HomeToday,
} from '@/app/dashboard/[eventId]/_components/home-control-faces';

export { paysHeldByToday, payUrgency };

/** How many plan tasks the list shows before "N more plan tasks this week ›" (the shipped To do's three). */
export const EVENT_TODAY_TASK_ROWS = 3;
/** A plan task is "this week" inside this many days — the shipped rule behind "All N this week" (`lib/preparation.ts`). */
export const EVENT_TODAY_WEEK_DAYS = 7;

export type EventTodayIcon = 'pay' | 'person' | 'mail' | 'cal' | 'list' | 'image' | 'shop' | 'hub' | 'phone' | 'warn' | 'seat' | 'live' | 'video';

/**
 * 🪑 A seat-plan to-do reaches Today in the event's last 30 days (owner 1 Dec 2026, "Approve it" on the simpler event
 * dashboard drawing — `prototypes/event_dashboard_simpler_2026-12-01/` Guests, "Seat-plan to-dos reach Today in the
 * last 30 days"). A window of days, not money.
 */
export const EVENT_TODAY_SEAT_DAYS = 30;

/**
 * ✓ A ROW FINISHED TODAY (owner 1 Dec 2026, answer 7: *"done rows stay greyed until midnight"* — the supplier rule
 * "Just gray it out. Don't hide it." applied to rows). Read off the columns that already stamp each answer
 * (`lib/event-today-done.server.ts`); never a count of its own.
 */
export type EventTodayDone = { key: string; title: string; line: string };

export type EventTodayRow = {
  /** The row's own key — what "Do it tomorrow" records (`pay:<line item>` · `task:<id>` · `ask:<what>`). */
  key: string;
  kind: 'pay' | 'task' | 'ask' | 'approve' | 'decide' | 'setup' | 'unread';
  title: string;
  /** The line under the title, WITHOUT the level word (the row draws "Overdue · " in front of it). */
  line: string;
  urgency: TodayUrgency | null;
  icon: EventTodayIcon;
  /** The row's own page — "Open in … ›" and a drag right. null = it has no page of its own (an offer). */
  href: string | null;
  /** The page's name in "Open in <page> ›"; "page" where it has no short name. */
  page: string;
  /** May it go to tomorrow? Never a red row, never a "couldn't load" row, never a key the record cannot hold. */
  putOff: boolean;
  /** A payment: the amount as words, what it is for, and the shipped Pay door (`?pay=<line item>`). */
  pay?: { id: string; amount: string; what: string; href: string; /** "Pay ₱40,000" — worded once, here. */ label: string };
  /** A plan task: its id and the row Planning Stage's tick writes (null = a computed step — it opens its row). */
  task?: { id: string; tick: { kind: 'task' | 'manual'; id: string } | null };
  /** The answer when it is ONE door ("Send the invitations", "Answer"). */
  door?: { label: string; href: string };
  /** One short sentence for the open card. */
  say?: string;
  /** A read that failed: the press runs Home's reads again. */
  reload?: boolean;
  /** An offer, not a task (“Prepare for event day”): listed, never counted. */
  offer?: boolean;
  /** "Send the invitations": who has not been sent theirs (`toInviteNames`), drawn in the open card. */
  names?: string[];
  /** 🧭 The spotlight anchor the row carries (`data-tour`, the guided first login's stops 6 and 7). */
  tour?: string;
  /** A doorway row: a press opens its page (`href`) instead of its card (the Love Story row, a "go" stop). */
  jump?: boolean;
};

/** An ask the page already read (an access request, a coordinator's level, the Mood Board, a date change …). */
export type EventTodayAsk = {
  key: string;
  title: string;
  line: string;
  icon: EventTodayIcon;
  href: string | null;
  page?: string;
  urgency?: TodayUrgency | null;
  /** The read behind it failed — the row SAYS so; its press opens `href`, or runs the reads again (`reload`). */
  unread?: boolean;
  reload?: boolean;
  door?: { label: string; href: string };
  say?: string;
  /** An offer, not a task ("Prepare for event day"): listed, never counted. */
  offer?: boolean;
  /** 🧭 See `EventTodayRow.tour` / `.jump`. */
  tour?: string;
  jump?: boolean;
  /** A person waits for this answer: the row leads the whole list, above the red ones. */
  person?: boolean;
  /** Pinned first among the first run's rows, under the red ones (the guided first login's Love Story row until a moment is kept). */
  pin?: boolean;
};

export type EventToday = {
  /** The rows still on Today, most urgent first. */
  list: EventTodayRow[];
  /** The rows this person put off — under "Tomorrow N", out of the count. */
  tomorrow: EventTodayRow[];
  /** "N more plan tasks this week ›" — null when the three shown are all of this week's. */
  more: { count: number; href: string } | null;
  /** "N% of the plan done · All N this week ›" — null when the plan was never seeded or could not be read. */
  foot: { pct: number | null; week: number; href: string } | null;
  /** The heading's figure: the rows on Today that are tasks (a "couldn't load" row and an offer are not counted). */
  listCount: number;
  /** The card's figure: the strip's item + `listCount`. */
  count: number;
  /** Something could not be read, so "nothing needs you" cannot be said. */
  unread: boolean;
  /** The strip's own level — its word replaces "Now" ("Overdue" · "Today" · "Soon"); null = "Now". */
  nowUrgency: TodayUrgency | null;
  /** The payments Today holds as RED rows or in the strip — the Budget card leaves these out. */
  paysHeld: string[];
  /** ✓ What was finished today — greyed at the end of the list until midnight (answer 7, 1 Dec 2026). */
  done: EventTodayDone[];
  /** What was finished today could not be read — said, never drawn as "nothing done". */
  doneUnread: boolean;
  /** Every row is done: the head reads "You're done for today" (drawing T3). Never when a read failed. */
  allDone: boolean;
};

const n = (v: number) => formatCount(v);
const RED_OVERDUE: TodayUrgency = { level: 'red', word: 'Overdue' };
const RED_TODAY: TodayUrgency = { level: 'red', word: 'Today' };
const AMBER_SOON: TodayUrgency = { level: 'amber', word: 'Soon' };

/** The button of a plan task, by where its place is (`checklistItemHref`). A place without a name of its own: "Open it". */
export function taskPlaceLabel(href: string): string {
  const at = href.replace(/^\/dashboard\/[^/?#]+/, '');
  if (/^\/vendors\?.*\btab=budget/.test(at)) return 'Open My list';
  if (/^\/vendors/.test(at)) return 'Find suppliers';
  if (/^\/guests/.test(at)) return 'Open Guests';
  if (/^\/budget/.test(at)) return 'Open Budget';
  if (/^\/schedule/.test(at)) return 'Open the day';
  if (/^\/studio\/mood-board/.test(at)) return 'Open Mood Board';
  if (/^\/paperwork/.test(at)) return 'Open Paperwork';
  return 'Open it';
}

/** The part of the event a task's place belongs to, by the word the hosts share it by; null = a page of the hosts' own. */
export function taskPlaceArea(href: string): DelegateArea | null {
  const at = href.replace(/^\/dashboard\/[^/?#]+/, '');
  if (/^\/guests\?.*\bgview=seats/.test(at)) return 'seat_plan';
  if (/^\/(guests|sponsors)/.test(at)) return 'guest_list';
  if (/^\/vendors/.test(at)) return 'vendors';
  if (/^\/budget/.test(at)) return 'budget';
  if (/^\/schedule/.test(at)) return 'schedule';
  if (/^\/studio\/mood-board/.test(at)) return 'mood_board';
  return null;
}

/**
 * 🔒 The plan's tasks for THIS person: a place the hosts keep closed to them has no button (the row then opens the plan,
 * as before). `open` = the parts open to a helper, null = a host. A part nobody could read is not in the list.
 */
export function checklistForViewer<T extends { next: ReadonlyArray<{ place?: string | null }> }>(checklist: T, open: readonly DelegateArea[] | null): T {
  if (open === null) return checklist;
  const may = (href: string) => {
    const area = taskPlaceArea(href);
    return area !== null && open.includes(area);
  };
  return { ...checklist, next: checklist.next.map((t) => (t.place && !may(t.place) ? { ...t, place: null } : t)) };
}

/** A plan task's level, from its own due date: past → red Overdue · today → red Today · this week → amber Soon. */
export function taskUrgency(daysUntilDue: number | null): TodayUrgency | null {
  if (daysUntilDue === null || !Number.isFinite(daysUntilDue)) return null;
  if (daysUntilDue < 0) return RED_OVERDUE;
  if (daysUntilDue === 0) return RED_TODAY;
  if (daysUntilDue <= EVENT_TODAY_WEEK_DAYS) return AMBER_SOON;
  return null;
}

/** A level from a reply deadline the app keeps (`dueAt`): past → red Overdue · inside a day → red Today · else amber Soon. */
export function deadlineUrgency(dueAt: string | null | undefined, now: number): TodayUrgency | null {
  if (!dueAt) return null;
  const ms = new Date(dueAt).getTime() - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return RED_OVERDUE;
  if (ms < 24 * 3_600_000) return RED_TODAY;
  return AMBER_SOON;
}

/** The setup steps that are rows (drawing part D: pick a date · add guests · send invitations · finish your Event Hub). */
const SETUP_KINDS: ReadonlySet<string> = new Set(['guide', 'date', 'guests', 'invite']);
const SETUP_ICON: Readonly<Record<string, EventTodayIcon>> = { guide: 'hub', date: 'cal', guests: 'person', invite: 'mail' };
const SETUP_PAGE: Readonly<Record<string, string>> = { guide: 'Event Hub', date: 'page', guests: 'Guests', invite: 'Guests' };

const unreadRow = (key: string, title: string, href: string, page: string): EventTodayRow => ({
  key,
  kind: 'unread',
  title,
  line: 'Couldn’t load · tap to try again',
  urgency: null,
  icon: 'warn',
  href,
  page,
  putOff: false,
  reload: true,
});

/**
 * The event's one list. `today` is the strip's item (`homeToday`); `asks` are the asks the page already read; `putOffs`
 * are THIS PERSON'S records on this event (`null` = they could not be read — then nothing is held off).
 */
export function buildEventToday(i: {
  control: HomeControlInput;
  today: HomeToday;
  asks?: readonly EventTodayAsk[];
  putOffs: readonly PutOffRecord[] | null;
  /** Manila's day, `YYYY-MM-DD`. */
  todayIso: string;
  /** The guests not yet sent their invitation, by name (`toInviteNames` — the rows `toInvite` counts). */
  inviteNames?: readonly string[];
  /** 📅 On the event day only: Go live and Open the video booth (`eventDayRows`). */
  day?: readonly EventTodayAsk[];
  /** ✓ What this event finished today (`readEventDoneToday`); null = it could not be read; absent = not asked. */
  done?: readonly EventTodayDone[] | null;
  /**
   * 🧭 THE GUIDED FIRST LOGIN'S ROWS (`lib/first-run-home.ts`): drawn right after the RED rows (Overdue · Today come
   * first, always — a payment past due outranks "Write your Love Story"; controller review of #8863, 8 Dec), in their
   * own order — the pinned Love Story row, then the setup rows together (one ring spans them, stop 6) — never sorted
   * among the levels, never put off.
   */
  firstRun?: readonly EventTodayAsk[];
}): EventToday {
  const { control, today } = i;
  const e = control.eventId;
  const rows: EventTodayRow[] = [];
  let unread = false;

  /* ── Payments — the Budget card's own read (`HomePayLine`) ── */
  const budget = control.budget;
  const pays = budget && budget !== 'unread' && budget.pays !== 'unread' ? budget.pays : null;
  let nowUrgency: TodayUrgency | null = null;
  if (budget === 'unread' || (budget && budget.pays === 'unread')) {
    unread = true;
    rows.push(unreadRow('unread:pay', 'Your payments couldn’t load', budgetPageHref(e), 'Budget'));
  }
  for (const p of pays ? paymentsToSettle(pays) : []) {
    const urgency = payUrgency(p);
    if (p.id === today.holds?.pay) {
      nowUrgency = urgency;
      continue;
    }
    if (!urgency) continue;
    const amount = formatPhpRounded(p.owedPhp);
    rows.push({
      key: `pay:${p.id}`,
      kind: 'pay',
      title: `Pay ${p.who}`,
      line: `${amount} · ${dueWords(p)}`,
      urgency,
      icon: 'pay',
      href: budgetPageHref(e),
      page: 'Budget',
      putOff: true,
      pay: { id: p.id, amount, what: p.what, href: budgetPageHref(e, { pay: p.id }), label: `Pay ${formatPhpRounded(p.owedPhp)}` },
    });
  }

  /* ── Plan tasks — the plan's own soonest (`HomeChecklistFacts.next`) ── */
  const checklist: HomeChecklistFacts | null = control.checklist && control.checklist !== 'unread' ? control.checklist : null;
  let more: EventToday['more'] = null;
  if (control.checklist === 'unread') {
    unread = true;
    rows.push(unreadRow('unread:plan', 'Your plan couldn’t load', planningTodoHref(e), 'Schedule'));
  }
  if (checklist) {
    const held = today.holds?.task ? (checklist.next.find((t) => t.id === today.holds?.task) ?? null) : null;
    if (held) nowUrgency = taskUrgency(held.daysUntilDue);
    const shown = checklist.next.filter((t) => t.id !== today.holds?.task).slice(0, EVENT_TODAY_TASK_ROWS);
    for (const t of shown) {
      rows.push({
        key: `task:${t.id}`,
        kind: 'task',
        title: t.title,
        line: t.dueDate ? `due ${shortDay(t.dueDate)}` : 'no due date yet',
        urgency: taskUrgency(t.daysUntilDue),
        icon: 'list',
        href: planningTodoHref(e, t.id),
        page: 'Schedule',
        putOff: true,
        task: { id: t.id, tick: t.tick ?? null },
        ...(t.place ? { door: { label: taskPlaceLabel(t.place), href: t.place } } : t.note ? { say: t.note } : {}),
      });
    }
    // "N more" is the plan's own "this week" figure less the ones already on screen — never a number of its own.
    const thisWeek = (d: number | null) => d !== null && d <= EVENT_TODAY_WEEK_DAYS;
    const onScreen = shown.filter((t) => thisWeek(t.daysUntilDue)).length + (held && thisWeek(held.daysUntilDue) ? 1 : 0);
    const left = checklist.dueThisWeek - onScreen;
    if (left > 0) more = { count: left, href: planningTodoHref(e) };
  }

  /* ── The asks the page read (access · the coordinator's level · the Mood Board · a date change …) ── */
  for (const a of i.asks ?? []) {
    if (today.target === 'asks' && a.key === 'ask:access') continue; // the strip holds it
    if (a.unread) {
      unread = true;
      rows.push({ ...unreadRow(a.key, a.title, a.href ?? '', a.page ?? 'page'), href: a.href, line: a.line, reload: a.reload === true || !a.href });
      continue;
    }
    rows.push({
      key: a.key,
      kind: 'ask',
      title: a.title,
      line: a.line,
      urgency: a.urgency ?? null,
      icon: a.icon,
      href: a.href,
      page: a.page ?? 'page',
      putOff: true,
      ...(a.door ? { door: a.door } : {}),
      ...(a.say ? { say: a.say } : {}),
      ...(a.offer ? { offer: true } : {}),
    });
  }

  /* ── Supplier changes to approve — the Schedule's `toApprove` ── */
  const sched = control.schedule;
  if (sched === 'unread') {
    unread = true;
    rows.push(unreadRow('unread:schedule', 'Your Schedule couldn’t load', schedulePageHref(e), 'Schedule'));
  } else if (sched && sched.toApprove > 0 && today.target !== 'sched') {
    const href = schedulePageHref(e, { sheet: 'requests' });
    rows.push({
      key: 'approve:schedule',
      kind: 'approve',
      title: `Answer ${n(sched.toApprove)} supplier ${sched.toApprove === 1 ? 'change' : 'changes'} in Schedule`,
      line: 'Your suppliers asked to change the day',
      urgency: null,
      icon: 'cal',
      href,
      page: 'Schedule',
      putOff: true,
      door: { label: 'Answer', href },
    });
  }

  /* ── Suppliers waiting for your pick — Suppliers' `toDecide` ── */
  const sup = control.suppliers;
  if (sup === 'unread') {
    unread = true;
    rows.push(unreadRow('unread:suppliers', 'Your suppliers couldn’t load', `/dashboard/${e}/vendors`, 'Suppliers'));
  } else if (sup && sup.toDecide.length > 0 && today.target !== 'sup') {
    const href = `/dashboard/${e}/vendors?tab=budget`;
    const one = sup.toDecide.length === 1 ? sup.toDecide[0]! : null;
    rows.push({
      key: 'decide:suppliers',
      kind: 'decide',
      title: one ? `${one.name} waits on your answer` : `${n(sup.toDecide.length)} quotes wait on your answer`,
      line: one ? 'Their quote' : 'In Suppliers',
      urgency: null,
      icon: 'shop',
      href,
      page: 'Suppliers',
      putOff: true,
      door: { label: 'Answer', href },
    });
  }

  /* ── The setup step — the shipped picker's own (`pickHomeNext`), when the strip holds something else ── */
  if (control.guests === 'unread' || control.hub === 'unread') unread = true;
  if (SETUP_KINDS.has(control.next.kind)) {
    const step = homeToday(control.next, control.guests, null);
    const action = homeNowAction(step, control);
    if (step.words !== today.words && action?.href) {
      const guests = control.guests && control.guests !== 'unread' ? control.guests : null;
      const invite = control.next.kind === 'invite';
      rows.push({
        key: `setup:${control.next.kind}`,
        kind: 'setup',
        title: step.words,
        line: invite && guests ? `${n(guests.toInvite)} not invited yet` : step.tail,
        urgency: null,
        icon: SETUP_ICON[control.next.kind] ?? 'list',
        href: invite || control.next.kind === 'guests' ? `/dashboard/${e}/guests` : action.href,
        page: SETUP_PAGE[control.next.kind] ?? 'page',
        putOff: true,
        door: { label: invite ? 'Send the invitations' : action.verb, href: action.href },
        ...(invite && guests ? { say: `${n(guests.toInvite)} ${guests.toInvite === 1 ? 'guest has' : 'guests have'} not been sent their invitation.` } : {}),
        ...(invite && i.inviteNames && i.inviteNames.length > 0 ? { names: [...i.inviteNames] } : {}),
      });
    }
  }

  /* ── What the board under the list used to say, as rows (owner 1 Dec 2026, simpler event dashboard: the board
        leaves Today; its to-dos stay here) — each from the widget's own read, each gone once done. ── */
  const g = control.guests && control.guests !== 'unread' ? control.guests : null;
  if (g && g.sendsInvites !== false && g.toInvite > 0 && !rows.some((r) => r.key === 'setup:invite')) {
    const href = `/dashboard/${e}/guests/send`;
    rows.push({
      key: 'setup:send-invites',
      kind: 'setup',
      title: `Send ${n(g.toInvite)} ${g.toInvite === 1 ? 'invite' : 'invites'}`,
      line: 'Guests · To invite',
      urgency: null,
      icon: 'mail',
      href,
      page: 'Guests',
      putOff: true,
      door: { label: 'Send the invitations', href },
      ...(i.inviteNames && i.inviteNames.length > 0 ? { names: [...i.inviteNames] } : {}),
    });
  }
  const daysLeft = control.countdown.days;
  if (g && typeof g.unseated === 'number' && g.unseated > 0 && daysLeft !== null && daysLeft >= 0 && daysLeft <= EVENT_TODAY_SEAT_DAYS) {
    rows.push({
      key: 'setup:seat',
      kind: 'setup',
      title: `Seat ${n(g.unseated)} ${g.unseated === 1 ? 'guest' : 'guests'} without a table`,
      line: 'Guests · Seats',
      urgency: null,
      icon: 'seat',
      href: guestsViewHref(e, 'seats'),
      page: 'Seats',
      putOff: true,
    });
  }
  if (sched && sched !== 'unread' && sched.oweTimes > 0) {
    rows.push({
      key: 'setup:times',
      kind: 'setup',
      title: `Give ${n(sched.oweTimes)} ${sched.oweTimes === 1 ? 'supplier' : 'suppliers'} a time`,
      line: 'Schedule',
      urgency: null,
      icon: 'cal',
      // The Schedule card's own door for it (Booked › Team — each row says its call time).
      href: `/dashboard/${e}/vendors?tab=budget`,
      page: 'Suppliers',
      putOff: true,
    });
  }
  if (sched && sched !== 'unread' && sched.needYou > 0) {
    rows.push({
      key: 'ask:clashes',
      kind: 'ask',
      title: `${n(sched.needYou)} ${sched.needYou === 1 ? 'clash needs' : 'clashes need'} you`,
      line: 'Schedule · the same person in two places',
      urgency: null,
      icon: 'cal',
      href: schedulePageHref(e),
      page: 'Schedule',
      putOff: true,
    });
  }
  for (const d of i.day ?? []) {
    rows.push({ key: d.key, kind: 'ask', title: d.title, line: d.line, urgency: d.urgency ?? null, icon: d.icon, href: d.href, page: d.page ?? 'page', putOff: false, ...(d.door ? { door: d.door } : {}) });
  }

  /* ── One list by urgency; then this person's put-offs leave it ── */
  const held = activePutOffs(i.putOffs, i.todayIso, EVENT_PUT_OFF_KEY);
  const list: EventTodayRow[] = [];
  const tomorrow: EventTodayRow[] = [];
  const place = (raw: EventTodayRow) => {
    // A red row can never go to tomorrow, and neither can a "couldn't load" row or a key the record cannot hold.
    const putOff = raw.kind !== 'unread' && canPutOff(raw.urgency?.level) && EVENT_PUT_OFF_KEY.test(raw.key);
    const row = { ...raw, putOff };
    if (putOff && held.has(row.key)) tomorrow.push(row);
    else list.push(row);
  };
  const people = new Set((i.asks ?? []).filter((a) => a.person && !a.unread).map((a) => a.key));
  const ordered = orderByUrgency(rows.filter((r) => !people.has(r.key)));
  /* 🚪 A person waiting for a yes comes first of all (walk 2 Jan 2027: the first supplier to join stood 8th, under
     "Agree on the budget split"). They may still be put off to tomorrow, like any ask. */
  for (const raw of rows) if (people.has(raw.key)) place(raw);
  const isRed = (r: EventTodayRow) => r.urgency?.level === 'red';
  /* 🔴 Then the red rows (Overdue · Today) — above the first run's setup rows too. */
  for (const raw of ordered) if (isRed(raw)) place(raw);
  /* 🧭 Then the guided first login's rows, pinned one first (see `firstRun` above). */
  for (const a of [...(i.firstRun ?? [])].sort((x, y) => Number(Boolean(y.pin)) - Number(Boolean(x.pin)))) {
    if (a.unread) {
      unread = true;
      list.push({ ...unreadRow(a.key, a.title, a.href ?? '', a.page ?? 'page'), href: a.href, line: a.line, reload: a.reload === true || !a.href, putOff: false });
      continue;
    }
    list.push({
      key: a.key,
      kind: 'setup',
      title: a.title,
      line: a.line,
      urgency: null,
      icon: a.icon,
      href: a.href,
      page: a.page ?? 'page',
      putOff: false,
      ...(a.door ? { door: a.door } : {}),
      ...(a.tour ? { tour: a.tour } : {}),
      ...(a.jump ? { jump: true } : {}),
    });
  }
  for (const raw of ordered) if (!isRed(raw)) place(raw);

  const counted = (r: EventTodayRow) => r.kind !== 'unread' && !r.offer;
  const listCount = list.filter(counted).length;
  const done = i.done ? [...i.done] : [];
  const doneUnread = i.done === null;
  // The strip counts when it holds a real thing to do — not when it is calm, and not when it only says "couldn't load".
  const nowAction = homeNowAction(today, control);
  const nowCounts = !today.calm && nowAction !== null && (nowAction.href !== null || Boolean(nowAction.point) || Boolean(nowAction.tick));
  if (!today.calm && !nowCounts) unread = true;

  return {
    list,
    tomorrow,
    more,
    foot: checklist ? { pct: checklist.total > 0 ? Math.round((checklist.done / checklist.total) * 100) : null, week: checklist.dueThisWeek, href: planningTodoHref(e) } : null,
    listCount,
    count: listCount + (nowCounts ? 1 : 0),
    unread,
    nowUrgency,
    paysHeld: paysHeldByToday(pays, today.holds?.pay),
    done,
    doneUnread,
    allDone: listCount + (nowCounts ? 1 : 0) === 0 && !unread && !doneUnread && done.length > 0,
  };
}

/**
 * ☀ THE STRIP'S ITEM IS ROW ONE (owner 1 Dec 2026, simpler event dashboard: "the Now strip's item becomes the list's
 * first row"). The card no longer holds a strip, so nothing is held out of the list: every payment, task and ask is a
 * row, ordered by urgency. Hand this to `buildEventToday` as `today`.
 */
export const NOTHING_HELD: HomeToday = { target: 'plan', words: '', tail: '', calm: true };

/**
 * 📅 GO LIVE AND OPEN THE VIDEO BOOTH, ON THE DAY ITSELF (owner 1 Dec 2026, answer 5: *"Your services leaves Today for
 * the Hub's Tools; Go live and Open booth come back as Today rows on the event day"*). From the very service entries
 * the Hub's Tools draw (`homeServices`) — the state line is theirs ("On", "Payment sent …"); nothing is read again.
 * Live stream only once it is the couple's (owned); the video booth when owned or open (it records free).
 */
export function eventDayRows(i: { eventId: string; services: readonly HomeService[]; isDay: boolean; liveController: boolean }): EventTodayAsk[] {
  if (!i.isDay) return [];
  const rows: EventTodayAsk[] = [];
  const live = i.services.find((s) => s.key === 'live')?.paid;
  if (live && live.state === 'owned') {
    const href = i.liveController ? liveStudioControlPath(i.eventId) : live.href;
    rows.push({ key: 'day:live', title: 'Go live', line: `Live stream · ${glanceLineText(live.line)}`, icon: 'live', href, page: 'Live stream', door: { label: 'Go live', href } });
  }
  const booth = i.services.find((s) => s.key === 'booth')?.paid;
  if (booth && (booth.state === 'owned' || booth.state === 'open')) {
    const words = glanceLineText(booth.line);
    rows.push({ key: 'day:booth', title: 'Open the video booth', line: words ? `Video booth · ${words}` : 'Video booth', icon: 'video', href: booth.href, page: 'Video booth', door: { label: 'Open', href: booth.href } });
  }
  return rows;
}

/** The list's head: "Needs you today" with its count, or "You're done for today" once every row is done (drawing T3). */
export function eventTodayHead(t: Pick<EventToday, 'allDone' | 'listCount'>): { words: string; count: number | null } {
  if (t.allDone) return { words: 'You’re done for today', count: null };
  return { words: 'Needs you today', count: t.listCount > 0 ? t.listCount : null };
}

/** The card's count line: "8 things need you" · "1 thing needs you" · calm · or said when a read failed. */
export function eventTodayNeedWords(t: Pick<EventToday, 'count' | 'unread'>): { figure: string | null; words: string } {
  if (t.count > 0) return { figure: `${n(t.count)} ${t.count === 1 ? 'thing' : 'things'}`, words: t.count === 1 ? 'needs you' : 'need you' };
  if (t.unread) return { figure: null, words: 'Part of Today couldn’t load' };
  return { figure: null, words: 'Nothing needs you today' };
}

/**
 * 🔢 MY HOME'S "N NEED YOU" (owner-approved 2 Dec 2026, `prototypes/my_home_simpler_2026-12-02/` Q4: *the SAME number
 * as that event's own Today list*) — the card's own figure (`count`), worded by `eventTodayNeedWords` on the event page.
 * A Today that holds nothing to do but could not read part of itself is 'unread' ("Couldn't read Today"), never 0.
 */
export function eventTodayNeedYou(t: Pick<EventToday, 'count' | 'unread'>): number | 'unread' {
  if (t.count > 0) return t.count;
  return t.unread ? 'unread' : 0;
}

/**
 * 🔢 THE MAST'S THREE NUMBERS (owner 1 Dec 2026, answers 1 · 2: *"the event card shrinks to a name strip + one line of
 * numbers"* — days left · guests coming · amount to pay). Since 3 Dec 2026 (DECISION_LOG "OWNER — TODAY, PLANNED
 * SIMPLY", drawing `prototypes/today_planners_2026-12-03/` v7) they are the TOP ROW of the band's one frosted panel of
 * five facts, and the three the pinned row carries on a phone. Each is a door — days → the Date Finder (the countdown's
 * own door; a helper's Event Details) · coming → Guests, filtered · to pay → Budget — and each is read from the reader
 * Home already ran, never computed here:
 *
 *   · days   — `control.countdown` (`homeFacts`), the countdown's own figure and words;
 *   · coming — `control.guests.coming` (`rosterStats().yes`, the Guests summary's own "attending");
 *   · to pay — `control.budget.owingPhp` (`resolveEventMoney` via the page's one money read), pesos by `lib/php.ts`.
 *
 * A number the viewer may not see (no guest list, a budget not shared) is ABSENT; a read that FAILED says "Couldn't
 * read", never 0 and never ₱0.
 *
 * Every fact carries its words three ways, all from the one read: `value` over `label` in the panel ("14" / "days to
 * go"), `short` on the phone's pinned row ("14 d"), and `figure` + `words` as one line on the desktop's pinned row
 * ("14 days").
 */
export type EventTodayNumber = {
  key: 'days' | 'coming' | 'pay' | 'next' | 'plan';
  figure: string | null;
  words: string;
  /** The panel's big line ("14" · "₱1,533,500" · "Hair & makeup · 6:00 AM" · "Couldn’t read"). */
  value: string;
  /** The panel's small line under it ("days to go" · "next on the schedule" · "your plan"). */
  label: string;
  /** The phone's pinned row ("14 d" · "211" · "₱1.53M"). */
  short: string;
  /** The fact's page. null = no door here (the iPhone app where Apple does not sell: the plan has no screen to open). */
  href: string | null;
  unread?: boolean;
  /** The figure as a number, so it COUNTS to its value through the one engine (owner 2026-10-07, H2 — `Count`). */
  count?: { value: number; format: 'int' | 'peso' };
  /** 🕯 The event whose days are counting down — Day turns plays for it (the countdown's own, motion standard § 9 ⑤). */
  turnFor?: string;
  /** The glyph in front of the panel's value — the schedule's calendar, the plan's star. */
  icon?: 'cal' | 'plan';
};

const UNREAD_VALUE = 'Couldn’t read';

export function eventTodayNumbers(control: HomeControlInput): EventTodayNumber[] {
  const e = control.eventId;
  const c = control.countdown;
  const out: EventTodayNumber[] = [];
  const daysHref = c.door ?? countdownDoor(e);
  if (!c.hasDate && c.month) {
    // 📅 Only the month (or the year) is known: said, and what is still open is the day.
    out.push({ key: 'days', figure: null, words: c.month, value: c.monthShort ?? c.month, label: c.door ? 'event details' : / months$/.test(c.monthShort ?? '') ? 'to pick from' : 'pick the day', short: c.monthShort ?? c.month, href: daysHref });
  } else if (!c.hasDate) {
    // A helper's door is Event Details (they never pick the date); the couple's is the Date Finder.
    out.push({ key: 'days', figure: null, words: 'No date yet', value: 'No date', label: c.door ? 'event details' : 'find a date', short: 'No date', href: daysHref });
  } else if (c.days !== null && c.days < 0) {
    // ✓ After the day: "Done", and the day it was — never a negative count.
    out.push({ key: 'days', figure: 'Done', words: c.short ?? '', value: 'Done', label: c.short ?? 'the day has passed', short: 'Done', href: daysHref });
  } else if (c.days !== null && /^\d/.test(c.value)) {
    out.push({
      key: 'days',
      figure: n(c.days),
      words: c.days === 1 ? 'day' : 'days',
      value: n(c.days),
      label: c.label,
      short: `${n(c.days)} d`,
      href: daysHref,
      count: { value: c.days, format: 'int' },
      ...(/to go$/.test(c.label) ? { turnFor: e } : {}),
    });
  } else out.push({ key: 'days', figure: c.value, words: /to go$/.test(c.label) ? '' : c.label, value: c.value, label: c.label, short: c.value, href: daysHref });
  const g = control.guests;
  if (g === 'unread') out.push({ key: 'coming', figure: null, words: 'Couldn’t read guests', value: UNREAD_VALUE, label: 'guests', short: UNREAD_VALUE, href: `/dashboard/${e}/guests`, unread: true });
  else if (g) out.push({ key: 'coming', figure: n(g.coming), words: 'coming', value: n(g.coming), label: 'coming', short: n(g.coming), href: `/dashboard/${e}/guests?q=coming`, count: { value: g.coming, format: 'int' } });
  const b = control.budget;
  if (b === 'unread') out.push({ key: 'pay', figure: null, words: 'Couldn’t read the budget', value: UNREAD_VALUE, label: 'the budget', short: UNREAD_VALUE, href: budgetPageHref(e), unread: true });
  else if (b) out.push({ key: 'pay', figure: formatPhpRounded(b.owingPhp), words: 'to pay', value: formatPhpRounded(b.owingPhp), label: 'to pay', short: formatPhpCompact(b.owingPhp), href: budgetPageHref(e), count: { value: b.owingPhp, format: 'peso' } });
  return out;
}

/** The event's held plan as the ONE reader gives it (`readEventPlanHeld`: "Free Event" · "Event Plus" · …; null = the
 *  read failed), and the plan screen it opens (null = none here — the iPhone app where Apple does not sell). */
export type EventTodayPlan = { held: { key: string; name: string } | null; href: string | null };

/**
 * 📅⭐ THE PANEL'S SECOND ROW (owner 3 Dec 2026, "TODAY, PLANNED SIMPLY"): what is next on the schedule, and your plan.
 *
 *   · next — from the chapters Home's schedule read already holds (`readHomeSchedule` → `homeScheduleFrom`, the venue's
 *     time zone), always true:
 *       no chapters             → "Start your schedule";
 *       none keeps a clock yet  → "N chapters need a time";
 *       one is running now      → "<label> · until <end>" (on the day), labelled "on now";
 *       one is coming           → "<label> · <time>", labelled "next on the schedule";
 *       every one has passed    → "How the day ran".
 *     A viewer the schedule is not read for has no fact; a failed read says "Couldn't read".
 *   · plan — the held plan's name, "Free Event" with none paid (`FREE_EVENT_NAME`, via the one reader); never a price.
 *
 * Both open their planner: the Schedule Planner, the plan screen (Event services).
 * 🔒 lib/today-glance.test.ts
 */
export function eventTodayPlanFacts(control: HomeControlInput, plan?: EventTodayPlan | null): EventTodayNumber[] {
  const e = control.eventId;
  const out: EventTodayNumber[] = [];
  const s = control.schedule;
  const schedHref = schedulePageHref(e);
  const sched = (value: string, label: string, figure: string | null, words: string): EventTodayNumber => ({ key: 'next', figure, words, value, label, short: value, href: schedHref, icon: 'cal' });
  if (s === 'unread') out.push({ ...sched(UNREAD_VALUE, 'the schedule', null, 'Couldn’t read the schedule'), unread: true });
  else if (s) {
    const now = s.now[0];
    const next = s.next[0];
    if (s.chapters === 0) out.push(sched('Start your schedule', 'schedule', null, 'Start your schedule'));
    else if ((s.untimed ?? 0) >= s.chapters) {
      const words = `${n(s.chapters)} ${s.chapters === 1 ? 'chapter needs' : 'chapters need'} a time`;
      out.push(sched(words, 'schedule', null, words));
    } else if (now) out.push(sched(now.until ? `${now.k} · until ${now.until}` : now.k, 'on now', 'Now', now.k));
    else if (next) out.push(sched(next.clock ? `${next.k} · ${next.clock}` : next.k, 'next on the schedule', next.clock ?? null, next.k));
    else out.push(sched('How the day ran', 'schedule', null, 'How the day ran'));
  }
  if (plan) {
    const name = plan.held?.name ?? null;
    out.push(
      name === null
        ? { key: 'plan', figure: null, words: 'Couldn’t read your plan', value: UNREAD_VALUE, label: 'your plan', short: UNREAD_VALUE, href: plan.href, unread: true, icon: 'plan' }
        : { key: 'plan', figure: null, words: name, value: name, label: 'your plan', short: name, href: plan.href, icon: 'plan' },
    );
  }
  return out;
}
