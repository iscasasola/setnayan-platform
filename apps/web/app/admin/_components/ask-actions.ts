'use server';

/**
 * ask-actions.ts — the one door between the admin's search box and the
 * remember-then-ask chain.
 *
 * Admin-gated at the top, like every other admin action. The chain itself is in
 * `lib/admin-map/ask-the-admin.ts`; this file exists to hold the gate and to
 * keep the model call off the client.
 */

import { requireAdmin } from '@/lib/admin/require-admin';
import { rankChoicesForModel } from '@/lib/admin-map/rank-choices';
import {
  askTheModel,
  recallPhrase,
  rememberPhrase,
  rememberPick,
  forgetPhrase,
  aiConfigured,
  type AskResult,
} from '@/lib/admin-map/ask-the-admin';

/**
 * 🔑 "NOTHING" IS AN ANSWER, NOT A FAILURE (live, Dec 2026: the Problems list filed
 * `ACTION RETURNED ERROR · "… picked this before Today"` with the message "nothing"). Teaching the box a pick,
 * forgetting one, or a question the model could not place all came back as `ok: false` with the reason "nothing",
 * and the problem observer reads every `ok: false` as a failed action. They succeeded, so they are `ok: true` with
 * no answer. Only `unavailable` (the assistant is not switched on) is a refusal.
 */
export type AskAnswer =
  | { ok: true; answer: AskResult; reason?: undefined }
  | { ok: true; answer: null; reason: 'nothing' | 'learned' }
  | { ok: false; answer?: undefined; reason: 'unavailable' };

/**
 * Answer a question the free word-matching could not.
 *
 * 🔑 REMEMBERED BEFORE ASKED, ALWAYS. The lookup runs first and short-circuits,
 * which is what makes a repeat cost nothing. Reversing these two lines would
 * still LOOK correct — the same answer comes back — while quietly paying a model
 * for something already written down.
 *
 * The candidate list is passed in from the browser because that is where it is
 * already built. It is only ever used to CHOOSE from, and every href that comes
 * back is re-validated against the scanned route map before it is offered or
 * stored — so a tampered list cannot make this return an address the admin does
 * not have.
 */
export async function askTheAdmin(
  question: string,
  choices: { label: string; href: string }[],
  /**
   * ASK-BRAIN (14 Nov 2026) — the same door teaches the box what an admin picked, or forgets it. Not a new action:
   * the one admin-gated route to the phrase memory, as the owner asked ("reuse the existing write path").
   * Never navigates, decides or changes anything beyond that one memory row.
   */
  learn?: { picked: { href: string; label: string } } | { forget: true },
): Promise<AskAnswer> {
  await requireAdmin();

  if (learn) {
    if ('forget' in learn) {
      await forgetPhrase(question);
      return { ok: true, answer: null, reason: 'learned' };
    }
    await rememberPick(question, learn.picked);
    return { ok: true, answer: null, reason: 'learned' };
  }

  const remembered = await recallPhrase(question);
  if (remembered) return { ok: true, answer: remembered };

  if (!aiConfigured()) return { ok: false, reason: 'unavailable' };

  // Every page, but not every ROW — the price rows alone would multiply the
  // list for no gain: a model choosing between 22 Papic SKUs is not the question
  // anybody is asking when the word matching has already failed.
  //
  // 🔑 RANK FIRST, SLICE SECOND, AND CAPABILITY COUNTS. This used to be
  // `choices.slice(0, 120)` over a list built as [...pages, ...jobs], which cut
  // 151 of the 185 form-driven jobs — 82% — purely because they sorted late.
  // `createTaxonomyNode` — the job the owner's own sentence asks for — was
  // already gone, and `createCanonicalLeaf` was four pages from following it.
  //
  // Ranking on word overlap alone then made that sentence WORSE, not better: it
  // promoted ten more jobs that cannot fill a form past the two that can,
  // because they carry the literal word "category" while the capable pair are
  // labelled "node" and "leaf". See rank-choices.ts for both measurements, for
  // why the cap is 140, and for why the capability nudge is gated on overlap.
  const answer = await askTheModel(question, rankChoicesForModel(choices, question));
  if (!answer) return { ok: true, answer: null, reason: 'nothing' };

  await rememberPhrase(question, answer);
  return { ok: true, answer };
}
