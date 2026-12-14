/**
 * /dev/lock-card-lab — fixture data, no sign-in, no database. DEV-ONLY: production builds 404 this route.
 *
 * The §4 proof for Phase 8 board 6 (`build-sessions/phase8-layouts-2026-12-08/layout-lock-card.html`): the REAL
 * shared `LockCard` in the Live Watch states the board draws: Full, Event ended, Couldn't read, Verifying payment,
 * Active on this event, and the Ghost. The live page (`studio/live-studio-control/page.tsx`) is an async server
 * component behind sign-in; this lab hands the same card the same words with a sample price.
 *
 *   ?state=full|ended|unread|verifying|active|loading   one state (default: every state, stacked)
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LockOpen, RefreshCw, Rocket, Clock3 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { LockCard, LockCardGhost, type LockCardItem } from '@/app/_components/lock/lock-card';
import { EVENT_PLAN_NAMES } from '@/lib/event-plans';

const ITEMS: LockCardItem[] = [
  { title: 'More than one camera', line: 'Phones join as cameras with a QR' },
  { title: 'A control room', line: 'Cut between cameras live' },
  { title: 'Your venue screens', line: 'Show the stream in the room' },
  { title: 'A link for everyone far away', line: 'Opens in any browser' },
];
// Lab sample only: the live page reads the price from platform_retail_catalog_v2 through formatPhp.
const SAMPLE_PRICE = '₱ amount';
const HERE = '/dev/lock-card-lab';

const goLiveFree = (
  <>
    <Link href={HERE} className="underline underline-offset-2 hover:text-ink">
      Go live with one camera
    </Link>{' '}
    — included
  </>
);

const STATES = {
  full: (
    <LockCard
      data="lab-full"
      eyebrow="Live Watch"
      title="Stream it live — your way."
      line="One price, per event — the single-camera livestream stays included."
      action={<ActionButton tone="brand" main filled icon={<LockOpen aria-hidden />} label="Unlock Live Watch" href={HERE} />}
      price={SAMPLE_PRICE}
      fine={['one price per event', `Included in ${EVENT_PLAN_NAMES.ultra}`, goLiveFree]}
      items={ITEMS}
    />
  ),
  ended: (
    <LockCard
      data="lab-ended"
      eyebrow="Live Watch"
      title="Stream it live — your way."
      line="One price, per event — the single-camera livestream stays included."
      action={null}
      status={{ label: 'Event ended', tone: 'muted' }}
      fine={['Your event ended. Past purchases stay available; new purchases are paused.']}
      items={ITEMS}
    />
  ),
  unread: (
    <LockCard
      data="lab-unread"
      eyebrow="Live Watch"
      title="Stream it live — your way."
      line="One price, per event — the single-camera livestream stays included."
      action={<ActionButton tone="brand" main icon={<RefreshCw aria-hidden />} label="Try again" href={HERE} />}
      price="Couldn’t read"
      fine={['We couldn’t check your plan, try again. You have not been charged.', goLiveFree]}
      items={ITEMS}
    />
  ),
  verifying: (
    <LockCard
      data="lab-verifying"
      eyebrow="Live Watch"
      title="Stream it live — your way."
      line="One price, per event — the single-camera livestream stays included."
      action={<ActionButton tone="warn" icon={<Clock3 aria-hidden />} label="Verifying" href={HERE} />}
      status={{ label: 'Verifying payment', tone: 'accent' }}
      fine={['Order O-SAMPLE · we confirm it once your payment is in.', goLiveFree]}
      items={ITEMS}
    />
  ),
  active: (
    <LockCard
      data="lab-active"
      eyebrow="Live Watch"
      title="Stream it live — your way."
      line="One price, per event — the single-camera livestream stays included."
      action={<ActionButton tone="brand" main filled icon={<Rocket aria-hidden />} label="Open controller" href={HERE} />}
      status={{ label: 'Active on this event', tone: 'success' }}
      items={ITEMS}
    />
  ),
  loading: <LockCardGhost eyebrow="Live Watch" actionLabel="Unlock Live Watch" fine="one price per event" />,
} as const;

type StateKey = keyof typeof STATES;

export default async function LockCardLab({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { state } = await searchParams;
  const one = state && state in STATES ? (state as StateKey) : null;
  const keys = one ? [one] : (Object.keys(STATES) as StateKey[]);
  return (
    <main className="mx-auto max-w-5xl space-y-sn-5 px-sn-4 py-sn-5">
      {keys.map((k) => (
        <div key={k} className="space-y-sn-2" data-lab-state={k}>
          {one ? null : <p className="text-sn-sm font-semibold text-ink/60">{k}</p>}
          {STATES[k]}
        </div>
      ))}
    </main>
  );
}
