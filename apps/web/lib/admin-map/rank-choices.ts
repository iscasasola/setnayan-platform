/**
 * rank-choices.ts — choose WHICH candidates the assistant gets to see, by
 * relevance to the question, never by where they happened to sort.
 *
 * ── THE BUG ─────────────────────────────────────────────────────────────────
 * `ask-actions.ts` handed the model `choices.slice(0, 120)` over a list built
 * as `[...pages, ...jobs]`. Measured on the shipped data, not estimated:
 *
 *     86 page choices + 185 form-driven jobs = 271 combined
 *     slice(0, 120)  →  34 jobs survive, 151 (82%) never reach the model
 *
 * The cut fell in the middle of the JOBS, alphabetically, so which tasks the
 * assistant could offer a form for was decided by the first letter of the
 * function name. `createTaxonomyNode` — the job the owner's own sentence asks
 * for — sat at index 123 and was ALREADY CUT; `createCanonicalLeaf` sat at
 * 116, four new admin pages away from going the same way.
 *
 * Worse where it matters most: of the 43 form-driven jobs on the taxonomy
 * surface, **37 sat beyond the cut**. The single most job-dense page in the
 * console was the one the assistant could least often help with.
 *
 * ── THE RULE ────────────────────────────────────────────────────────────────
 * Rank first, slice second. A candidate earns its place by sharing words with
 * the question — matched against its label AND its href, because the href
 * carries the surface's own name ("/admin/taxonomy" is how a taxonomy job
 * proves it is about taxonomy when its function name does not say so).
 *
 * 🔑 THE TIE-BREAK IS THE ORIGINAL POSITION, WHICH IS WHAT MAKES THIS SAFE.
 * A question that shares no words with anything leaves the list exactly as it
 * was, so this can only ever PROMOTE a relevant candidate — it never reorders
 * the neutral case out from under the answers the box already gives.
 *
 * ⚠ THE CAP IS 140 AND THAT NUMBER IS MEASURED, NOT ROUNDED. At 120 the
 * ranking pulls all 43 taxonomy jobs in and pushes **14 of the 86 pages out** —
 * trading a job-lookup fix for a page-lookup regression. 140 is the first cap
 * that holds every page AND leaves real room for jobs: measured, 86 pages + 54
 * jobs. ~140 lines of "name → address" is a few thousand tokens, fractions of
 * a centavo, and only on the rare question the free word matching could not
 * answer at all.
 */

import { searchTokens } from '@/lib/search-stop-words';
import { jobNameFromAskHref } from './humanize-field';
import { jobPrefillIsRead } from './prefill-consumers';

/**
 * How many candidates the model is shown. See the docblock — this is the
 * smallest cap that keeps every admin page in the list.
 *
 * 🔑 IT IS DERIVED, AND A NEW ADMIN PAGE RAISES IT BY ONE. Measured 2026-09-05
 * by executing the ranker over the shipped list for the flagship sentence:
 * 90 pages + 51 jobs that share a word with it = 141 candidates that must all
 * survive the slice, because a zero-hit page sorts behind every scoring job
 * and the LAST zero-hit page by original index is the one that falls off
 * (`/admin/more`, when this was 140 and `/admin/gifts` became the 90th page).
 * Re-measure with `rank-choices.test.ts` — "every admin page still reaches
 * the model" goes red at exactly the page that was cut — rather than picking
 * a round number, which would hide the next off-by-one behind slack.
 *
 * 🔑 EXPORTED SO A GUARD CAN PIN THE REAL VALUE. The test that checks jobs are
 * never severed imports THIS constant; it does not keep its own copy, which is
 * exactly how the previous guard in this feature came to pass while the thing
 * it guarded was broken.
 */
// 144 since 2026-10-12: /admin/launch-offer is a new admin page (owner 2026-10-08
// "ONE admin page" for the launch offer) — the rule above, raised by one.
// 145 since 2026-10-22: Admin › App Performance › Visits joins the menu (owner
// 2026-10-22, site traffic in our own admin) — the rule above, raised by one.
// 146 since 2026-10-26: Admin › Event types gains "Who it's for" (`updateEventTypeForWhom`, owner 2026-10-26 —
// the create grid's "For ▾" rule), a job that shares a word with the flagship sentence — one more scoring job, so
// the last zero-hit page fell off at 145. The rule above, raised by one.
// 147 since 2026-10-28: Admin › Categories › Hub tools (`setCategoryHubTools`, admin supplier slice) is a job that
// shares a word with the flagship sentence — one more scoring job, so the last zero-hit page fell off at 146. The rule
// above, raised by one.
// 147 since 2026-11-05 (on main): Admin › a supplier gains `moderateServiceCard` (take down a service card · put it
// back · remove a photo — the 7 Nov supplier registration minimum), a job that shares a word with the flagship
// sentence — one more scoring job, so the last zero-hit page fell off at 146. The rule above, raised by one.
// 148 since the two met in one tree (merge of main into the admin supplier slice, 2026-11-05): both jobs score, so
// the rule above is raised by one for each — re-measure with the probe below, never trust this number.
// 149 since 2026-11-09: one more PAGE, Admin › Payments › Supplier refunds (read only, Supplier Build 2) — every page
// must still reach the model, so the rule above, raised by one.
// 150 since 2026-11-12: one more PAGE, Admin › Colours (the app's colours by job, wave 1) — every page must still
// reach the model, so the rule above, raised by one.
// 152 since 2026-11-13 (on top of main's 150): two more PAGES, Admin › Categories › Service requests and one request's page (owner rulings
// 13 Nov, service requests) — every page must still reach the model, so the rule above, raised by two (measured on the
// merged tree — re-measure with the test, never trust this number).
// 153 since 2026-11-14: one more PAGE, Admin › What can I ask? (`/admin/ask`, Focus | Full — owner approved 14 Nov) —
// every page must still reach the model, so the rule above, raised by one.
// 158 since #7693 (2026-11-19): one more PAGE, Admin › Catalogue's Home (`/admin/catalogue`, the tab's landing) —
// raised by one on top of main's 157. (Its A3 hubs were dropped: v7 puts their rows in Studio.)
// 154 since 2026-11-14 (help ask-first, merged on top of main's 153): one more PAGE, Admin › Help (the team's
// ask-first help, /admin/help/guides — owner "Three helps") — every page must still reach the model, so the rule above,
// raised by one (measured with the test on the merged tree — re-measure on any merged tree, never trust this number).
// 159 on the merge with main's 158 (#7693 Catalogue Home + this PR's /admin/help/guides; re-measured with the test on the merged tree 2026-11-22).
// 161 since #7585 (admin slice 2 — areas × levels, DECISION_LOG 2026-11-13) on main's 159: two more PAGES, Admin › Team and
// Admin › Admin log — every page must still reach the model, so the rule above, raised by two.
export const MODEL_CHOICE_CAP = 175; // +3 (23 Dec 2026): the Articles desk's three views, To review, All articles and Rules (owner 8 Dec 2026). +11 (6 Dec 2026): ⌘K reads the live menu, one choice per view (Fabric types, Makers, Team help and the views the shadow list never named), and the map keeps the Catalogue and People landings and the two new-item forms. Earlier: +1 for /admin/offers, +3 for the Focus ask answers (admin reorg v7/v10), +1 Catalogue Home (#7693), +1 /admin/help/guides (#7614), +2 Team + Admin log (#7585).
// 141 → 142 on 2026-10-02, measured with the probe this docblock describes:
// "Categories & event types" folded six admin pages into one (88 pages now)
// and the -y/-ies match let the owner's word "category" reach every job on
// /admin/categories (54 jobs share a word with the flagship). 88 + 54 = 142.
// 142 → 143 on 2026-10-08: /admin/hub-music (Event Hub music) is the 89th page.
// Measured the same way — at 142 "every admin page still reaches the model"
// went red with 88 of 89 pages kept. 89 + 54 = 143.

export type ModelChoice = { label: string; href: string };

/**
 * How much a candidate that can actually DELIVER a filled form is worth,
 * measured in shared words.
 *
 * ── WHY CAPABILITY BELONGS IN THE RANKING ───────────────────────────────────
 * Word overlap alone is blind to whether a candidate can help. Measured on the
 * shipped data for the owner's sentence — *"add a new category on the taxonomy
 * service"* — the tokens are `add · new · category · taxonomy · service`, and:
 *
 *     createTaxonomyNode   1 hit  ("Create taxonomy node")   ← what he asked for
 *     createCanonicalLeaf  1 hit  ("Create canonical leaf")
 *     setCategoryIcon      2 hits ("Set category icon")
 *     …12 more at 2 hits, every one of them prefill-INCAPABLE
 *
 * The two jobs that open a form already filled in score ONE, because the
 * generated label for a category says *node* — the internal word — while the
 * thirteen that can only drop him on the page carry the literal word he typed.
 * So pure overlap ranked **13 candidates that cannot help above the two that
 * can**, and ranking by relevance alone made that worse rather than better: it
 * promoted ten of them past the flagship job that used to sit above them.
 *
 * 🔑 IT IS A NUDGE, NOT A VETO. One shared word — exactly enough to settle a
 * near-tie between candidates on the same surface, never enough to lift an
 * irrelevant job over a genuinely better match several words ahead. The
 * incapable candidates are still offered; they are just no longer offered
 * FIRST when something that can finish the job is sitting behind them.
 *
 * 🔒 AND IT IS GATED ON `hits > 0`, WHICH IS WHAT KEEPS IT SAFE. A capable job
 * that shares no word with the question earns nothing, so a neutral question
 * still returns the list exactly as it arrived. Without that gate this becomes
 * a second, invisible opinion about what the box offers for every query.
 */
export const PREFILL_CAPABILITY_BONUS = 1;

/**
 * Does this candidate's destination read the answers back?
 *
 * Pages are never capable — they have no job marker and no form to fill — so
 * this is only ever true for a job the registry has wired.
 */
export function choiceIsPrefillCapable(choice: ModelChoice): boolean {
  const name = jobNameFromAskHref(choice.href);
  return name !== null && jobPrefillIsRead(name);
}

/**
 * Does the candidate's text carry this word — or its "-ies" plural?
 *
 * 🔑 2026-10-02: the taxonomy surface became "/admin/categories", and the
 * owner's own sentence says "category". A plain substring test cannot see
 * "category" inside "categories" (the y becomes ies), so every job on the page
 * that adds a category stopped matching the word for it. Only the -y/-ies
 * spelling is added; "-s" plurals already match as substrings.
 */
function hayHas(hay: string, token: string): boolean {
  if (hay.includes(token)) return true;
  return token.length > 3 && token.endsWith('y') && hay.includes(`${token.slice(0, -1)}ies`);
}

/**
 * The best `cap` candidates for this question, most relevant first.
 *
 * Pure and total: no I/O, no model, no admin session — so it can be executed
 * by a test over the real shipped choice list rather than inspected as source.
 */
export function rankChoicesForModel<T extends ModelChoice>(
  choices: readonly T[],
  query: string,
  cap: number = MODEL_CHOICE_CAP,
): T[] {
  if (cap <= 0) return [];
  const tokens = searchTokens(query.trim().toLowerCase());
  if (tokens.length === 0) return choices.slice(0, cap);

  return choices
    .map((choice, index) => {
      // Label AND href: a job's function name often says nothing about the
      // surface it lives on, while its address always does.
      const hay = `${choice.label} ${choice.href}`.toLowerCase();
      let hits = 0;
      for (const token of tokens) if (hayHas(hay, token)) hits += 1;
      // Capability counts only once the candidate is already relevant — see
      // PREFILL_CAPABILITY_BONUS for why the `hits > 0` gate is load-bearing.
      const capable = hits > 0 && choiceIsPrefillCapable(choice);
      return { choice, index, hits, capable, score: hits + (capable ? PREFILL_CAPABILITY_BONUS : 0) };
    })
    // Score, then capability, then the original position. The capability key
    // is NOT redundant with the bonus: two candidates can reach the same score
    // from different sides (a capable one at 1 hit and an incapable one at 2),
    // and without it the tie falls back to alphabetical position — which is
    // the very thing this file exists to stop deciding what the box offers.
    .sort((a, b) => b.score - a.score || Number(b.capable) - Number(a.capable) || a.index - b.index)
    .slice(0, cap)
    .map((scored) => scored.choice);
}
