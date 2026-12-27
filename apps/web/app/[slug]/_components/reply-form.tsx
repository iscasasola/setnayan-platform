'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { unstable_rethrow } from 'next/navigation';
import { SubmitButton } from '@/app/_components/submit-button';
import { REPLY_NOT_SENT, makeReplySender, replyAnswerMissing } from '@/lib/reply-send';
import {
  REPLY_DRAFT_KEPT,
  clearReplyDraft,
  draftFor,
  readReplyDraft,
  redirectIsARefusal,
  replyDraftStore,
  saveReplyDraft,
  takeReplyDraft,
  type DraftBox,
} from '@/lib/reply-draft';
import { RSVP_NEEDED_WORDS } from './rsvp-one-at-a-time';
import { MOBILE_NEEDED, MOBILE_TOO_SHORT, mobileIsEnough, mobileNeededForPress } from '@/lib/mobile-number';

/**
 * THE REPLY CARD'S `<form>` — the same element, with the press caught.
 * (lib/reply-send.ts has the story and the three outcomes.)
 *
 * 🧾 IT DRAWS EXACTLY WHAT THE CARD DREW. One `<form>` with the attributes it
 * is given, its children, and NOTHING else until a send fails — so the card's
 * HTML is the recorded bytes (`the-reply-card-is-todays-page.test.ts`) and its
 * layout does not move. Only a failed send adds one line, under the button.
 *
 * 🔌 WITHOUT JAVASCRIPT IT IS STILL THE PLAIN FORM. `action` stays the server
 * action on the element itself, so the browser posts it with no script at all
 * (a server action handed to a client component keeps its form encoding when
 * the page is rendered on the server — seen in the served HTML: `method="POST"`
 * and the `$ACTION_…` fields). `onSubmit` only exists once hydrated.
 *
 * ── HOW THE PRESS IS CAUGHT, AND WHY IT IS NOT A TRANSITION ────────────────
 * `onSubmit` prevents React's own run of the action and runs it itself,
 * awaited in a try (`makeReplySender`). The pending state is THIS component's
 * (`sending`), handed to the card's button through `ReplySubmit`.
 *
 * ⚠ IT WAS FIRST BUILT ON `useTransition` + `useFormStatus`, AND THAT COULD NOT
 * END ON A TIME LIMIT. Seen in a real browser (2026-10-11, the dev lab's reply
 * sheet, a request that never answers): at 20 s the "not sent" line appeared —
 * and the "Saving" veil was still over it, the button still disabled. React
 * ties a form's pending status to the WHOLE async action, and Next sends a
 * server action inside a transition of its own, so the status cannot end
 * before the request does. Two things follow, and both are load-bearing:
 *
 *   1 · the send is NOT started inside a transition, and
 *   2 · it is started one task AFTER the submit event (`setTimeout 0`). Next's
 *       own transition, begun during the event, is what makes React mark the
 *       form pending for a prevented submit — a status only the request can
 *       end. Started a task later, the form never enters it.
 *
 * NEXT'S OWN SIGNALS. A landed reply answers with a REDIRECT. By the time the
 * call rejects with Next's redirect error, Next has already applied the
 * navigation itself — so the error is NOT thrown back into React: doing that
 * from here (a second, urgent update racing the navigation's own commit) left
 * a BLANK PAGE after a landed reply, with React failing to remove a node (seen
 * in the browser against a real redirecting action, 2026-10-11; the plain form
 * on the same page landed fine). The form only ends its own "Sending…". A
 * not-found — the one other signal — is kept in state and thrown in render for
 * Next's boundary.
 */

/** Next's redirect, as a rejected server action carries it (`digest: 'NEXT_REDIRECT;…'`). */
function isRedirectSignal(thrown: unknown): boolean {
  const digest = (thrown as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

/** `rsvp_status` as this press would send it (the pressed button's own value included). */
function answerOf(form: HTMLFormElement, submitter: HTMLElement | null): string | null {
  let data: FormData;
  try {
    data = new FormData(form, submitter);
  } catch {
    data = new FormData(form);
  }
  const answer = data.get('rsvp_status');
  return typeof answer === 'string' ? answer : null;
}

/** `true`/`false` inside a `ReplyForm`; `null` outside one (the button then reads React's form status). */
const ReplySending = createContext<boolean | null>(null);
/** ✋ The card asks yes or no and neither is picked yet (`replyAnswerMissing`): its Send waits. */
const ReplyAnswerMissing = createContext(false);

/** The `rsvp_status` radios this form drew — the answer it asks for. */
function answerRadios(form: HTMLFormElement): HTMLInputElement[] {
  return Array.from(form.querySelectorAll<HTMLInputElement>('input[type="radio"][name="rsvp_status"]'));
}

/** The form's own boxes, as the draft reads them. */
function boxesOf(form: HTMLFormElement): (DraftBox & HTMLInputElement)[] {
  return Array.from(form.querySelectorAll<DraftBox & HTMLInputElement>('input,select,textarea'));
}

/** Puts a guest's own unsent words back. True when any box changed. */
function fillFromDraft(form: HTMLFormElement, owner: string): boolean {
  const draft = takeReplyDraft(replyDraftStore(), owner, Date.now());
  if (!draft) return false;
  let any = false;
  for (const box of boxesOf(form)) {
    const kept = draftFor(draft, box);
    if (!kept) continue;
    any = true;
    if ('checked' in kept) box.checked = kept.checked;
    else {
      box.value = kept.value;
      // A +1's name draws its "They're coming" tick — its own listener has to hear the name came back.
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  // Told to the form ITSELF, not from a radio: the one-question card reads a radio's change as a tap and moves on.
  if (any) form.dispatchEvent(new Event('change'));
  return any;
}

/** Drawn at the box it is about, or in place where there is no box on screen. */
const sayAt = (at: HTMLElement | null, words: ReactNode) => (at ? createPortal(words, at) : words);

/**
 * The words for a required box this press left open: the box's own (`data-needed-words`), else the calm line where the
 * field names a place for one (`data-needed-at`) — the one-question card's words. Null: the browser says it.
 */
export function neededWordsOf(box: HTMLElement): { at: HTMLElement; words: string } | null {
  const at = box.closest<HTMLElement>('[data-needed-at]');
  return at ? { at, words: box.dataset.neededWords ?? at.dataset.neededWords ?? RSVP_NEEDED_WORDS } : null;
}

/** Said when a box that is not on screen holds the press back. */
export const REPLY_UNSEEN_BOX = 'Your reply has not been sent yet. Please choose your answer above again, then send.';

/** The Mobile box, when this press needs a number and the box holds none that counts. Null: nothing stands in the way. */
function mobileRefused(form: HTMLFormElement, submitter: HTMLElement | null): HTMLInputElement | null {
  const mobile = form.querySelector<HTMLInputElement>('input[name="contact_mobile"]:not([type="hidden"])');
  if (!mobile || mobileIsEnough(mobile.value)) return null;
  const needed = mobileNeededForPress({
    answer: answerOf(form, submitter),
    boxRequired: mobile.required,
    markedRequiredForYes: form.querySelector('label[for="contact_mobile"] .attend-mark') !== null,
  });
  return needed ? mobile : null;
}

export function ReplyForm({
  action,
  draftOwner,
  children,
  ...rest
}: {
  action: (formData: FormData) => void | Promise<void>;
  /** Whose unsent words this card keeps ("event/guest") — absent on a card that keeps none (lib/reply-draft.ts). */
  draftOwner?: string;
  children: ReactNode;
  className?: string;
} & Record<`data-${string}`, string | boolean | undefined>) {
  const [sending, setSending] = useState(false);
  const [notSent, setNotSent] = useState(false);
  /** A yes with no usable mobile number: nothing is sent, and the form says why (lib/mobile-number.ts). */
  const [mobileNeeded, setMobileNeeded] = useState<false | 'none' | 'short'>(false);
  /** Where that line is said: right under the number's own box. Null when the box is not on screen: under Send then. */
  const [mobileAt, setMobileAt] = useState<HTMLElement | null>(null);
  /** A box the guest cannot see refused the press: nothing is sent, and the form says so. */
  const [unseen, setUnseen] = useState(false);
  /** The first required box this press left open, and where its line goes. */
  const [needed, setNeeded] = useState<{ box: HTMLInputElement; at: HTMLElement; words: string } | null>(null);
  const [signal, setSignal] = useState<{ thrown: unknown } | null>(null);
  /* ✋ SEND WAITS FOR YES OR NO (MASTER-PLAN B8). Read off the form once it is in the page and on every change — never
     on the server: the card's HTML stays the recorded bytes, and without a script the radios' own `required` holds. */
  const formEl = useRef<HTMLFormElement>(null);
  const [answerMissing, setAnswerMissing] = useState(false);
  const readAnswer = () => {
    if (formEl.current) setAnswerMissing(replyAnswerMissing(answerRadios(formEl.current)));
  };
  useEffect(readAnswer, []);
  /* 📝 AN UNSENT REPLY COMES BACK (lib/reply-draft.ts). Before paint and before the one-question card counts its
     screens, so both read the words as they are. */
  const [kept, setKept] = useState(false);
  useLayoutEffect(() => {
    if (draftOwner && formEl.current && fillFromDraft(formEl.current, draftOwner)) setKept(true);
  }, [draftOwner]);
  const keepDraft = () => {
    if (draftOwner && formEl.current && !pressed.current) {
      saveReplyDraft(replyDraftStore(), draftOwner, readReplyDraft(boxesOf(formEl.current)), Date.now());
    }
  };
  const onEdit = () => {
    readAnswer();
    keepDraft();
    setUnseen(false);
    setNeeded((was) => (was && was.box.isConnected && !was.box.validity.valid ? was : null));
    // The line about the number goes the moment the number is one, so it never stays beside a good one.
    if (mobileNeeded && formEl.current && !mobileRefused(formEl.current, null)) setMobileNeeded(false);
  };
  /* 🫥 A PRESS ALWAYS SAYS SOMETHING. The browser points at a refused box; one that is not drawn has nowhere to point,
     and Send looked dead. The boxes that have words of their own say them where they stand (the number, a +1's tick,
     the Terms), instead of the browser's general line. (The one-question card does all of this itself.) */
  useEffect(() => {
    const form = formEl.current;
    if (!form) return;
    /* One press asks every open box, and more than once (the button looks first, then the browser): the first box
       speaks, and while its line is ours the browser's is cancelled for all of them, or it would cover ours. */
    let first = true;
    let ours = false;
    const onInvalid = (e: Event) => {
      const box = e.target as HTMLInputElement;
      if (ours) e.preventDefault();
      if (box.getClientRects().length === 0) {
        if (!box.closest('[data-rsvp-away]')) setUnseen(true);
        return;
      }
      if (form.querySelector('[data-rsvp-needed-say]') || !first) return;
      first = false;
      window.setTimeout(() => {
        first = true;
        ours = false;
      }, 0);
      const own = neededWordsOf(box);
      const isMobile = box.name === 'contact_mobile';
      setMobileNeeded(isMobile ? 'none' : false);
      setMobileAt(isMobile ? box.parentElement : null);
      setNeeded(own && !isMobile ? { box, ...own } : null);
      if (!own && !isMobile) return;
      // Cancelling the browser's line cancels its walk to the box too, so that is done here.
      ours = true;
      e.preventDefault();
      box.focus({ preventScroll: true });
      box.scrollIntoView({ block: 'center' });
    };
    form.addEventListener('invalid', onInvalid, true);
    return () => form.removeEventListener('invalid', onInvalid, true);
  }, []);
  // "Not you? Switch" (a plain form to `/sign-out`) hands the phone to someone else: the words go first.
  useEffect(() => {
    if (!draftOwner) return;
    const onLeave = (e: Event) => {
      if ((e.target as HTMLFormElement).getAttribute('action')?.endsWith('/sign-out')) clearReplyDraft(replyDraftStore());
    };
    document.addEventListener('submit', onLeave, true);
    return () => document.removeEventListener('submit', onLeave, true);
  }, [draftOwner]);
  const sender = useRef<ReturnType<typeof makeReplySender> | null>(null);
  if (!sender.current) sender.current = makeReplySender({ rethrow: unstable_rethrow });
  const pressed = useRef(false);
  const line = useRef<HTMLParagraphElement>(null);
  // Set on every mount, not only cleared on unmount: React's development
  // double-mount runs the cleanup once, and a ref that is only ever cleared
  // would leave the form unable to end its own "Sending…" (seen in the lab).
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The line appears under the button the guest just pressed; make sure it is
  // on screen (a sheet's own scroller, a phone's home bar) without moving a
  // page that already shows it.
  useEffect(() => {
    // Beside the number's box the guest is already there (`onSubmit` brought them): never scroll them away from it.
    if (notSent || unseen || (mobileNeeded && !mobileAt)) line.current?.scrollIntoView({ block: 'nearest' });
  }, [notSent, unseen, mobileNeeded, mobileAt]);

  // Next's not-found (never its redirect — see above), handed to its boundary.
  if (signal) throw signal.thrown;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    /* 📱 A YES NEEDS A NUMBER OF AT LEAST SEVEN DIGITS (owner 2026-10-11). Whether
       THIS press needs one is read off what the card already shows — the box is
       `required`, or the answer is a yes and the card marks Mobile "(required)"
       for a yes (`mobileNeededForPress`, lib/mobile-number.ts, which says why it
       is not the `required` property alone). Nothing is sent, the form is
       untouched, and the reason is said under the button in the words the server
       uses for the same refusal. */
    const mobile = mobileRefused(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    if (mobile) {
      setNotSent(false);
      setNeeded(null);
      // Something is typed but it is no number yet: told so. "Please add your mobile number" read as if nothing was typed.
      setMobileNeeded(mobile.value.trim() ? 'short' : 'none');
      const drawn = mobile.getClientRects().length > 0;
      setMobileAt(drawn ? mobile.parentElement : null);
      mobile.focus({ preventScroll: true });
      if (drawn) mobile.scrollIntoView({ block: 'center' });
      return;
    }
    setMobileNeeded(false);
    const send = sender.current!;
    // A second press while one is out sends nothing. `pressed` is set HERE,
    // synchronously — state would still read "not sending" for a second submit
    // in the same frame, and the sender is not busy until its task runs.
    if (pressed.current || send.busy()) return;
    pressed.current = true;
    const form = e.currentTarget;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    let data: FormData;
    try {
      data = new FormData(form, submitter);
    } catch {
      data = new FormData(form);
    }
    setNotSent(false);
    setSending(true);
    // One task later, and outside any transition — see the note above.
    window.setTimeout(() => {
      void send
        .press(async () => action(data))
        .then(
          (outcome) => {
            if (outcome === 'sent' && draftOwner) clearReplyDraft(replyDraftStore());
            pressed.current = false;
            if (!mounted.current) return;
            if (outcome === 'not_sent') setNotSent(true);
            setSending(false);
          },
          (thrown: unknown) => {
            pressed.current = false;
            // Landed: nothing is left unsent. A refusal is a redirect too, and keeps the words.
            if (draftOwner && isRedirectSignal(thrown) && !redirectIsARefusal((thrown as { digest: string }).digest)) {
              clearReplyDraft(replyDraftStore());
            }
            if (!mounted.current) return;
            // A redirect: the reply landed and Next has ALREADY applied the
            // navigation. Nothing to throw — only the pending state to end
            // (the redirect may land on this same page, with its flash line).
            if (isRedirectSignal(thrown)) setSending(false);
            else setSignal({ thrown });
          },
        );
    }, 0);
  }

  return (
    <ReplySending.Provider value={sending}>
      <ReplyAnswerMissing.Provider value={answerMissing}>
      <form ref={formEl} action={action} onSubmit={onSubmit} onChange={onEdit} {...rest}>
        {children}
        {notSent ? (
          <p ref={line} role="alert" data-reply-not-sent="" className="scroll-mb-6 text-sm font-medium text-terracotta-700">
            {REPLY_NOT_SENT}
          </p>
        ) : null}
        {mobileNeeded && !notSent ? (
          sayAt(
            mobileAt,
            <p ref={line} role="alert" data-reply-mobile-needed="" className="scroll-mb-6 text-sm font-medium text-terracotta-700">
              {mobileNeeded === 'short' ? <>{MOBILE_TOO_SHORT}. Your reply has not been saved yet.</> : <>{MOBILE_NEEDED}</>}
            </p>,
          )
        ) : needed && !notSent ? (
          sayAt(
            needed.at,
            <p role="alert" data-reply-needed="" className="mt-1.5 text-sm font-medium text-terracotta-700">
              {needed.words}
            </p>,
          )
        ) : unseen && !notSent ? (
          <p ref={line} role="alert" data-reply-unseen-box="" className="scroll-mb-6 text-sm font-medium text-terracotta-700">
            {REPLY_UNSEEN_BOX}
          </p>
        ) : kept && !notSent ? (
          /* One slot with the line above, so the card's children (and the ids React counts from them) stay as recorded. */
          <p role="status" data-reply-draft-kept="" className="text-sm text-ink/70">
            {REPLY_DRAFT_KEPT}
          </p>
        ) : null}
      </form>
      </ReplyAnswerMissing.Provider>
    </ReplySending.Provider>
  );
}

/**
 * The reply card's button: the app's `SubmitButton`, told when THIS form is
 * sending. Same markup, same "Sending…", same veil — but both end when the
 * send settles OR its time limit passes, whichever is first. Outside a
 * `ReplyForm` it is `SubmitButton`, unchanged.
 */
export function ReplySubmit(props: Omit<ComponentProps<typeof SubmitButton>, 'pending'>) {
  const sending = useContext(ReplySending);
  // ✋ Disabled until yes or no is picked, on a card that asks (`replyAnswerMissing`).
  const answerMissing = useContext(ReplyAnswerMissing);
  return (
    <SubmitButton
      {...props}
      disabled={Boolean(props.disabled) || answerMissing}
      {...(answerMissing ? { 'data-waits-for-answer': '' } : {})}
      pending={sending ?? undefined}
    />
  );
}
