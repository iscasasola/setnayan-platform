/**
 * Day-of check-in helpers — pure functions, shared by the desk page and its
 * client scanner.
 *
 * A guest's printed/branded QR encodes a URL, not a bare token. The two live
 * formats (both carry guests.qr_token, a 32-char lowercase hex string):
 *   - invitation surfaces (lib/qr.ts):        {appUrl}/{slug}?invite={token}
 *   - seating print pack (seating/print):     {appUrl}/{slug}?g={token}
 * Some hand-typed flows may paste the bare token itself.
 */

const HEX32 = /^[0-9a-f]{32}$/i;

/** Extract a guest qr_token from whatever a QR scan (or paste) produced. */
export function parseGuestQrPayload(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  if (HEX32.test(text)) return text.toLowerCase();
  try {
    const url = new URL(text);
    const token = url.searchParams.get('invite') ?? url.searchParams.get('g');
    if (token && HEX32.test(token)) return token.toLowerCase();
  } catch {
    // not a URL — fall through
  }
  return null;
}

/** Initials for the avatar fallback ("Elena Santos" → "ES"). */
export function guestInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

/**
 * 🚪 THE DOOR'S HEADCOUNT — arrivals AMONG the guests coming, everyone else apart (walk fault W1, 9 Dec 2026).
 *
 * The desk drew "Arrived X / N attending" with X = every check-in (any reply) and N = the attending headcount
 * (`headcountForBasis(…, 'attending')`, the ONE reader). Two different groups: with 1 attending and 2 no-reply, a
 * no-reply guest checking in read "1 / 1 attending" and a FULL bar while the one guest coming had not arrived — and
 * walk-ins could push it past 100%. Now:
 *   · `arrived`  — check-ins of guests whose reply is attending (the same people `expected` counts);
 *   · `apart`    — every other check-in (no reply, maybe, can't come, or not on this desk's list), said on its own line;
 *   · `expected` — the one reader's number, raised only by attending guests this desk learned of after it loaded
 *                  (a late acceptance), so `arrived` can never pass it;
 *   · `progress` — the bar, 0–100.
 * Undo is the same call on the smaller set: both numbers move back together.
 * 🔒 lib/checkin.test.ts
 */
export function arrivalsAmongComing(
  guests: readonly { guestId: string; rsvpStatus: string }[],
  arrivedIds: Iterable<string>,
  expected: number,
): { arrived: number; apart: number; expected: number; progress: number } {
  const coming = new Set<string>();
  for (const g of guests) if (g.rsvpStatus === 'attending') coming.add(g.guestId);
  let arrived = 0;
  let apart = 0;
  for (const id of new Set(arrivedIds)) {
    if (coming.has(id)) arrived += 1;
    else apart += 1;
  }
  const of = Math.max(expected, coming.size);
  const progress = of > 0 ? Math.min(100, Math.round((arrived / of) * 100)) : 0;
  return { arrived, apart, expected: of, progress };
}

/** A code out of the camera's view this long is a NEW scan when it comes back. */
export const CODE_LEFT_VIEW_MS = 1000;
/** The desk's own press this recent is the same visit, not a second one (the ticket is still in the guest's hand). */
export const SAME_VISIT_MS = 5000;

/**
 * 🎟 THE SAME TICKET, SHOWN AGAIN (guest walk, 25 Dec 2026). A ticket already used read "Valid ticket" in green a second
 * time, so a forwarded picture walked in behind its owner. The earlier time, or null when this is the first visit.
 */
export function alreadyArrivedAt(checkedInAt: string | null | undefined, nowMs: number = Date.now()): string | null {
  if (!checkedInAt) return null;
  const at = Date.parse(checkedInAt);
  return Number.isFinite(at) && nowMs - at < SAME_VISIT_MS ? null : checkedInAt;
}
