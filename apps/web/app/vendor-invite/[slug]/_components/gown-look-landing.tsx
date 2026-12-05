/**
 * 👗 THE SHORTLIST LANDING WITH A SHARED LOOK — drawing `prototypes/gown_maker_way_in_2026-12-03/`, frames C1 · C2 · C4
 * (owner "Approve all four", 3 Dec 2026). The page reads; these draw. The lab (`/dev/gown-maker-lab?view=wayin`) draws
 * the same parts on sample reads, so what the owner approves in the lab is what the page shows.
 *
 *   · GownLookLanding — the shop's header (logo, else initials · name · category · city), the gown's picture (its photo,
 *     else the design card's small figure), "A gown design for your <event>", the line, then the page's action zone.
 *   · InviteStartPlan — C1, signed out: Start my <event> plan · No account needed… · I already have an account.
 *   · InviteEventForm — C2, signed in: Add to which event? ▾ · Add and open the chat · Start a new event.
 *   · InviteReadFailed — C4: the shop's page could not be read (never "not found").
 *
 * No price anywhere. Server-safe (no client code of its own).
 */
import type { ReactNode } from 'react';
import Image from 'next/image';
import { CalendarPlus, LogIn, MessageCircle, Plus, RotateCw } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { actionButtonClass } from '@/components/action-button-class';
import { ErrorState } from '@/app/_components/states/error-state';
import { SubmitButton } from '@/app/_components/submit-button';
import { TEMPLATE_SUBLINE, TemplateSection } from '@/app/_components/template-rows';
import { GownSketch, gownSketchConfig } from '@/app/_components/plan3d/kit/gown-sketch';
import { GOWN_LOOK_PARAM } from '@/lib/gown-maker';
import { CLIENT_INVITE_PARAM } from '@/lib/own-clients';
import { OFFLINE_QR_PARAM } from '@/lib/supplier-offline/qr';
import { claimVendorInviteToEvent } from '../actions';
import { EventPick, type PickableEvent } from './event-pick';

export type LandingShop = { name: string; logoUrl: string | null; categoryLabel: string; city: string | null };
export type LandingLook = { id: string; name: string; photoUrl: string | null; config: unknown };

const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·';

/** The shop as one plain row on the page (the template: rows, not cards): its logo (else its initials) · its name over category · city. */
export function LandingShopHead({ shop }: { shop: LandingShop }) {
  return (
    <div className="flex items-center gap-3 py-1" data-landing-shop="">
      {shop.logoUrl ? (
        <Image src={shop.logoUrl} alt={shop.name} width={48} height={48} className="h-12 w-12 shrink-0 rounded-full object-cover" />
      ) : (
        <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[color:var(--m-paper-2)] text-sn-lg font-bold text-ink">
          {initialsOf(shop.name)}
        </span>
      )}
      <span className="min-w-0">
        <b className="block truncate text-sn-xl text-ink">{shop.name}</b>
        <span className="block truncate text-sn-md text-ink/70">{[shop.categoryLabel, shop.city].filter(Boolean).join(' · ')}</span>
      </span>
    </div>
  );
}

export function GownLookLanding({ shop, look, eventLabel, children }: { shop: LandingShop; look: LandingLook; eventLabel: string | null; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-lg gap-4 px-4 py-8 sm:px-6" data-gown-look-landing="">
      <LandingShopHead shop={shop} />
      <div className="grid h-48 place-items-center overflow-hidden rounded-2xl bg-[color:var(--m-paper-2)] text-ink" data-gown-look-picture={look.photoUrl ? 'photo' : 'figure'}>
        {look.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- the shop's own look photo, any host
          <img src={look.photoUrl} alt={look.name} className="h-full w-full object-cover" />
        ) : (
          <GownSketch design={gownSketchConfig(look.config)} className="h-40 w-28" />
        )}
      </div>
      <div className="grid gap-1">
        <h1 className="text-sn-3xl font-bold tracking-tight text-ink">{`A gown design for your ${eventLabel ? eventLabel.toLowerCase() : 'event'}`}</h1>
        <p className="text-sn-base text-ink/80">{`${look.name}. Open it in a chat with the shop and make it yours.`}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}

export function InviteStartPlan({ href, eventLabel, loginHref }: { href: string; eventLabel: string | null; loginHref: string }) {
  return (
    <div className="space-y-3 text-center" data-gown-start-plan="">
      <ActionButton tone="brand" main icon={<CalendarPlus aria-hidden />} label={`Start my ${eventLabel ? eventLabel.toLowerCase() : 'event'} plan`} href={href} className="w-full" />
      <p className={TEMPLATE_SUBLINE}>No account needed. We ask for your email when you save.</p>
      <ActionButton tone="neutral" quiet icon={<LogIn aria-hidden />} label="I already have an account" href={loginHref} />
    </div>
  );
}

export function InviteEventForm({
  slug,
  pickedCategory,
  et,
  ci,
  oq,
  lookId,
  events,
  submitLabel,
  createHref,
}: {
  slug: string;
  pickedCategory: string | null;
  et: string | null;
  ci: string | null;
  /** 🔳 An offline client QR (owner 2026-11-24), shape-checked by the page; the action verifies it. */
  oq?: string | null;
  lookId: string | null;
  events: PickableEvent[];
  submitLabel: string;
  createHref: string;
}) {
  return (
    <form action={claimVendorInviteToEvent} className="space-y-3" data-invite-event-form="">
      <input type="hidden" name="slug" value={slug} />
      {pickedCategory ? <input type="hidden" name="cat" value={pickedCategory} /> : null}
      {et ? <input type="hidden" name="et" value={et} /> : null}
      {ci ? <input type="hidden" name={CLIENT_INVITE_PARAM} value={ci} /> : null}
      {oq ? <input type="hidden" name={OFFLINE_QR_PARAM} value={oq} /> : null}
      {lookId ? <input type="hidden" name={GOWN_LOOK_PARAM} value={lookId} /> : null}
      {/* C2: one dropdown with its name above; one event draws no menu, just the button. */}
      {events.length > 1 ? (
        <TemplateSection label="Add to which event?" first>
          <EventPick events={events} />
        </TemplateSection>
      ) : (
        <EventPick events={events} />
      )}
      <SubmitButton pendingLabel="Adding…" className={`${actionButtonClass('brand', { main: true })} w-full`}>
        {lookId ? (
          <>
            <MessageCircle aria-hidden strokeWidth={1.9} />
            <span>{submitLabel}</span>
          </>
        ) : (
          submitLabel
        )}
      </SubmitButton>
      <div className="text-center">
        <ActionButton tone="neutral" quiet icon={<Plus aria-hidden />} label={lookId ? 'Start a new event' : 'or create a new event'} href={createHref} />
      </div>
    </form>
  );
}

export function InviteReadFailed({ lookShared, retryHref }: { lookShared: boolean; retryHref: string }) {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-8 sm:px-6" data-invite-read="failed">
      <ErrorState
        title={lookShared ? 'Couldn’t read this code' : 'Couldn’t open this supplier just now'}
        broke="We couldn’t read this supplier’s page."
        survived="Nothing was added to your plan."
        todo={lookShared ? 'Check your connection, then try again.' : 'Try again in a moment.'}
        actions={<ActionButton tone="brand" main icon={<RotateCw aria-hidden />} label="Try again" href={retryHref} />}
      />
    </div>
  );
}
