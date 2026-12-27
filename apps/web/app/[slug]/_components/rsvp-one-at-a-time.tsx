'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatCount } from '@/lib/format-number';
import { RSVP_FORM_WORD_DEFAULT } from '@/lib/rsvp-form-words';
import { MOBILE_TOO_SHORT, mobileStopsNext } from '@/lib/mobile-number';

/**
 * "ASK ONE QUESTION AT A TIME" — the RSVP scene's ONE switch (owner 2026-09-27:
 * *"or just make this a 1 full scene to edit?"* → *"yes"*; off = one scrolling
 * page, on = one question per screen, for elders).
 *
 * 🔑 IT ARRANGES THE FORM THE SERVER ALREADY DREW; IT OWNS NO FIELD. Every
 * question on the card carries `data-rsvp-step`, and this component shows one
 * of them at a time, with progress dots, Back, and Next (no "2 of 5" —
 * the total is not known until the first answer: see `RsvpStepProgress`). Without script — or before
 * hydration — nothing is hidden and the page is the one scrolling form it
 * always was, so the switch can never make a reply impossible.
 *
 * A step the card itself is hiding (the meal step after "Regretfully
 * declines", via the card's own `:has()` reveal) is skipped, so a decliner is
 * never walked through questions the card no longer asks. Tapping an answer
 * IS the answer: a radio advances on its own. Enter never sends early — it
 * moves on, the way Next does, because a required box on a later screen would
 * otherwise block the send with nothing on screen to explain it.
 *
 * 📐 THE SCREEN'S ORDER (owner 2026-09-29, on the live RSVP page: *"ask one
 * question per screen is not neatly arranged. there are rules for like this,
 * where the progress bar should be, where the logo, and questions"*). The
 * approved drawing is `prototypes/rsvp_variants_2026-09-27.html` § SWITCH ON —
 * *"The heading and intro stay on the first screen; attending is answered by
 * the tap itself (no button); typed steps get a single Next. Progress dots and
 * Back at the top"* — and the house's one-question rule is the vendor
 * onboarding's (DECISION_LOG 2026-08-10): *"with one question per screen the
 * field label already IS the title"*. So, top to bottom:
 *
 *   1 · the couple's mark (the door's crest) — the header;
 *   2 · PROGRESS, as ONE unit: Back on its left, the dots in the middle —
 *       directly under the mark, ABOVE everything the guest reads. It was
 *       mid-card under the invitation's facts, with "1 of 8" at one edge and the
 *       dots at the other: two halves of one fact a whole row apart (and since
 *       2026-10-12 there is no "N of M" at all — `RsvpStepProgress`);
 *   3 · the invitation's facts (names · date · who is replying · reply-by) —
 *       on the FIRST screen only; later screens fold them to one line
 *       (`data-rsvp-context` / `data-rsvp-context-line`);
 *   4 · the question, as the screen's heading, then its answers;
 *   5 · the one action, LAST — Next at the foot of a question area that keeps
 *       one height, so it does not jump from screen to screen, and sticky
 *       above the phone's home bar when a question runs longer than the screen.
 *
 * WHERE THE PROGRESS GOES: into `[data-rsvp-progress-slot]` when the page drew
 * one inside this form's scope — the door that carries a `lead`
 * (`[data-door-lead]`; the RSVP page puts the slot under the crest), or any
 * `[data-rsvp-scope]` — otherwise right here, at the top of the form (the
 * Event Hub's reply sheet, whose own heading is the header).
 */
export function RsvpOneAtATime({ hint = null }: { /** The couple's own hint under the answers; none = the card's. */ hint?: string | null } = {}) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const scopeRef = useRef<HTMLElement | null>(null);
  const [form, setForm] = useState<HTMLFormElement | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [lead, setLead] = useState<HTMLElement | null>(null);
  const [index, setIndex] = useState(0);
  const [total, setTotal] = useState(0);
  const [awaitingTap, setAwaitingTap] = useState(false);

  const visibleSteps = useCallback((f: HTMLFormElement): HTMLElement[] => {
    // Outermost steps only. A step nested in another would be counted twice —
    // shown as its parent with itself hidden, i.e. a BLANK screen (owner
    // 2026-09-28, "8 of 9"). The card never nests one (pinned by
    // the-rsvp-page-follows-the-maker.test.ts § 9); this is the belt.
    const all = Array.from(f.querySelectorAll<HTMLElement>('[data-rsvp-step]')).filter(
      (el) => !el.parentElement?.closest('[data-rsvp-step]'),
    );
    // Measure with every step shown, so the card's own reveals decide.
    for (const el of all) el.removeAttribute('data-rsvp-away');
    // Drawn = it has a box. `getComputedStyle(el).display` would still read
    // "block" for a step whose PARENT the card hides (the meal inside the
    // attending reveal), so a decliner would be walked through it.
    const live = all.filter((el) => el.getClientRects().length > 0);
    return live;
  }, []);

  const show = useCallback(
    (f: HTMLFormElement, at: number) => {
      const steps = visibleSteps(f);
      const clamped = Math.max(0, Math.min(at, steps.length - 1));
      steps.forEach((el, i) => {
        if (i !== clamped) el.setAttribute('data-rsvp-away', '');
        el.toggleAttribute('data-rsvp-here', i === clamped);
      });
      const here = steps[clamped];
      // The answer tap IS the answer — no Next until one is chosen. A guest who
      // comes Back to an answer already chosen gets Next, since re-tapping the
      // chosen pill fires no change.
      const radios = here ? Array.from(here.querySelectorAll<HTMLInputElement>('input[type="radio"]')) : [];
      setAwaitingTap(radios.length > 0 && !radios.some((r) => r.checked));
      setTotal(steps.length);
      setIndex(clamped);
      f.setAttribute('data-one-at-a-time', '');
      f.toggleAttribute('data-rsvp-last', clamped >= steps.length - 1);
      scopeRef.current?.toggleAttribute('data-rsvp-past-first', clamped > 0);
      return steps;
    },
    [visibleSteps],
  );

  useEffect(() => {
    const f = anchorRef.current?.closest('form') ?? null;
    if (!f) return;
    const scope = f.closest<HTMLElement>('[data-rsvp-scope],[data-door-lead]') ?? f;
    scopeRef.current = scope;
    setForm(f);
    setLead(scope.querySelector<HTMLElement>('[data-rsvp-progress-slot]'));
    const next = document.createElement('div');
    next.setAttribute('data-rsvp-next-slot', '');
    // Sticky over the card's OWN paper — read, not assumed, so it is the
    // theme's surface on the RSVP page and the sheet's paper on the Event Hub.
    next.style.background = groundBehind(f);
    f.appendChild(next);
    setSlot(next);
    show(f, 0);
    return () => {
      next.remove();
      f.removeAttribute('data-one-at-a-time');
      f.removeAttribute('data-rsvp-last');
      scope.removeAttribute('data-rsvp-past-first');
      f.querySelectorAll('[data-rsvp-away]').forEach((el) => el.removeAttribute('data-rsvp-away'));
      f.querySelectorAll('[data-rsvp-here]').forEach((el) => el.removeAttribute('data-rsvp-here'));
    };
  }, [show]);

  const go = useCallback(
    (delta: number) => {
      if (!form) return;
      const steps = visibleSteps(form);
      const current = steps[index];
      if (delta > 0 && current) {
        /* 🛑 NEXT NEVER PASSES A REQUIRED ITEM (owner 2026-10-25: *"do not allow to go to next page if there is
           required that is not yet filled up"*). Every box on the screen is asked; each one that fails fires its
           `invalid`, which the form's listener turns into the calm line at that field (`markNeeded`) — never the
           browser's bubble, never a greyed Next that cannot say why. Focus goes to the first. */
        const boxes = Array.from(current.querySelectorAll<HTMLInputElement>('input,select,textarea'));
        const failing = boxes.filter((input) => !input.checkValidity());
        if (failing.length > 0) {
          show(form, index);
          failing[0]!.focus({ preventScroll: true });
          failing[0]!.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
        /* 📱 …AND THE MOBILE BOX IS ASKED WHAT SEND WILL ASK (`mobileStopsNext`, lib/mobile-number.ts — why is said
           there). A yes with no number that counts stops HERE, at the box, never on the last screen where the box is
           put away. The line is the same calm one; a number that is there but too short says so. */
        const mobile = current.querySelector<HTMLInputElement>('input[name="contact_mobile"]:not([type="hidden"])');
        if (mobile && mobileBoxStops(form, mobile)) {
          if (mobile.value.trim()) mobile.dataset.neededWords = MOBILE_TOO_SHORT;
          else delete mobile.dataset.neededWords;
          markNeeded(mobile);
          show(form, index);
          mobile.focus({ preventScroll: true });
          mobile.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
      }
      show(form, index + delta);
      // Bring the PROGRESS back into view (it sits under the couple's mark), and
      // only when it has left the screen — a short question never scrolls.
      const top = lead ?? anchorRef.current;
      const rect = top?.getBoundingClientRect();
      if (top && rect && (rect.top < 0 || rect.top > window.innerHeight)) {
        top.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    },
    [form, index, lead, show, visibleSteps],
  );

  // A radio tap is the answer — it advances. Enter moves on instead of sending.
  useEffect(() => {
    if (!form) return;
    const onChange = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.type === 'radio') window.setTimeout(() => go(1), 120);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== 'Enter' || t.tagName === 'TEXTAREA') return;
      if (index < total - 1) {
        e.preventDefault();
        go(1);
      }
    };
    // 🛑 A refused box says so AT the box (Next's check and Send's both fire `invalid`), and the line goes the
    // moment it is answered — read after React has re-drawn what the answer changes (a cleared name un-requires
    // its tick).
    // Cancelling `invalid` also cancels the browser's own focus move on Send, so the first refused box of a press
    // takes focus here (Next focuses its own first one in `go`).
    let focusing = false;
    const onInvalid = (e: Event) => {
      e.preventDefault();
      markNeeded(e.target as HTMLInputElement);
      if (focusing) return;
      focusing = true;
      // Send refused a box on another screen of this card: go to that screen, so its line is seen.
      const box = e.target as HTMLElement;
      if (box.getClientRects().length === 0) {
        const at = visibleSteps(form).findIndex((step) => step.contains(box));
        show(form, at >= 0 ? at : index);
      }
      (e.target as HTMLElement).focus({ preventScroll: true });
      (e.target as HTMLElement).scrollIntoView({ block: 'center', behavior: 'smooth' });
      window.setTimeout(() => (focusing = false), 0);
    };
    const onEdit = () => window.requestAnimationFrame(() => clearAnswered(form));
    form.addEventListener('change', onChange);
    form.addEventListener('keydown', onKey);
    form.addEventListener('invalid', onInvalid, true);
    form.addEventListener('input', onEdit);
    form.addEventListener('change', onEdit);
    return () => {
      form.removeEventListener('change', onChange);
      form.removeEventListener('keydown', onKey);
      form.removeEventListener('invalid', onInvalid, true);
      form.removeEventListener('input', onEdit);
      form.removeEventListener('change', onEdit);
    };
  }, [form, go, index, total, show, visibleSteps]);

  const last = total > 0 && index >= total - 1;
  // An empty foot takes no room: on the last screen the Send is in the step.
  useEffect(() => {
    if (slot) slot.hidden = !(total > 1) || last;
  }, [slot, total, last]);
  /* 👆 The answer screen's foot holds only the hint ("Tap one to continue"), never an action — marked, so the
     stylesheet can keep it off the answers it would otherwise sit on (`ONE_AT_A_TIME_CSS`). */
  useEffect(() => {
    if (slot) slot.toggleAttribute('data-rsvp-tap', awaitingTap);
  }, [slot, awaitingTap]);
  const progress = total > 1 ? <RsvpStepProgress index={index} total={total} onBack={() => go(-1)} /> : null;
  return (
    <>
      <style>{ONE_AT_A_TIME_CSS}</style>
      <span ref={anchorRef} aria-hidden className="block scroll-mt-6" />
      <span data-rsvp-needed-say="" role="status" aria-live="polite" className="sr-only" />
      {lead ? (progress ? createPortal(progress, lead) : null) : progress}
      {slot && !last && total > 1
        ? createPortal(<RsvpStepNext awaitingTap={awaitingTap} onNext={() => go(1)} hint={hint} />, slot)
        : null}
    </>
  );
}

/** The calm line a required box shows when Next (or Send) is pressed without it. */
export const RSVP_NEEDED_WORDS = 'Needed to continue';

/**
 * Where a refused box's line goes: the nearest `[data-needed-at]` (a field that names its own place — the +1 row's
 * tick, its name boxes), else the radio group's fieldset, else the box's own field. Its words: the box's
 * `data-needed-words`, else the place's, else "Needed to continue".
 */
export function markNeeded(box: HTMLElement): void {
  const host =
    box.closest<HTMLElement>('[data-needed-at]') ??
    box.closest<HTMLElement>('fieldset') ??
    box.closest('label')?.parentElement ??
    box.parentElement;
  if (!host) return;
  const words = box.dataset.neededWords ?? host.dataset.neededWords ?? RSVP_NEEDED_WORDS;
  host.setAttribute('data-rsvp-needed', words);
  box.setAttribute('aria-invalid', 'true');
  // Said once for a screen reader, too — a pseudo-element's words are not reliably read.
  const say = host.closest('form')?.querySelector<HTMLElement>('[data-rsvp-needed-say]');
  if (say) say.textContent = words;
}

/**
 * 📱 Would Send refuse this press for the Mobile box as it stands? The form's own facts, read the way `ReplyForm` reads
 * them at Send, handed to the one rule (`mobileStopsNext`, lib/mobile-number.ts). False for any other box.
 */
export function mobileBoxStops(form: HTMLFormElement, box: HTMLInputElement): boolean {
  if (box.name !== 'contact_mobile' || box.type === 'hidden') return false;
  const answer = new FormData(form).get('rsvp_status');
  return mobileStopsNext({
    answer: typeof answer === 'string' ? answer : null,
    boxRequired: box.required,
    markedRequiredForYes: form.querySelector('label[for="contact_mobile"] .attend-mark') !== null,
    value: box.value,
  });
}

/** Every line whose boxes are all answered now goes away (the Mobile box: answered = a number Send will take). */
export function clearAnswered(form: HTMLFormElement): void {
  for (const host of Array.from(form.querySelectorAll<HTMLElement>('[data-rsvp-needed]'))) {
    const boxes = Array.from(host.querySelectorAll<HTMLInputElement>('input,select,textarea'));
    if (boxes.every((b) => b.validity.valid && !mobileBoxStops(form, b))) {
      host.removeAttribute('data-rsvp-needed');
      for (const b of boxes) b.removeAttribute('aria-invalid');
    }
  }
}

/**
 * The rules the walker's attributes switch on. Every one is scoped to an
 * attribute only the walker sets, so without script — or with the switch off —
 * none of them matches and the card is the one scrolling form.
 */
export const ONE_AT_A_TIME_CSS = [
  '[data-one-at-a-time] [data-rsvp-away]{display:none!important}',
  // Screen 2 onward: the invitation's facts fold to one line.
  '[data-rsvp-past-first] [data-rsvp-context],[data-rsvp-past-first] [data-door-header]{display:none!important}',
  '[data-rsvp-past-first] [data-rsvp-context-line]{display:block!important}',
  // One height for the question area, so Next sits in the same place on every
  // screen. Not on the last one — there the Send is inside the step itself.
  '[data-one-at-a-time]:not([data-rsvp-last]) [data-rsvp-here]{min-height:min(18rem,42dvh)}',
  '[data-rsvp-next-slot]{position:sticky;bottom:0;z-index:1;padding-top:.75rem;padding-bottom:max(.75rem,env(safe-area-inset-bottom))}',
  /* 👆 THE HINT IS NOT AN ACTION, SO IT NEVER STANDS ON AN ANSWER (controller walk 2026-10-14, 320 × 568: the sticky
     "Tap one to continue" covered most of "Joyfully accepts", and a tap there did nothing until the guest scrolled).
     Taps go THROUGH it everywhere. */
  '[data-rsvp-next-slot][data-rsvp-tap]{pointer-events:none}',
  /* 📏 ON A SHORT SCREEN THE FOOT NEVER STICKS — hint OR Next (re-check R1, 2026-10-14, 320 × 568: after Yes → ‹ Back
     the slot holds Next, sticky at 496–568, over "Joyfully accepts" and the top of "Sadly can't make it"; in WebKit a
     tap on that strip of No pressed NEXT and went on with Yes kept). Under 600 px tall (a 320 × 568 phone, a phone on
     its side) there is no room for a foot that floats over the answers, so it stays where the card puts it — after
     the answers, one scroll away. 375 × 667 and taller: unchanged, Next keeps its sticky foot. */
  '@media (max-height:599.98px){[data-rsvp-next-slot]{position:static}}',
  /* 🛑 THE CALM LINE AT A REFUSED BOX (owner 2026-10-25) — the field's own ink, a little softer; no red, no shake. */
  '[data-rsvp-needed]::after{content:attr(data-rsvp-needed);display:block;margin-top:.375rem;font-size:.875rem;line-height:1.25rem;font-weight:500;color:rgb(var(--color-ink) / .8)}',
].join('');

/**
 * PROGRESS, AS ONE UNIT. Back on the left (kept, invisible, on the first
 * screen so nothing shifts), the dots in the middle, an equal spacer on the
 * right so the unit stays centred under the couple's mark. `role="progressbar"`.
 *
 * 🔵 DOTS ONLY — NO "N OF M" (owner's live walk of 2026-10-12 on his own
 * invitation: screen 1 read "1 of 3", and after "Joyfully accepts" screen 2 read
 * "2 of 4"). The number of questions is not known until the guest answers the
 * first one: a yes opens the questions only somebody who is coming is asked
 * (the tagging question, their plus-ones, a meal…), so any total said on screen
 * 1 is a guess, and a total that changes mid-way reads as the form moving the
 * goalposts. So the count is never said in words, and:
 *
 *   · ONE DOT PER STEP KNOWN SO FAR — the steps the answers given so far ask
 *     for, so a yes adds its dots quietly at the end of the row;
 *   · EVERY DOT KEEPS ITS SIZE — a fixed dot, never a share of a fixed bar, so a
 *     dot added at the end can never shrink the ones already filled (with
 *     `flex-1` segments, 1 of 2 → 2 of 6 drew LESS bar filled after going
 *     forward: progress that reads as going backwards);
 *   · the filled dots are the screens behind the guest and the one they are on,
 *     so going forward always fills one more.
 *
 * The screen reader is told which question it is ("Question 2"), never a total
 * that may still change. (Controller's call, 2026-10-12, under the 2026-10-11
 * "OK ALL" delegation.)
 */
export function RsvpStepProgress({
  index,
  total,
  onBack,
}: {
  index: number;
  total: number;
  onBack: () => void;
}) {
  const label = `Question ${formatCount(index + 1)}`;
  return (
    <div className="mb-5 grid grid-cols-[4rem_1fr_4rem] items-center" data-rsvp-progress="">
      <button
        type="button"
        onClick={onBack}
        disabled={index === 0}
        aria-hidden={index === 0 || undefined}
        tabIndex={index === 0 ? -1 : undefined}
        className="-ml-2 min-h-[44px] justify-self-start px-2 text-sm font-medium text-ink/75 hover:text-ink disabled:invisible"
      >
        ‹ Back
      </button>
      <div className="flex flex-col items-center" data-rsvp-progress-unit="">
        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuenow={index + 1}
          aria-valuetext={label}
          aria-label={label}
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              aria-hidden
              data-rsvp-dot={i <= index ? 'done' : ''}
              className={`${RSVP_PROGRESS_DOT} ${i <= index ? 'bg-ink' : 'bg-ink/15'}`}
            />
          ))}
        </div>
      </div>
      <span aria-hidden />
    </div>
  );
}

/** One progress dot — a FIXED size, so a dot added for a later question never shrinks the ones before it. */
export const RSVP_PROGRESS_DOT = 'h-2 w-2 shrink-0 rounded-full';

/**
 * The one action at the foot of a screen. On the answer screen there is none —
 * the tap is the answer (the approved drawing's "Tap one to continue").
 */
export function RsvpStepNext({ awaitingTap, onNext, hint = null }: { awaitingTap: boolean; onNext: () => void; hint?: string | null }) {
  if (awaitingTap) {
    const own = RSVP_FORM_WORD_DEFAULT.hint.celebrate;
    return (
      <p data-rsvp-line="hint" data-rsvp-word="rsvp:hint" data-rsvp-default={own} className="flex min-h-[48px] items-center justify-center text-sm text-ink/70">
        {hint || own}
      </p>
    );
  }
  return (
    <button type="button" onClick={onNext} className="button-primary min-h-[48px] w-full">
      Next
    </button>
  );
}

/** The first painted background behind `el` — what a sticky bar must wear to hide what scrolls under it. */
function groundBehind(el: HTMLElement): string {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const bg = getComputedStyle(n).backgroundColor;
    if (bg && bg !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(bg)) return bg;
  }
  return 'transparent';
}
