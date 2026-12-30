import Link from 'next/link';

import { TEMPLATE_SUBLINE, TemplateFail, TemplateRows, TemplateSection } from '@/app/_components/template-rows';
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
      <TemplateSection label="Is this booking over?" first tip="A booking with a confirmed payment, and the two sides didn’t settle it. The booking stands until you answer. Your answer changes nothing about the booking fee." right={asks ? `${asks.length} to answer` : undefined} data="booking-end-asks">
        {asks === null ? (
          <TemplateFail retryHref="/admin/force-majeure" data="booking-end-asks">
            Couldn&rsquo;t load the asks to end a booking.
          </TemplateFail>
        ) : (
          <TemplateRows label="Asks to end a booking">
            {asks.map((a) => (
              <EndAsk key={a.ask.ask_id} a={a} />
            ))}
          </TemplateRows>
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
  const facts: Array<[string, string]> = [
    ['Asked', `${manilaDay(ask.asked_at)}, by ${asker}`],
    [`${asker} wrote`, ask.reason],
    ask.refused_reason ? [`${other} wrote`, ask.refused_reason] : [other, ask.refused_at ? 'Didn’t agree' : 'Didn’t answer in 3 days'],
    ...(a.eventDate ? [['Event day', formatCalendarDate(a.eventDate)] as [string, string]] : []),
    [
      'Money',
      a.money
        ? [a.money.agreedPhp === null ? null : `${formatPhp(a.money.agreedPhp)} agreed`, `${formatPhp(a.money.paidPhp)} paid`, a.money.backPhp > 0 ? `${formatPhp(a.money.backPhp)} given back` : null].filter(Boolean).join(' · ')
        : 'Couldn’t be read',
    ],
    ['Terms when they booked', a.terms.length ? a.terms.join('\n') : 'None were agreed'],
  ];
  return (
    <li id={`booking-end-${ask.ask_id}`} className="scroll-mt-24 space-y-3 py-4">
      <h3 className="text-base font-semibold text-ink">{`${a.eventName} · ${a.shop}`}</h3>
      <dl className="space-y-2 text-sn-base">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt className={TEMPLATE_SUBLINE}>{name}</dt>
            <dd className="whitespace-pre-wrap break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <EndAskAnswer askId={ask.ask_id} eventName={a.eventName} shop={a.shop} />
      <p className={TEMPLATE_SUBLINE}>
        The booking fee is a second answer, on <Link href="/admin/booking-fees" className="text-link underline">Booking fees</Link>.
      </p>
    </li>
  );
}
