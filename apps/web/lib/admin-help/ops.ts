/**
 * 🧰 ADMIN "FIND AND HELP ANYONE" — the op names and the one contract every handler answers with.
 *
 * Owner, 11 Dec 2026 (specs DECISION_LOG "ADMIN FIND AND HELP ANYONE", 26 rulings; drawing PR #8983): the planned
 * controls on the person, supplier and event records. They all post to ONE server action,
 * `adminFindAndHelp` (`app/admin/find-and-help-actions.ts`), because the server-action budget had room for two
 * more exports and this build has more than twenty writes. The op's first word says which record it belongs to, and
 * that decides which handler module runs it:
 *
 *   person.*   → `person.server.ts`     (`/admin/users/[userId]`)
 *   supplier.* → `supplier.server.ts`   (`/admin/vendors/[vendorProfileId]`)
 *   event.*    → `event.server.ts`      (`/admin/events/[eventId]`)
 *   viewas.*   → `view-as.server.ts`    (all three records, and the running bar)
 *
 * Pure: no imports with side effects, so the page and the tests can read it.
 */

export const HELP_OP_AREAS = ['person', 'supplier', 'event', 'viewas'] as const;
export type HelpOpArea = (typeof HELP_OP_AREAS)[number];

/** `person.change_email` → `person`. Anything else → null (the dispatcher refuses it). */
export function helpOpArea(op: unknown): HelpOpArea | null {
  if (typeof op !== 'string') return null;
  const m = /^([a-z]+)\.[a-z_]+$/.exec(op);
  if (!m) return null;
  return (HELP_OP_AREAS as readonly string[]).includes(m[1] as string) ? (m[1] as HelpOpArea) : null;
}

/**
 * What a handler answers. The dispatcher redirects to `to` (a path the handler built from a record id it read,
 * never a posted URL). `to` already carries `?saved=<code>` or `?error=<code>` and any `#anchor`.
 */
export type HelpOpResult = { to: string };

/** Build `path?saved=code#anchor` / `path?error=code#anchor`, keeping extra params. */
export function landOn(
  path: string,
  kind: 'saved' | 'error',
  code: string,
  extra: Record<string, string | null | undefined> = {},
  anchor?: string,
): HelpOpResult {
  const sp = new URLSearchParams();
  sp.set(kind, code);
  for (const [k, v] of Object.entries(extra)) if (v) sp.set(k, v);
  return { to: `${path}?${sp.toString()}${anchor ? `#${anchor}` : ''}` };
}

/** A reason is required on every help act (one confirm sheet: reason, what happens, who is told). Trimmed, 3–300. */
export function cleanHelpReason(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.replace(/\s+/g, ' ').trim();
  return s.length >= 3 && s.length <= 300 ? s : null;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
