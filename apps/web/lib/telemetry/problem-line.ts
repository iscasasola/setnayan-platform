/**
 * Problems · ONE PLAIN LINE per issue (owner 2026-10-02): e.g.
 *
 *     Send my reply button on the guest invitation — no answer · 6 times today · 1 in 40
 *
 * what was pressed · where · what went wrong · how often today · how often it
 * fails out of every try. The trace sits under it on the page; this line is for
 * a person, so it carries no code words where a plain one exists.
 *
 * Pure module.
 */

import type { FaultKind } from '@/lib/telemetry/fault-normalize';
import { formatCount } from '@/lib/format-number';

/** Route pattern → the name a person would use. First match wins; order matters. */
const PAGE_NAMES: ReadonlyArray<[RegExp, string]> = [
  [/^\/\[slug\]\/invite/, 'the guest invitation'],
  [/^\/\[slug\]\/welcome/, 'the guest welcome page'],
  [/^\/\[slug\]/, "the event's public page"],
  [/^\/dashboard\/[^/]+\/launch/, 'the Maker'],
  [/^\/dashboard\/[^/]+\/guests/, 'the guest list'],
  [/^\/dashboard\/[^/]+\/budget/, 'the budget'],
  [/^\/dashboard\/[^/]+\/vendors/, "the couple's suppliers"],
  [/^\/dashboard\/[^/]+\/seating/, 'the seating plan'],
  [/^\/dashboard\/[^/]+\/orders/, 'orders'],
  [/^\/dashboard\/[^/]+\/website/, 'the Event Hub editor'],
  [/^\/dashboard\/(?:\[id\]|\[eventId\])(?:\/|$)/, 'the event dashboard'],
  [/^\/dashboard/, 'the account dashboard'],
  [/^\/vendor-dashboard\/messages/, 'supplier messages'],
  [/^\/vendor-dashboard\/services/, "the supplier's service cards"],
  [/^\/vendor-dashboard\/shop/, "the supplier's shop"],
  [/^\/vendor-dashboard/, 'the supplier dashboard'],
  [/^\/onboarding/, 'create-an-event'],
  [/^\/admin/, 'admin'],
  [/^\/login/, 'sign in'],
  [/^\/signup/, 'sign up'],
  [/^\/explore|^\/marketplace/, 'browse suppliers'],
  [/^\/api\//, 'a background request'],
  [/^\/$/, 'the home page'],
];

export function pageName(path: string | null | undefined): string | null {
  if (!path) return null;
  const p = path.split('#')[0]!;
  for (const [re, name] of PAGE_NAMES) if (re.test(p)) return name;
  // F-A-16 (admin walk 13 Nov 2026): an unnamed route never prints its code placeholders ("/u/[name]/[id]") — each
  // bracketed part reads as "…", so the address stays recognisable without the code words.
  return p.replace(/\[\.{0,3}[^\]]+\]/g, '…');
}

const KIND_WORDS: Record<FaultKind, string> = {
  BUTTON_FAIL: 'did not work',
  SUPABASE_SAVE_ERROR: 'did not save',
  BLANK_FALLBACK: 'showed an empty fallback',
  OTHER: 'failed',
  SERVER_THROWN: 'broke on the server',
  ACTION_RETURNED_ERROR: 'said it failed',
  DB_WRITE_REFUSED: 'could not save',
  DB_READ_REFUSED: 'could not load',
  DB_ZERO_ROW: '"saved" but nothing changed',
  DB_UNREACHABLE: 'the database did not answer',
  BUTTON_TIMEOUT: 'no answer',
  UPLOAD_STALLED: 'upload stopped moving',
  PAGE_CRASH: 'the page crashed',
  DEAD_END: 'led nowhere',
  DEAD_TAP: 'tap did nothing',
  RAGE_TAP: 'tapped again and again',
  DROP_OFF: 'most people stop here',
};

export function kindWords(kind: string): string {
  return KIND_WORDS[kind as FaultKind] ?? 'failed';
}

/** "app/[slug]/actions.ts#submitRsvp" → "submit rsvp". */
/**
 * ✍ F-A-16 (admin walk, round 2): a Problems line is read by a person, never a programmer. Code names become words —
 * camelCase and snake_case split, a template placeholder ("[name]") reads "…", and the product's word for a vendor is
 * "supplier" (never "vendor", owner).
 */
export function plainWords(raw: string): string {
  return raw
    .replace(/\[\.{0,3}[^\]]+\]/g, '…')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\bvendors\b/gi, 'suppliers')
    .replace(/\bvendor\b/gi, 'supplier')
    .replace(/\s+/g, ' ')
    .trim();
}

const cap = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);

function actionWords(action: string): string {
  const name = action.includes('#') ? action.slice(action.lastIndexOf('#') + 1) : action;
  return cap(plainWords(name).toLowerCase());
}

/**
 * ✍ RW-285d (live walk, 14 Nov 2026): the verb comes from the CALL, not from the fault's kind. Before, every write
 * kind read "Saving the …" — "Saving the samahan stories" for a DELETE, "Saving the refresh bottleneck signals" for a
 * background refresh, and a refused `get_…` read said it could not SAVE. A call's own verb is the truest word we have.
 */
type DataVerb = 'Loading' | 'Removing' | 'Refreshing' | 'Checking' | 'Saving';
const CALL_VERBS: ReadonlyArray<[RegExp, DataVerb]> = [
  [/^(get|list|read|fetch|count|search|find|load|lookup)\b\s*/i, 'Loading'],
  [/^(delete|remove|clear|purge)\b\s*/i, 'Removing'],
  [/^(refresh|recompute|rebuild)\b\s*/i, 'Refreshing'],
  [/^(detect|check|verify|scan)\b\s*/i, 'Checking'],
  [/^(set|save|upsert|insert|update|create|add|record|bump|mark)\b\s*/i, 'Saving'],
];

/** "GET event_vendors" → "Loading the event suppliers"; "POST rpc/refresh_bottleneck_signals" → "Refreshing the bottleneck signals". */
export function dataSubject(action: string, kind: string): { verb: DataVerb; text: string } {
  const method = /^([A-Z]+)\s+/.exec(action)?.[1] ?? '';
  const target = plainWords(action.replace(/^[A-Z]+\s+/, '').replace(/^rpc\//, '')).toLowerCase();
  const byCall = CALL_VERBS.find(([re]) => re.test(target));
  const verb: DataVerb = byCall
    ? byCall[1]
    : method === 'DELETE'
      ? 'Removing'
      : kind === 'DB_READ_REFUSED' || /^(GET|HEAD)$/.test(method)
        ? 'Loading'
        : 'Saving';
  const what = byCall ? target.replace(byCall[0], '') : target;
  return { verb, text: `${verb} ${what ? `the ${what}` : 'data'}` };
}

/** What went wrong, in words that agree with the verb ("Loading … — could not load", never "could not save"). */
function dataOutcome(verb: DataVerb, kind: string): string {
  if (kind === 'DB_ZERO_ROW') return verb === 'Removing' ? 'nothing was there to remove' : kindWords(kind);
  if (kind === 'DB_READ_REFUSED' || kind === 'DB_WRITE_REFUSED') {
    if (verb === 'Loading') return 'could not load';
    if (verb === 'Removing') return 'could not remove';
    if (verb === 'Refreshing') return 'could not refresh';
    if (verb === 'Checking') return 'could not check';
    return 'could not save';
  }
  return kindWords(kind);
}

/**
 * ✍ RW-285d: a tapped thing's label once captured an avatar's initial glued to the name ("IIndalecio Casasola") —
 * `textContent` joins a hidden "I" and "Indalecio" with no space. The capture now skips hidden text
 * (`labelOf`, fault-observer.ts); rows already stored are mended here, on display.
 */
export function mendLabel(raw: string): string {
  return raw.replace(/^([A-Z])\1(?=[a-z])/, '$1');
}

/**
 * ✍ The same mend for a stored ACTION ("/dashboard · IIndalecio Casasola" — the label sits after the page), shown in
 * the Problems row's expanded "What" (admin walk, 15 Nov 2026). Every word that opens with a doubled capital before a
 * lower-case letter loses the extra one; the stored row is untouched (display only).
 */
export function mendAction(raw: string): string {
  return raw.replace(/(^|[\s·:>/(])([A-Z])\2(?=[a-z])/g, '$1$2');
}

const DEAD_END_WORDS: Record<string, string> = {
  not_found: 'a missing page',
  forwarded: 'an old address that forwards elsewhere',
  missing_section: 'a section that is not on the page',
};

/**
 * 🔑 A GUEST'S PERSONAL LINK THAT DID NOT LAND (live, Admin › Problems, Dec 2026: "A link — led to a missing page",
 * 8 times, came back ×3). Those rows are not a tapped link at all: the server records a personal-link visit that did
 * not reach the invitation (`passHopMissFault`, lib/guest-pass-hop.ts — `DEAD_END · guest-pass-hop#<rule>`, no `page`
 * in its trace), and the line read it as a link to a missing page, with nowhere and no address. It now says what
 * happened and where, from the rule (the same route templates as `MISS_PATH` there).
 * 🔒 lib/telemetry/a-personal-link-miss-says-what-it-is.test.ts
 */
const PASS_HOP_MISS: Record<string, { page: string; words: string }> = {
  'enter:no-key': { page: '/[slug]/invite/enter', words: 'did not open their invitation (the link carried no key)' },
  'enter:guest-gone': { page: '/[slug]/invite/enter', words: 'did not open their invitation (they are no longer on the list)' },
  'redeem:missing': { page: '/[slug]/redeem', words: 'did not open their invitation (the link had no code)' },
  'redeem:unknown-token': { page: '/[slug]/redeem', words: 'did not open their invitation (the code is not known)' },
  'reentry:refused': { page: '/[slug]/redeem', words: 'did not open their invitation (the re-entry code was refused)' },
  'reply:rekey': { page: '/[slug]/invite/reply', words: 'reached the reply with no pass for this event' },
  'reply:door': { page: '/[slug]/invite/reply', words: 'reached the reply with no pass for this event' },
};

export type ProblemLineInput = {
  kind: string;
  action: string;
  label: string | null;
  page: string | null;
  dayCount: number;
  dayDate: string | null;
  today: string;
  /** failures ÷ (successes + failures) today for this action, when both are known. */
  failures?: number;
  successes?: number;
};

/** "1 in 40" — or null when there is no success count to compare with. */
export function oneIn(failures: number | undefined, successes: number | undefined): string | null {
  if (!failures || failures <= 0 || successes === undefined || successes <= 0) return null;
  const n = Math.round((failures + successes) / failures);
  return n <= 1 ? 'every time' : `1 in ${formatCount(n)}`;
}

/** The kinds a person's press produces — the only ones whose label is the thing they pressed. */
const PRESS_KINDS: ReadonlySet<string> = new Set(['BUTTON_FAIL', 'BUTTON_TIMEOUT', 'ACTION_RETURNED_ERROR', 'DEAD_TAP', 'RAGE_TAP']);

/**
 * A thrown request error's action is the recorder's own shorthand (`shapeRequestError`, request-error-shape.ts):
 * "render /[slug]/invite", "route /api/x", "action@/dashboard/[eventId]/guests". Said as what a person was doing.
 * Null for any other shape (a named action, a call site), which the general path words. The address stays beside a
 * named page: several routes share one name, and each is its own row.
 */
function serverSubject(action: string): string | null {
  const m = /^(render|route|middleware|proxy)\s+(\S+)$/.exec(action);
  if (m) return m[1] === 'route' ? `A background request (${address(m[2]!)})` : `Opening ${placeWithAddress(m[2]!)}`;
  const at = /^action@(\S+)$/.exec(action);
  if (at) return `An action on ${placeWithAddress(at[1]!)}`;
  return null;
}

const address = (route: string) => route.split('#')[0]!.replace(/\[\.{0,3}[^\]]+\]/g, '…');

/** "the seating plan (/dashboard/…/seating)" — a named page with its address; an unnamed one is its address alone. */
function placeWithAddress(route: string | null): string | null {
  const name = pageName(route);
  if (!name || !route) return name;
  const at = address(route);
  return name === at ? name : `${name} (${at})`;
}

export function problemLine(i: ProblemLineInput): string {
  const where = pageName(i.page);
  let subject: string;
  let outcome = kindWords(i.kind);
  if (i.kind === 'DEAD_END' && i.action.startsWith('guest-pass-hop#')) {
    const rule = i.action.slice('guest-pass-hop#'.length);
    const miss = PASS_HOP_MISS[rule];
    const on = pageName(i.page ?? miss?.page);
    return tail(`A guest's personal link${on ? ` on ${on}` : ''} — ${miss?.words ?? 'did not open their invitation'}`, i);
  }
  if (i.kind === 'DEAD_END') {
    const reason = /^(not_found|forwarded|missing_section)\b/.exec(i.action)?.[1] ?? 'not_found';
    const rawTo = /\s(\S+)\s←/.exec(i.action)?.[1];
    const to = rawTo ? rawTo.replace(/\[\.{0,3}[^\]]+\]/g, '…') : rawTo;
    subject = `A link${to ? ` to ${to}` : ''}${where ? ` on ${where}` : ''}`;
    const head = `${subject} — led to ${DEAD_END_WORDS[reason] ?? 'nowhere'}`;
    return tail(head, i);
  }
  if (i.kind === 'DROP_OFF') {
    return tail(`${plainWords(i.label ?? i.action)} — ${kindWords(i.kind)}`, i);
  }
  if (i.kind === 'PAGE_CRASH') {
    // A crash has no pressed thing: its action is "uncaught <route>" / "crash <boundary>" and its label an error
    // boundary's own name ("dashboard error screen") — the line names the PAGE that crashed. The two recorders keep
    // their own words, and a named page keeps its address, so two rows never read as one sentence (`mergeSameProblem`
    // keys on the action, which the line no longer prints).
    const route = i.page ?? /^uncaught\s+(\S+)/.exec(i.action)?.[1] ?? null;
    const boundary = /^crash\s/.test(i.action) || /error screen$/i.test(i.label ?? '');
    return tail(`${cap(placeWithAddress(route) ?? 'a page')} — ${boundary ? 'crashed to its error screen' : outcome}`, i);
  }
  const thrown = i.kind === 'SERVER_THROWN' && !i.label ? serverSubject(i.action) : null;
  if (thrown) return tail(`${thrown} — ${outcome}`, i);
  if (i.label) {
    const l = plainWords(mendLabel(i.label));
    // Only a kind that comes from a PRESS names a button; a recorder's own description ("File upload", "Checkout
    // would overcharge the displayed price") is not one and never reads "… button".
    subject = /\b(button|link)$/i.test(l) || !PRESS_KINDS.has(i.kind) ? l : `${l} button`;
  } else if (i.kind.startsWith('DB_')) {
    const d = dataSubject(i.action, i.kind);
    const head = `${d.text}${where ? ` on ${where}` : ''} — ${dataOutcome(d.verb, i.kind)}`;
    return tail(head, i);
  } else if (i.action.includes('#')) {
    subject = actionWords(i.action);
  } else {
    subject = plainWords(i.action);
  }
  const head = `${subject}${where && !subject.includes(where) ? ` on ${where}` : ''} — ${outcome}`;
  return tail(head, i);
}

function tail(head: string, i: ProblemLineInput): string {
  const parts = [head];
  const today = i.dayDate === i.today ? i.dayCount : 0;
  parts.push(today === 1 ? 'once today' : `${formatCount(today)} times today`);
  const rate = oneIn(i.failures, i.successes);
  if (rate) parts.push(rate);
  return parts.join(' · ');
}
