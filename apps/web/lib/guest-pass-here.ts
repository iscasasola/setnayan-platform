/**
 * 🔖 A PASS COUNTS ONLY WITH ITS COMPANION (27 Dec 2026).
 *
 * The guest pass lives in a cookie no script can touch, so only our server can take it away. Beside it the server now
 * writes one small cookie per event that the page MAY remove. A pass sealed as having one (`h`, lib/guest-session.ts)
 * answers for nobody once it is gone, on whichever address the next request arrives.
 *
 *   · Removing is the only thing a script can do with it. A cookie a script WRITES is cut to seven days by Safari; one
 *     that is GONE stays gone, for as long as the pass could have lived.
 *   · Its value belongs to that pass alone, so another guest's pass brings its own, and an old value opens nothing.
 *   · It names the event and nobody: the value is a one-way seal.
 *   · A page that was already on its way at the press may bring pass and companion back with it. For a day the value just
 *     ended is therefore written down (`setnayan_left_…`, by the page and by the sign-out route alike): that pass counts
 *     for nobody either. Its guest's own link takes the note away.
 *
 * Pure but for `endPassHere` (the page's own hand). 🔒 `lib/a-pass-counts-with-its-companion.test.ts`.
 */
export const PASS_HERE_PREFIX = 'setnayan_here_';

export const PASS_LEFT_PREFIX = 'setnayan_left_';
/** Longer than any answer can be on its way. */
export const PASS_LEFT_SECONDS = 24 * 60 * 60;

export const passHereName = (eventId: string) => PASS_HERE_PREFIX + eventId;
export const passLeftName = (eventId: string) => PASS_LEFT_PREFIX + eventId;

export async function passHereValue(pass: { guest_id: string; event_id: string; qr_token: string }): Promise<string> {
  const words = new TextEncoder().encode(`setnayan pass here|${pass.event_id}|${pass.guest_id}|${pass.qr_token}`);
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', words));
  return Array.from(sum.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The note after "This isn't me": the pass ended on this phone, but not by the person it stands for. It keeps a late page
 * from bringing the pass back like the other one, and nothing further follows from it.
 */
export const notTheirPress = (value: string) => `${value}-other`;

/** Is this press a guest sign-out that goes through now? (The Me button's own first press only asks: `data-asked`.) */
export function signsOutNow(form: HTMLFormElement): boolean {
  return /^\/(?!auth\/).+\/sign-out$/.test(form.getAttribute('action') ?? '') && !(form.hasAttribute('data-sign-out') && form.dataset.asked !== '1');
}

/**
 * The person confirmed: from here on this event's pass counts for nobody. False when it cannot be promised — the
 * companion was not there, or the browser would not let it go.
 */
export function endPassHere(eventId: string, doc: { cookie: string } = document): boolean {
  const name = `${passHereName(eventId)}=`;
  const there = () => doc.cookie.split('; ').find((c) => c.startsWith(name));
  try {
    const mine = there();
    if (!mine) return false;
    doc.cookie = `${passLeftName(eventId)}=${mine.slice(name.length)}; Max-Age=${PASS_LEFT_SECONDS}; Path=/; Secure; SameSite=Lax`;
    doc.cookie = `${passHereName(eventId)}=; Max-Age=0; Path=/; Secure; SameSite=Lax`;
    return !there();
  } catch {
    return false;
  }
}
