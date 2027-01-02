/**
 * 🎂 WHO AN EVENT'S NAME IS ABOUT (the birthday walk, 2 Jan 2027).
 *
 * Setnayan itself writes a birthday's name as a sentence — "Lola Rosa turns 80", "Mika’s birthday"
 * (`eventNameExample`, lib/onboarding/asked-once.ts) — and the guest's pages then spoke to that whole title as if it
 * were a person: "Tell Mika Santos turns 7 the story?" on the camera, "Mika Santos turns 7 invites you to celebrate" on
 * the cover, "Mika Santos turns 7’s birthday" in the invite message.
 *
 * READ FROM THE TITLE, NEVER GUESSED: only the shapes below name a person; anything else is null and the caller keeps
 * the words it already had. No lookbehind in the patterns — this file is in the camera's bundle, and an older iPhone
 * refuses the whole script over one.
 */
const OCCASION = '(?:\\d{1,3}(?:st|nd|rd|th)|birthday|debut|christening|baptism|binyag|graduation|wedding|anniversary)';

const TURNS = /^(.+?)\s+(?:turns|is turning)\s+\d{1,3}\b.*$/i;
const AT_AGE = /^(.+?)\s+at\s+\d{1,3}$/i;
const POSSESSIVE = new RegExp(`^(.+?)['’]s\\s+(?:.*\\s)?${OCCASION}\\b.*$`, 'i');
const POSSESSIVE_AFTER_S = new RegExp(`^(.+?s)['’]\\s+(?:.*\\s)?${OCCASION}\\b.*$`, 'i');

const NOBODY_NAMED = /^(?:our|my|the|a|an|your)\b/i;
const HAS_OCCASION = new RegExp(`\\b${OCCASION}\\b`, 'i');

/** "Lola Rosa turns 80" · "Ate Joy at 30" · "Mika’s 7th Birthday" → the person; null when the name is no such title. */
export function personInEventName(name: string | null | undefined): string | null {
  const n = (name ?? '').trim();
  for (const shape of [TURNS, AT_AGE, POSSESSIVE, POSSESSIVE_AFTER_S]) {
    const who = shape.exec(n)?.[1]?.trim();
    if (who) return NOBODY_NAMED.test(who) ? null : who;
  }
  return null;
}

/**
 * Is this the EVENT's own title ("Mika Santos turns 7", "Our Birthday"), so that it cannot be the one inviting?
 * "Ate Joy at 30" stays a person: that name has always read as the host's (`invitationLine`).
 */
export function isEventTitle(name: string | null | undefined): boolean {
  const n = (name ?? '').trim();
  return TURNS.test(n) || HAS_OCCASION.test(n);
}

/** "Mika’s" · "the hosts’" — a name that ends in s takes the mark alone, the house style. */
export function possessiveName(name: string): string {
  return /s$/i.test(name) ? `${name}’` : `${name}’s`;
}

/** "the hosts" opens a sentence as "The hosts"; a name already has its capital. */
export function openingASentence(name: string): string {
  return name.replace(/^the /, 'The ');
}
