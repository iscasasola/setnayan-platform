'use client';

import type { ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { InfoTip } from '@/app/_components/info-tip';
import { BASIC_SETUP_HOME, basicSetupLine, clientEventHoldTitle, isClientEventPage, pageIsHeld, type BasicSetupHold } from '@/lib/basic-setup-gate';
import type { ProfileFieldData } from '@/app/vendor-dashboard/shop/_components/editable-row';

// Your details' rows (and their map) load only where a client's event waits — never with every supplier page.
const SetupBeforeEvent = dynamic(() => import('./setup-before-event').then((m) => m.SetupBeforeEvent));

/**
 * 🧰 BASIC SETUP FIRST (owner 2026-10-29: "complete the basic setup of their shop. Which is a must before they can do
 * anything"). The supplier layout's ONE hold: on a held page it draws a calm "Finish your basic setup first" with one
 * button back to Today's setup — never a dead end, never an error. Every open page (Today, Your details, Events you
 * run, chat, the account) renders as it always did. The rule is `pageIsHeld` (`lib/basic-setup-gate.ts`); this only
 * draws it. Wraps the page body only — the top bar (sign-out under the avatar) and the bottom bar stay.
 */
export function BasicSetupHold({
  hold,
  children,
  at,
  fields = null,
}: {
  hold: BasicSetupHold | null;
  children: ReactNode;
  /** /dev only — the address to judge instead of the browser's (the lab draws the supplier pages at /dev/…). */
  at?: string;
  /** The shop's own values, for the boxes a waiting client's event asks for (`setup-before-event.tsx`). */
  fields?: ProfileFieldData | null;
}) {
  const live = usePathname() ?? '';
  const pathname = at ?? live;
  const seg = useSearchParams()?.get('seg') ?? null;
  if (!pageIsHeld(pathname, hold, seg) || !hold) return <>{children}</>;
  // 🚪 A client's event: what is left is asked right here, and the event opens on this same page when it is in.
  const event = fields !== null && isClientEventPage(pathname);
  const title = event ? clientEventHoldTitle(hold) : 'Finish your basic setup first';
  return (
    <section
      data-basic-setup-hold=""
      aria-labelledby="basic-setup-hold-title"
      className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-4 py-10"
    >
      <h1 id="basic-setup-hold-title" className="font-serif text-[24px] italic leading-tight text-ink">
        <InfoTip label={title} align="start">
          Clients see your shop once its basics are in — your logo, name, address, contact, the year you started and
          what you do. Your messages, your settings, your clients&rsquo; events and any event you run stay open meanwhile.
        </InfoTip>
      </h1>
      <p className="mt-1 text-[15px] text-ink/70" data-basic-setup-left="">
        {basicSetupLine(hold)}
      </p>
      {event ? (
        <div className="mt-4">
          <SetupBeforeEvent hold={hold} data={fields} />
        </div>
      ) : (
        <div className="mt-5">
          <ActionButton tone="brand" main icon={ArrowLeft} label="Back to setup" href={BASIC_SETUP_HOME} className="min-h-11" />
        </div>
      )}
    </section>
  );
}
