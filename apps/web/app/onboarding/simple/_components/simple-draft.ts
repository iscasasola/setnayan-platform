/**
 * simple-draft.ts — what the Get-together's form keeps in this browser (lib/onboarding/draft.ts), and the three
 * questions that decide whether it is given back. No React, so the rules are tested as they run.
 *
 * 🔒 ONE PERSON'S. The form is signed-in only, so the draft carries whose it is. Another account on the same device
 * finds nothing, and the earlier person's draft is removed.
 * 💳 The Papic picks are never here: they are a purchase, and nobody should come back days later to one.
 */
import {
  forgetOnboardingDraft,
  onboardingDraftKey,
  readOnboardingDraft,
  writeOnboardingDraft,
} from '@/lib/onboarding/draft';
import type { EventNeeds, NeedPreset } from '@/lib/event-needs';
import type { SetupAnswers } from '@/lib/onboarding/setup-answers';
import type { HonoreeCarry } from '@/lib/onboarding/honoree-handoff';

export const SIMPLE_DRAFT_KEY = onboardingDraftKey('simple_event');

export type SimpleDraft = {
  v: 1;
  startedAt: number;
  /** The account that typed it. */
  owner: string;
  /** The screen they were on, by name (the cards grow and shrink with the rows above them). */
  screen?: string;
  name?: string;
  when?: string;
  preset?: NeedPreset;
  needs?: EventNeeds;
  setup?: SetupAnswers;
  /** Who "For ▾" named. The name and the record stay one pair (neither is edited here), and the commit re-reads it. */
  carried?: HonoreeCarry;
  /** The save was answered but this page never learned where it was sent; `readSimpleDraft` settles it. */
  answered?: boolean;
};

/**
 * Where a save sent them says whether the event was made: every refusal goes back to a page with `?error=`, or to
 * sign-in. Anything else is the new event, or its bill.
 */
export function saveMadeTheEvent(href: string): boolean {
  const url = new URL(href, 'https://x.invalid');
  return !url.searchParams.has('error') && url.pathname !== '/login';
}

/** The address inside Next's redirect, as a server action's rejection carries it (`NEXT_REDIRECT;push;/there;307;`). */
export function redirectTarget(thrown: unknown): string | null {
  const digest = (thrown as { digest?: unknown } | null)?.digest;
  if (typeof digest !== 'string' || !digest.startsWith('NEXT_REDIRECT;')) return null;
  return digest.split(';').slice(2, -2).join(';') || null;
}

/** `refused`: the page was opened by a save that was refused (`?error=`). */
export function readSimpleDraft(owner: string, refused: boolean): SimpleDraft | null {
  const d = readOnboardingDraft<SimpleDraft>(SIMPLE_DRAFT_KEY);
  if (!d) return null;
  if (d.owner !== owner || (d.answered && !refused)) {
    forgetOnboardingDraft(SIMPLE_DRAFT_KEY);
    return null;
  }
  return d;
}

/** Adds these answers to what is already kept. */
export function keepSimpleDraft(owner: string, patch: Partial<Omit<SimpleDraft, 'v' | 'startedAt' | 'owner'>>): void {
  const now = readOnboardingDraft<SimpleDraft>(SIMPLE_DRAFT_KEY);
  writeOnboardingDraft(SIMPLE_DRAFT_KEY, {
    ...(now?.owner === owner ? now : {}),
    answered: false,
    ...patch,
    v: 1,
    startedAt: Date.now(),
    owner,
  } as SimpleDraft);
}

export const forgetSimpleDraft = (): void => forgetOnboardingDraft(SIMPLE_DRAFT_KEY);
