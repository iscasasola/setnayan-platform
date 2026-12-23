/** 📰 What a press on the Articles desk answers (`app/admin/articles/actions.ts`), and the words that name it. Pure. */
export type DeskAnswer = { ok: boolean; message: string };
export type DeskAct = (formData: FormData) => Promise<DeskAnswer>;

export const DESK_INTENTS = ['take_down', 'put_back', 'show', 'leave_up', 'escalate', 'save_limit', 'save_article'] as const;
export type DeskIntent = (typeof DESK_INTENTS)[number];
export const isDeskIntent = (v: unknown): v is DeskIntent => (DESK_INTENTS as readonly unknown[]).includes(v);

/** The User reports action a report press runs (`resolveReport`): the desk is a second door, never a second queue. */
export const REPORT_ACTION: Readonly<Record<'show' | 'leave_up' | 'escalate', 'show' | 'dismiss' | 'escalate'>> = {
  show: 'show',
  leave_up: 'dismiss',
  escalate: 'escalate',
};
export const REPORT_DONE: Readonly<Record<'show' | 'leave_up' | 'escalate', string>> = {
  show: 'Shown on Articles',
  leave_up: 'Left up',
  escalate: 'Escalated. It stays in the list.',
};
/** Said when a press did not save. A review stays where it was: still in the list, still waiting. */
export const DID_NOT_SAVE = 'That did not save. It is still in this list.';
/** Said when no answer came back at all: the press may have landed, so nothing is claimed either way. */
export const NO_ANSWER = 'No answer came back. Check the list before you try again.';
