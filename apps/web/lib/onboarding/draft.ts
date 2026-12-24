/**
 * draft.ts — the onboarding draft kept in this browser, so a refresh loses nothing. One mechanism for the wedding flow,
 * /onboarding/[type] and the Get-together's form (/onboarding/simple): one JSON object per event type, kept 30 days.
 *
 * 🔒 WHOSE IT IS. A signed-in person's draft carries their account id (never an email or a name) and is given back to
 * that account only: another account opens an empty form and the draft is deleted; a signed-out visitor opens an empty
 * form and the draft waits for its owner. Signing out therefore clears nothing here.
 *
 * A draft started signed out has no owner and lives in its own slot (`_signed_out`), so a visitor's typing never
 * overwrites an owner's draft. An account takes it over in one of two ways, and it is that account's from then on:
 *   · it arrives through the flow's own sign-in (`?resume=1`, which Google, Apple, a password and an emailed link all
 *     carry back) — at any age, because an emailed link can be opened days later;
 *   · it opens the same flow within `CLAIM_WITHOUT_HANDOFF_MS` of the last answer (signed in from another door).
 * Any later and it stays where it is, unseen by the account.
 *
 * ⚠ What this cannot tell apart: two people who are both signed out, or a second person who signs in inside that window.
 *
 * Drafts from before owners existed carry no `owner` at all. They count as ownerless, and the first person to open one
 * keeps it, so nobody midway lost work; the last of them is too old to open 30 days after this shipped.
 *
 * Every call survives a browser that refuses storage (private mode, blocked, full): reading says "no draft", writing
 * and forgetting do nothing, and the form works as it would without one.
 */
import { isHandoffFresh } from '@/lib/onboarding/honoree-handoff';

export const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
/** One sitting: how recent a signed-out draft must be for an account that did not come through the flow's sign-in. */
export const CLAIM_WITHOUT_HANDOFF_MS = 30 * 60 * 1000;

export const onboardingDraftKey = (eventType: string): string => `setnayan_onboarding_generic_${eventType}_draft_v1`;
export const signedOutDraftKey = (key: string): string => `${key}_signed_out`;

/** The wedding's draft is dated by `lastSavedAt` (its `startedAt` is when the couple began); every other by `startedAt`. */
type Dated = { v?: 1; startedAt?: number | null; lastSavedAt?: string };
/** `owner`: an account id · null = typed signed out · absent = from before owners existed. */
type Kept<T> = T & { owner?: string | null };

/** The account a draft belongs to. An anonymous session is not an account: that visitor is still signed out. */
export function draftOwnerOf(user: { id: string; is_anonymous?: boolean } | null): string | null {
  return user && !user.is_anonymous ? user.id : null;
}

function savedAt(d: Dated): number {
  if (typeof d.lastSavedAt === 'string') return Date.parse(d.lastSavedAt);
  return d.v === 1 && typeof d.startedAt === 'number' ? d.startedAt : NaN;
}

/** The draft in one slot, or null when there is none, it is too old, or it cannot be read. */
function readSlot<T extends Dated>(slot: string): Kept<T> | null {
  try {
    const raw = localStorage.getItem(slot);
    if (!raw) return null;
    const d = JSON.parse(raw) as Kept<T> | null;
    if (d && Date.now() - savedAt(d) < DRAFT_TTL_MS) return d;
    localStorage.removeItem(slot);
  } catch {
    /* corrupt draft, or no storage — start fresh */
  }
  return null;
}

/** False when the browser did not keep it (full, private mode). */
function writeSlot(slot: string, draft: object): boolean {
  try {
    localStorage.setItem(slot, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function forgetOnboardingDraft(slot: string): void {
  try {
    localStorage.removeItem(slot);
  } catch {
    /* ignore */
  }
}

/** Gives a draft its owner and its slot. The old copy goes only once the new one is really kept. */
function moveDraft<T extends Dated>(from: string, to: string, draft: Kept<T>, owner: string | null): Kept<T> {
  const mine = { ...draft, owner };
  if (writeSlot(to, mine) && from !== to) forgetOnboardingDraft(from);
  return mine;
}

/**
 * The draft this person may see (the rules above), or null.
 * `handoff`: they arrived through the flow's own sign-in (`?resume=1`).
 */
export function readDraftFor<T extends Dated>(key: string, owner: string | null, handoff = false): Kept<T> | null {
  const slot = signedOutDraftKey(key);
  const signedOut = readSlot<T>(slot);
  let mine = readSlot<T>(key);
  const ownerless = mine !== null && typeof mine.owner !== 'string';

  if (owner === null) {
    if (signedOut) return signedOut;
    return mine && ownerless ? moveDraft(key, slot, mine, null) : null;
  }
  if (mine && !ownerless && mine.owner !== owner) {
    forgetOnboardingDraft(key);
    mine = null;
  }
  if (signedOut) {
    const claim = handoff
      ? !mine || savedAt(signedOut) > savedAt(mine)
      : !mine && Date.now() - savedAt(signedOut) < CLAIM_WITHOUT_HANDOFF_MS;
    if (claim) return moveDraft(slot, key, signedOut, owner);
  }
  return mine && ownerless ? moveDraft(key, key, mine, owner) : mine;
}

export function writeDraftFor(key: string, owner: string | null, draft: Dated): void {
  writeSlot(owner === null ? signedOutDraftKey(key) : key, { ...draft, owner });
}

/** Deletes this person's draft — never somebody else's from a signed-out page. */
export function forgetDraftFor(key: string, owner: string | null): void {
  if (owner === null) {
    forgetOnboardingDraft(signedOutDraftKey(key));
    if (typeof readSlot(key)?.owner === 'string') return;
  }
  forgetOnboardingDraft(key);
}

/**
 * One open form's draft. The owner is fixed when the form opens: a session that ends midway must not turn the answers
 * on the screen into an ownerless draft.
 */
export function onboardingDraftFor<T extends Dated>(key: string, owner: string | null) {
  let restored = false;
  let made = false;
  let untouched: string | null = null;
  return {
    read(handoff: boolean): Kept<T> | null {
      const d = readDraftFor<T>(key, owner, handoff);
      restored = d !== null;
      return d;
    },
    keep(draft: T): void {
      if (made) return;
      // A signed-out form nobody has typed in is not a draft: kept, it would be newer than the one an owner left here
      // and take its place at their next sign-in.
      if (owner === null && !restored) {
        const answers = JSON.stringify({ ...draft, startedAt: 0, lastSavedAt: '' });
        untouched ??= answers;
        if (answers === untouched) return;
        restored = true;
      }
      writeDraftFor(key, owner, draft);
    },
    /** A new start: whatever was kept goes, and this form keeps its own from here. */
    startAfresh: (): void => forgetDraftFor(key, owner),
    /** The event is made: nothing is written again, or a late re-render on the way out would bring the draft back. */
    forget(): void {
      made = true;
      forgetDraftFor(key, owner);
    },
  };
}

// ── A DELIBERATE NEW START ──────────────────────────────────────────────────
// Picking a type on the create grid starts a new event, so the form opens empty even with a draft here. The one visit to
// the grid that is NOT a new start is the form's own "Change who it’s for": the answers are kept, only the celebrant
// changes. Both cross the hop as the "For ▾" answer does (lib/onboarding/honoree-handoff.ts): this tab only, read once,
// ten minutes.
const NEW_START_KEY = 'setnayan_create_new_start_v1';
const CHANGE_WHO_KEY = 'setnayan_create_change_who_v1';

function mark(key: string, eventType: string): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify({ k: eventType, t: Date.now() }));
  } catch {
    /* private mode — the form restores its draft, as on any other visit */
  }
}

function takeMark(key: string, eventType: string): boolean {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return false;
    window.sessionStorage.removeItem(key);
    const m = JSON.parse(raw) as { k?: unknown; t?: unknown } | null;
    return m?.k === eventType && isHandoffFresh(m.t, Date.now());
  } catch {
    return false;
  }
}

export const markNewStart = (eventType: string): void => mark(NEW_START_KEY, eventType);
export const markChangingWho = (eventType: string): void => mark(CHANGE_WHO_KEY, eventType);

/** What the hop into this form said. Read once: a refresh afterwards restores. */
export function takeArrival(eventType: string): 'new_start' | 'changing_who' | null {
  const changing = takeMark(CHANGE_WHO_KEY, eventType);
  const fresh = takeMark(NEW_START_KEY, eventType);
  return changing ? 'changing_who' : fresh ? 'new_start' : null;
}
