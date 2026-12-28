import { Gift } from 'lucide-react';
import { PRICE_SEEN_FIELD, askGiftLine, askPriceLine, type AskFacts } from '@/lib/ask-facts';

/** The price a yes agrees to and the gift it gives, above a short Agree (`lib/ask-facts.ts`). */
export function AskPriceLine({ totalPhp }: { totalPhp: number | null | undefined }) {
  const line = askPriceLine(totalPhp);
  return line ? (
    <p className="mt-1 text-sn-base font-semibold text-ink" data-ask-price="">
      {line}
    </p>
  ) : null;
}

/** Inside every Agree form: the booked price this page was drawn with. Unread → no field, never a guess. */
export function AskPriceSeen({ bookedPhp }: { bookedPhp: number | null | undefined }) {
  return typeof bookedPhp === 'number' ? <input type="hidden" name={PRICE_SEEN_FIELD} value={bookedPhp} /> : null;
}

export function AskGiftLine({ basis }: { basis: AskFacts['giftBasis'] }) {
  return (
    <p className="mt-2 flex items-start gap-2 text-sn-md text-ink/70" data-ask-gift="">
      <Gift aria-hidden strokeWidth={1.9} className="mt-0.5 h-4 w-4 flex-none text-terracotta-700" />
      <span className="min-w-0">{askGiftLine(basis)}</span>
    </p>
  );
}
