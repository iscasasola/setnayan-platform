/**
 * lib/kwento-invite.ts — 💌 WHEN THE GUEST CAMERA ASKS FOR A KWENTO.
 *
 * Owner, 1 Dec 2026 (walkthrough 4): the story box that opened by itself after every guest photo was "disturbing if
 * the app is working fine" — "this is not a report this is a kwento moment for the people to share the
 * host/couple/celebrant". Variant A, approved with the drawing `kwento-variant-a-2026-12-01.html` ("1a 2a 3 ok"):
 * after a shot, a SMALL invite in the controls stack (never over the viewfinder, never moving the shutter); a tap
 * opens the composer in a half sheet; nothing opens a keyboard unless the guest taps.
 *
 * The re-show rule (approved as proposed):
 *   · the first eligible photo of a visit shows the invite;
 *   · after that at most once every 5 shots AND never within 3 minutes of the last invite;
 *   · a dismiss (✕) waits 10 shots AND 10 minutes; a second dismiss ends the invites for the visit;
 *   · left alone it leaves after 8 s; three ignored in a row count as one dismiss;
 *   · after a story is sent, no invite for the next 5 shots;
 *   · never while recording, while tagging, in a burst (a shot within 2 s of the last), or when credits ran out.
 *
 * Pure — no I/O, no clock of its own. Held by `kwento-is-a-small-invite.test.ts`.
 */
import { isEventTitle, openingASentence, personInEventName } from '@/lib/person-in-event-name';


export const KWENTO_INVITE_EVERY_SHOTS = 5;
export const KWENTO_INVITE_GAP_MS = 3 * 60_000;
export const KWENTO_DISMISS_WAIT_SHOTS = 10;
export const KWENTO_DISMISS_WAIT_MS = 10 * 60_000;
export const KWENTO_DISMISSALS_END_VISIT = 2;
export const KWENTO_INVITE_LIFE_MS = 8_000;
export const KWENTO_IGNORED_IS_A_DISMISS = 3;
export const KWENTO_AFTER_SENT_SHOTS = 5;
export const KWENTO_BURST_MS = 2_000;

export type KwentoInviteMemory = {
  /** Invites shown this visit. */
  shown: number;
  /** Shots since the last invite (counted when the next shot arrives). */
  shotsSince: number;
  /** When the last invite showed. */
  lastAt: number | null;
  /** When the last shot arrived (a burst is a shot within KWENTO_BURST_MS of it). */
  lastShotAt: number | null;
  /** Shots that must pass before the next invite (a dismiss, a sent story). */
  holdShots: number;
  /** No invite before this time (a dismiss). */
  holdUntil: number;
  /** ✕ pressed (or three ignores) this visit. */
  dismissals: number;
  /** Invites that left by themselves in a row. */
  ignoredInRow: number;
};

export const KWENTO_INVITE_START: KwentoInviteMemory = {
  shown: 0,
  shotsSince: 0,
  lastAt: null,
  lastShotAt: null,
  holdShots: 0,
  holdUntil: 0,
  dismissals: 0,
  ignoredInRow: 0,
};

/** Why this shot may not carry an invite, whatever the counts say. */
export type KwentoShotBlockers = {
  recording: boolean;
  tagging: boolean;
  outOfCredits: boolean;
};

/** A saved photo arrived: does it carry the invite? Returns the memory to keep either way. */
export function kwentoInviteOnShot(
  m: KwentoInviteMemory,
  nowMs: number,
  blockers: KwentoShotBlockers,
): { show: boolean; memory: KwentoInviteMemory } {
  const burst = m.lastShotAt !== null && nowMs - m.lastShotAt < KWENTO_BURST_MS;
  const shotsSince = m.shotsSince + 1;
  const held = m.holdShots > 0;
  const next: KwentoInviteMemory = {
    ...m,
    lastShotAt: nowMs,
    shotsSince,
    holdShots: Math.max(0, m.holdShots - 1),
  };
  const no = { show: false, memory: next };
  if (m.dismissals >= KWENTO_DISMISSALS_END_VISIT) return no;
  if (blockers.recording || blockers.tagging || blockers.outOfCredits || burst) return no;
  if (held || nowMs < m.holdUntil) return no;
  if (m.shown > 0) {
    if (shotsSince < KWENTO_INVITE_EVERY_SHOTS) return no;
    if (m.lastAt !== null && nowMs - m.lastAt < KWENTO_INVITE_GAP_MS) return no;
  }
  return { show: true, memory: { ...next, shown: m.shown + 1, shotsSince: 0, lastAt: nowMs } };
}

/** ✕ on the invite (or on the sheet without sending). */
export function kwentoInviteDismissed(m: KwentoInviteMemory, nowMs: number): KwentoInviteMemory {
  return {
    ...m,
    dismissals: m.dismissals + 1,
    holdShots: KWENTO_DISMISS_WAIT_SHOTS,
    holdUntil: nowMs + KWENTO_DISMISS_WAIT_MS,
    ignoredInRow: 0,
  };
}

/** The invite left by itself after KWENTO_INVITE_LIFE_MS. Three in a row are one dismiss. */
export function kwentoInviteIgnored(m: KwentoInviteMemory, nowMs: number): KwentoInviteMemory {
  const ignoredInRow = m.ignoredInRow + 1;
  if (ignoredInRow >= KWENTO_IGNORED_IS_A_DISMISS) return kwentoInviteDismissed(m, nowMs);
  return { ...m, ignoredInRow };
}

/** The guest tapped the invite: they are listening, so the ignored streak ends. */
export function kwentoInviteOpened(m: KwentoInviteMemory): KwentoInviteMemory {
  return { ...m, ignoredInRow: 0 };
}

/** A story was sent: no invite for the next KWENTO_AFTER_SENT_SHOTS shots. */
export function kwentoStorySent(m: KwentoInviteMemory): KwentoInviteMemory {
  return { ...m, holdShots: Math.max(m.holdShots, KWENTO_AFTER_SENT_SHOTS), ignoredInRow: 0 };
}

/**
 * The name the invite speaks to: the person in the event's name ("Lola Rosa turns 80" → Lola Rosa), else the name
 * itself, or "the hosts" when the event has none or its name is only a title ("Our Birthday").
 */
export function kwentoCelebrant(eventName: string | null | undefined, hostsSaid?: string | null): string {
  if (hostsSaid) return hostsSaid;
  const n = (eventName ?? '').trim();
  const who = personInEventName(n);
  if (who) return who;
  return n && n !== 'this event' && !isEventTitle(n) ? n : 'the hosts';
}

/**
 * 🏢 WHO TO SPEAK TO WHEN THE EVENT'S NAME IS NOBODY'S (the company event walk, 2 Jan 2027). A company party, a reunion
 * or a get-together is named for the occasion, so the camera asked "Tell Reyes & Cruz Year-End Party the story?"; a
 * christening is named for the baby, and a wake for the person who died. Those speak to "the hosts" ("the family" at a
 * wake). Null when the name IS the person or the couple the event is for (`organizerIsHonoree`), as on the cover
 * (`invitationLine`).
 */
export function hostsSaidFor(words: { solemn: boolean; twoPeople: boolean; organizerIsHonoree: boolean; theHost: string }): string | null {
  if (words.solemn) return words.theHost;
  return words.twoPeople || words.organizerIsHonoree ? null : 'the hosts';
}

/** Which example the box shows. A seven-year-old's party has no first dance, and nobody laughs in a wake's. */
export type StoryExample = 'dance' | 'party' | 'solemn';
const STORY_EXAMPLES: Readonly<Record<StoryExample, string>> = {
  dance: 'Right after the first dance — hindi mapigil ang tawa…',
  party: 'Right after the group photo — hindi mapigil ang tawa…',
  solemn: 'What this photo means to you…',
};
export function storyExampleFor(words: { solemn: boolean; twoPeople: boolean }): StoryExample {
  if (words.solemn) return 'solemn';
  return words.twoPeople ? 'dance' : 'party';
}

/** The words of the moment (owner-approved drawing, 1 Dec 2026). */
export function kwentoWords(celebrant: string, example: StoryExample = 'dance') {
  // "Ana & Miguel read it first", "The hosts read it first" — and one person "reads" it.
  const reads = /&|,|\band\b|\bhosts\b/i.test(celebrant) ? 'read' : 'reads';
  const Celebrant = openingASentence(celebrant);
  return {
    invite: `Tell ${celebrant} the story?`,
    inviteSub: 'The little story behind this shot',
    sheetTitle: `A story for ${celebrant}`,
    sheetSub: 'About the photo you just took',
    placeholder: STORY_EXAMPLES[example],
    readFirst: `${Celebrant} ${reads} it first. They may share it with your name.`,
    consent: 'OK to share with my name',
    sent: `Sent to ${celebrant}`,
    held: `Sent. ${Celebrant} will review it first.`,
    undone: 'Story taken back',
  };
}
