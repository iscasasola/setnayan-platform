/**
 * 📝 AN UNSENT REPLY SURVIVES A RELOAD (guest walk, 24 Dec 2026: "typed words must survive and the page must say so").
 *
 * A failed SEND already kept the words (`lib/reply-send.ts`: the form is never unmounted). A reload in the middle, or
 * opening the Terms and coming back, emptied the card. The card now writes what the guest changed here as they change
 * it, and takes it back when it is drawn again in the same tab.
 *
 *   · ONE GUEST'S WORDS. The draft names its event and guest; a card drawn for anyone else drops it unread, and "Not
 *     you? Switch" (the one `/sign-out` form) empties it. Nothing is sent anywhere: this is the tab's own
 *     `sessionStorage`, gone with the tab, and never older than two hours.
 *   · ONLY WHAT WAS CHANGED. A box still as the page drew it is not kept, so an old draft can never put back a value
 *     the couple has since corrected.
 *   · NEVER A YES TO SOMETHING. The Terms tick, "They're coming" and the photo-tagging question are not kept: those are
 *     asked again, always.
 *   · A reply that LANDED clears it; one the server refused (`?rsvp=error` …) does not.
 *
 * Every read and write is guarded; the card works without it. 🔒 `lib/reply-draft.test.ts`.
 */
import { FACE_TAGGING_FIELD } from '@/lib/face-tagging-wish';
import { TERMS_FIELD } from '@/lib/terms-agreement';

export const REPLY_DRAFT_KEY = 'sn:reply-draft';
export const REPLY_DRAFT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

/** What the card says when it was filled from a draft. */
export const REPLY_DRAFT_KEPT = 'We kept what you filled in. Your reply is not sent until you press Send.';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** A box as the form holds it — the DOM's own properties, so a unit test can hand plain objects. */
export type DraftBox = {
  name: string;
  type: string;
  value: string;
  defaultValue?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  options?: ArrayLike<{ value: string; defaultSelected: boolean }>;
};

export type ReplyDraft = {
  /** Text boxes and pickers, by field name. */
  text: Record<string, string>;
  /** Radios and checkboxes, by field name and value. */
  ticks: Record<string, boolean>;
};

const NEVER_KEPT = new Set(['hidden', 'file', 'password', 'submit', 'button', 'image', 'reset']);
/** A yes the guest must give afresh. */
const ASKED_AGAIN = new RegExp(`^(${TERMS_FIELD}|plus_one_coming_\\d+)$`);

export function draftKeepsBox(box: { name: string; type: string }): boolean {
  return Boolean(box.name) && !NEVER_KEPT.has(box.type) && box.name !== FACE_TAGGING_FIELD && !ASKED_AGAIN.test(box.name);
}

const isTick = (box: DraftBox) => box.type === 'radio' || box.type === 'checkbox';
const tickKey = (box: DraftBox) => `${box.name}=${box.value}`;
/** What the page drew in this box. A picker with no option marked shows its first. */
function drawn(box: DraftBox): string {
  if (!box.options) return box.defaultValue ?? '';
  const options = Array.from(box.options);
  return (options.find((o) => o.defaultSelected) ?? options[0])?.value ?? '';
}

/** Only what differs from what the page drew; null when nothing does. */
export function readReplyDraft(boxes: Iterable<DraftBox>): ReplyDraft | null {
  const draft: ReplyDraft = { text: {}, ticks: {} };
  let any = false;
  for (const box of boxes) {
    if (!draftKeepsBox(box)) continue;
    if (isTick(box)) {
      if (Boolean(box.checked) === Boolean(box.defaultChecked)) continue;
      draft.ticks[tickKey(box)] = Boolean(box.checked);
      any = true;
    } else if (box.value !== drawn(box)) {
      draft.text[box.name] = box.value;
      any = true;
    }
  }
  return any ? draft : null;
}

/** What this box should hold, or null when the draft does not speak of it. */
export function draftFor(draft: ReplyDraft, box: DraftBox): { value: string } | { checked: boolean } | null {
  if (!draftKeepsBox(box)) return null;
  if (isTick(box)) {
    const checked = draft.ticks[tickKey(box)];
    return typeof checked === 'boolean' && checked !== Boolean(box.checked) ? { checked } : null;
  }
  const value = Object.hasOwn(draft.text, box.name) ? draft.text[box.name] : undefined;
  if (typeof value !== 'string' || value === box.value) return null;
  // A picker whose option is gone keeps what the page drew.
  if (box.options && !Array.from(box.options).some((o) => o.value === value)) return null;
  return { value };
}

/** The tab's own store, or null where it cannot be reached (private mode, blocked site data, the server). */
export function replyDraftStore(): Store | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function saveReplyDraft(store: Store | null, owner: string, draft: ReplyDraft | null, nowMs: number): void {
  try {
    if (draft) store?.setItem(REPLY_DRAFT_KEY, JSON.stringify({ owner, at: nowMs, draft }));
    else store?.removeItem(REPLY_DRAFT_KEY);
  } catch {
    /* full or blocked — the card still sends */
  }
}

export function clearReplyDraft(store: Store | null): void {
  saveReplyDraft(store, '', null, 0);
}

/** This guest's own unsent words. Anyone else's, or an old one, is dropped unread. */
export function takeReplyDraft(store: Store | null, owner: string, nowMs: number): ReplyDraft | null {
  try {
    const raw = store?.getItem(REPLY_DRAFT_KEY);
    if (!raw) return null;
    const kept = JSON.parse(raw) as { owner?: unknown; at?: unknown; draft?: Partial<ReplyDraft> | null };
    const age = typeof kept.at === 'number' ? nowMs - kept.at : NaN;
    if (kept.owner === owner && age >= 0 && age <= REPLY_DRAFT_MAX_AGE_MS && kept.draft?.text && kept.draft.ticks) {
      return { text: kept.draft.text, ticks: kept.draft.ticks };
    }
  } catch {
    /* unreadable — dropped below */
  }
  clearReplyDraft(store);
  return null;
}

/**
 * A landed reply answers with a redirect, and so does one the server refused — told apart by where it goes
 * (`submitRsvp`, app/[slug]/actions.ts). Next's digest carries the address.
 */
export function redirectIsARefusal(digest: string): boolean {
  return /[?&]rsvp=(error|choose|mobile|terms|window)\b/.test(digest);
}
