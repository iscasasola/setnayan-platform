/**
 * YouCard — the "How should we call you?" card itself, drawn from what the
 * page read (`page.tsx` reads the account; this draws it). Split out on
 * 2026-10-21 so `/dev/you-lab` can draw the REAL card on fixtures.
 *
 * 🧭 STEP 1 OF THE GUIDED FIRST LOGIN (DECISION_LOG 2026-12-07; drawing
 * `guided_first_login_2026-12-07` § Step 1): the card asks the NAME ONLY. The
 * photo row, the @account name, the full name and the phone moved to Profile,
 * asked later; the Discover tick left the card (off by default — switched on in
 * the Event Hub's privacy settings). The "You" eyebrow is the run's step line,
 * Done is Continue (it names what happens), the footnote is cut.
 *
 * Nothing here reads or writes: `action` is the form's one post — `saveYou` on
 * the page, a do-nothing stand-in in the lab, so a lab press never reaches the
 * database. The dropped fields simply are not posted: `planYouCard` patches only
 * what a form carries, so nothing saved is blanked.
 */
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SubmitButton } from '@/app/_components/submit-button';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { FirstRunOnPress, FirstRunStepSeen } from '@/app/_components/first-run-beacon';
import { FirstRunStepLine } from '@/app/_components/first-run-step-line';
import { FirstRunResumeStrip } from '@/app/_components/first-run-resume-strip';
import { firstRunStepNumber, WEDDING_RUN_TOTAL } from '@/lib/first-run-path';
import { DisplayNameField } from './display-name-field';
import { FormRows } from '@/app/_components/form-row';
import '@/app/_components/home/home-reskin.css';
import { FORM_READ_FIELD } from '@/lib/form-read';

/** The columns the card shows — exactly what the page selects, nothing else. */
export type YouCardMe = {
  display_name?: string | null;
};

export function YouCard({
  action,
  next,
  errorMessage,
  me,
  recordSteps = false,
  pickup = false,
}: {
  /** `saveYou` on the page; the lab's plain address (a GET back to itself) so a lab press saves nothing. */
  action: string | ((formData: FormData) => void | Promise<void>);
  next: string;
  errorMessage: string | null;
  me: YouCardMe;
  /** 👣 The page records the first-run steps (`lib/first-run-steps.ts`); the lab never does. */
  recordSteps?: boolean;
  /** 🧭 A resumed sign-in landed here (`?pickup=1`): "Pick up where you left off" above the step line. */
  pickup?: boolean;
}) {
  const displayName = me.display_name ?? '';

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <div className="home-reskin-ov">
        <div className="hr-ov-card sn-signin-terra" style={{ maxWidth: 460 }}>
          <FirstRunBrand className="hr-si-brand" />
          <FirstRunStepSeen step="you_card_seen" when={recordSteps} />
          {pickup ? <FirstRunResumeStrip where="Your name" /> : null}
          {/* Before a type is picked the run is counted as a wedding's (`firstRunTotal(null)`). */}
          <FirstRunStepLine step={firstRunStepNumber({ at: 'you' })} total={WEDDING_RUN_TOTAL} />
          <h1 className="hr-ov-title">How should we call you?</h1>

          {errorMessage ? (
            <p role="alert" className="hr-si-banner hr-si-banner--error">
              {errorMessage}
            </p>
          ) : null}

          <form action={action} className="hr-si-form">
            <input type="hidden" name="next" value={next} />
            {/* Drawn only from an answered read (the page stops at a refusal): the save refuses a card without it (A2-A7). */}
            <input type="hidden" name={FORM_READ_FIELD} value="1" />

            {/* ✍ The Display name is a row of the ONE Field template (owner 1 Nov 2026); filled from Google / Apple. */}
            <FormRows width="wide">
              <DisplayNameField initial={displayName} />
            </FormRows>

            <SubmitButton className="hr-si-submit" pendingLabel="Saving…">
              Continue <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
            </SubmitButton>
          </form>

          <div className="hr-si-foot">
            <FirstRunOnPress step={recordSteps ? 'you_card_later' : null}>
              <Link href={next} className="hr-si-link sn-hit">
                Later
              </Link>
            </FirstRunOnPress>
          </div>
        </div>
      </div>
    </main>
  );
}
