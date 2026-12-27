/**
 * apps/web/lib/panood-one-runner.ts
 *
 * ONE SCREEN RUNS THE SHOW. A phone sends its picture to one screen only, so two control rooms that both answer it
 * spoil the connection for each other. This is the pure half of who may answer (`lib/panood-webrtc.ts` does the rest):
 *   · a screen that opens asks first (`runner-ask`); nobody answers within 1.5 s: it runs the show;
 *   · somebody answers (`runner-here`): it connects nothing and stands by, asking again every 5 s;
 *   · two that open together: the one that goes first answers the other while both still ask;
 *   · no answer for 15 s: it asks once more, and only then runs the show itself;
 *   · "Run it here" (`runner-take`): every other screen stands by at once;
 *   · a screen that leaves says so (`runner-bye`), and the waiting one asks at once;
 *   · a screen that was offline or asleep asks again before it goes on;
 *   · a screen that sends the show to the viewers (the desktop app, or a program window that is open) goes before one
 *     that can't, unless "Run it here" was pressed there: after a gap it gets the show back by itself.
 * Being here is only ever an ANSWER, never a timer of the running screen: a tab in the background has slowed timers but
 * hears a question at once, so a healthy show is not taken away.
 * The screens speak on a channel of their own, which no phone joins. A screen it refuses runs the show, as if alone.
 * Two that run at the same time settle it by `goesFirst`, the same on both sides.
 */

export const NOBODY_ANSWERS_MS = 1_500;
export const STAND_BY_ASKS_EVERY_MS = 5_000;
export const RUNNER_GONE_AFTER_MS = 15_000;
/** A page whose clock jumped this far was asleep. */
export const ASLEEP_MS = 20_000;

export type RunnerRole = 'asking' | 'runs' | 'stands-by';
/** How a screen sends the show to the viewers: its own encoder (the desktop app), or a program window that is captured. */
export type SendsBy = 'app' | 'window' | null;
export type RunnerClaim = { id: string; since: number; took: number; pictures: boolean; sends: SendsBy };

/** Of two screens that both run the show: the last "Run it here", else the one that sends it to the viewers, else the
 *  one with pictures, else the older. */
export function goesFirst(a: RunnerClaim, b: RunnerClaim): boolean {
  if (a.took !== b.took) return a.took > b.took;
  if (!a.sends !== !b.sends) return Boolean(a.sends);
  if (a.pictures !== b.pictures) return a.pictures;
  if (a.since !== b.since) return a.since < b.since;
  return a.id < b.id;
}

function claimFrom(v: unknown): RunnerClaim | null {
  const c = v as Partial<RunnerClaim> | null;
  if (!c || typeof c.id !== 'string' || typeof c.since !== 'number' || typeof c.took !== 'number') return null;
  return { id: c.id, since: c.since, took: c.took, pictures: c.pictures === true, sends: c.sends === 'app' || c.sends === 'window' ? c.sends : null };
}

export function oneRunner({
  id,
  send,
  hasPictures,
  sends = () => null,
  onRole,
  onOther,
  now = Date.now,
}: {
  id: string;
  send: (event: 'runner-ask' | 'runner-here' | 'runner-take' | 'runner-bye', payload: Record<string, unknown>) => void;
  /** Does this screen have a connected camera? */
  hasPictures: () => boolean;
  /** Does this screen send the show to the viewers, or would it if it ran the show? */
  sends?: () => SendsBy;
  onRole: (role: RunnerRole) => void;
  /** Standing by: how the screen that runs the show sends it to the viewers, if it does. */
  onOther?: (sends: SendsBy) => void;
  now?: () => number;
}) {
  let role: RunnerRole = 'asking';
  let since = now();
  let took = 0;
  let askedAt: number | null = null; // null: not on the channel yet
  let heardAt = 0; // when a running screen last answered
  let lastTick = now();
  let leftAt: number | null = null; // said goodbye, and may be gone the next moment

  const claim = (): RunnerClaim => ({ id, since, took, pictures: hasPictures(), sends: sends() });
  const become = (next: RunnerRole) => {
    if (role === next) return;
    role = next;
    onRole(next);
  };
  const ask = () => {
    askedAt = now();
    send('runner-ask', claim());
  };
  const run = () => {
    since = now();
    become('runs');
    send('runner-here', claim());
  };
  const standBy = (other: RunnerClaim | null) => {
    heardAt = now();
    took = 0;
    onOther?.(other?.sends ?? null); // before the role, which is judged by it
    become('stands-by');
  };

  return {
    role: () => role,
    /** On the channel: the first time, or again after a gap. */
    joined: () => {
      since = now(); // whoever ran the show meanwhile is the older one
      took = 0;
      ask();
      if (role === 'runs') send('runner-here', claim());
    },
    /** The screens' own channel is not open, and never was: it runs the show without asking. */
    alone: () => {
      if (askedAt === null && role === 'asking' && leftAt === null) become('runs');
    },
    /** The channel is gone for now: nothing may be decided until it is back. */
    lost: () => {
      askedAt = null;
    },
    heard: (event: string, payload: unknown) => {
      const from = (payload as { id?: unknown } | null)?.id;
      if (typeof from !== 'string' || from === id || leftAt !== null) return;
      if (event === 'runner-ask') {
        const other = claimFrom(payload);
        if (role === 'runs' || (role === 'asking' && askedAt !== null && other && goesFirst(claim(), other)))
          send('runner-here', claim());
      } else if (event === 'runner-take') {
        standBy(claimFrom(payload));
      } else if (event === 'runner-bye') {
        if (role === 'stands-by') {
          heardAt = now() - RUNNER_GONE_AFTER_MS;
          become('asking');
          ask();
        }
      } else if (event === 'runner-here') {
        const other = claimFrom(payload);
        if (!other) return;
        const mine = claim();
        if (role !== 'runs') {
          // Whoever runs keeps it, except that a show nobody sends goes to the screen that can.
          if (mine.sends && !other.sends && other.took === 0) run();
          else standBy(other);
        } else if (goesFirst(other, mine)) standBy(other);
        else send('runner-here', claim()); // the other one did not know
      }
    },
    /** "Run it here". */
    take: () => {
      if (role === 'runs') return;
      since = now();
      took = since;
      send('runner-take', claim());
      run();
    },
    /** Whether this screen sends has changed: the others hear it at once. */
    sendsChanged: () => {
      if (askedAt === null || leftAt !== null) return;
      if (role === 'runs') send('runner-here', claim());
      else ask();
    },
    /** Once a second. */
    tick: () => {
      const t = now();
      const slept = t - lastTick > ASLEEP_MS;
      lastTick = t;
      if (askedAt === null) return;
      if (leftAt !== null) {
        if (t - leftAt < 3_000) return;
        leftAt = null; // still here after all: ask who runs the show now
        since = t;
        took = 0;
        return ask();
      }
      if (role === 'runs') {
        if (slept) {
          since = t;
          took = 0;
          ask();
        }
        return;
      }
      if (slept) return ask(); // what was heard before says nothing now
      if (role === 'asking') {
        if (t - askedAt >= NOBODY_ANSWERS_MS) run();
        return;
      }
      if (t - heardAt >= RUNNER_GONE_AFTER_MS) {
        become('asking');
        ask();
      } else if (t - askedAt >= STAND_BY_ASKS_EVERY_MS) ask();
    },
    /** `say`: how the last word goes out, for a page the live channel will not outlive. */
    leave: (say: (event: 'runner-bye', payload: Record<string, unknown>) => void = send) => {
      leftAt = now();
      if (role === 'runs' && askedAt !== null) say('runner-bye', { id });
    },
  };
}

/** What a screen that stands by says. */
export function standByWords(other: SendsBy, mine: SendsBy): { line: string; more: string } {
  if (other) return { line: 'The show is run on another screen.', more: 'It is sending the show to your viewers.' };
  if (mine)
    return {
      line: 'The show is run on another screen.',
      more: 'That one can’t send it to your viewers. Run it here to send it.',
    };
  return { line: 'The show is run on another screen.', more: 'If you run it here, the pictures are away for a few seconds.' };
}

/** What "Run it here" asks first when the other screen sends the show to the viewers; null: nothing to ask. */
export function runHereQuestion(other: SendsBy, mine: SendsBy): { title: string; body: string; confirmLabel: string; cancelLabel: string } | null {
  if (!other) return null;
  const body = !mine
    ? 'Your viewers will stop seeing the show, because this screen can’t send it. They see it again when the other screen runs it.'
    : `Your viewers may lose the picture for a few seconds.${
        other === 'app' ? ' The other screen will need its stream key again before it can send the show.' : ''
      }`;
  return { title: 'Run it here?', body, confirmLabel: 'Run it here', cancelLabel: 'Not now' };
}
