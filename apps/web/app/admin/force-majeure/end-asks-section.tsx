import Link from 'next/link';

import { TemplateFail, TemplateSection } from '@/app/_components/template-rows';
import { readEndAsksOnTheDesk, type DeskEndAsk } from '@/lib/booking-end.server';
import { formatCalendarDate } from '@/lib/event-date-words';
import { manilaDay } from '@/lib/manila-clock';
import { formatPhp } from '@/lib/php';
import { createClient } from '@/lib/supabase/server';
import { EndAskAnswer } from './end-ask-answer';

/** Asks to end a paid booking that the two sides did not settle. Nothing here is ever answered by the clock. */
export async function EndAsksSection() {
  const asks = await readEndAsksOnTheDesk(await createClient());
  if (asks !== null && asks.length === 0) return null;
  return (
    <div className="mb-6">
      <TemplateSection label="Is this booking over?" first right={asks ? `${asks.length} to answer` : undefined} data="booking-end-asks">
        {asks === null ? (
          <TemplateFail retryHref="/admin/force-majeure" data="booking-end-asks">
            Couldn&rsquo;t load the asks to end a booking.
          </TemplateFail>
        ) : (
          <div className="space-y-3">
            {asks.map((a) => (
              <EndAsk key={a.ask.ask_id} a={a} />
            ))}
          </div>
        )}
      </TemplateSection>
    </div>
  );
}

function EndAsk({ a }: { a: DeskEndAsk }) {
  const { ask } = a;
  const byShop = ask.asked_side === 'shop';
  const asker = byShop ? a.shop : a.eventName;
  const other = byShop ? a.eventName : a.shop;
  return (
    <article id={`booking-end-${ask.ask_id}`} className="scroll-mt-24 space-y-2 rounded-xl border border-ink/10 bg-raised p-4 text-sn-base text-ink/80">
      <h3 className="text-base font-semibold text-ink">{`${a.eventName} · ${a.shop}`}</h3>
      <p>
        {`${asker} asked on ${manilaDay(ask.asked_at)} to end the booking. ${ask.refused_at ? `${other} didn’t agree.` : `${other} didn’t answer in 3 days.`}`}
        {a.eventDate ? ` The event is on ${formatCalendarDate(a.eventDate)}.` : ''}
      </p>
      <p className="whitespace-pre-wrap break-words"><span className="font-semibold text-ink">{asker} wrote:</span> {ask.reason}</p>
      {ask.refused_reason ? (
        <p className="whitespace-pre-wrap break-words"><span className="font-semibold text-ink">{other} wrote:</span> {ask.refused_reason}</p>
      ) : null}
      <p data-end-ask-money="">
        {a.money
          ? [a.money.agreedPhp === null ? null : `${formatPhp(a.money.agreedPhp)} agreed`, `${formatPhp(a.money.paidPhp)} paid`, a.money.backPhp > 0 ? `${formatPhp(a.money.backPhp)} given back` : null].filter(Boolean).join(' · ')
          : 'The amounts couldn’t be read.'}
      </p>
      <div>
        <p className="font-semibold text-ink">{a.terms.length ? 'The terms when they booked' : 'No cancellation terms were agreed on this booking.'}</p>
        {a.terms.map((t) => <p key={t} className="whitespace-pre-wrap">{t}</p>)}
      </div>
      <EndAskAnswer askId={ask.ask_id} eventName={a.eventName} shop={a.shop} />
      <p>
        This answer changes nothing about the supplier&rsquo;s booking fee. If the booking ends, answer that one on{' '}
        <Link href="/admin/booking-fees" className="text-link underline">Booking fees</Link>.
      </p>
    </article>
  );
}
