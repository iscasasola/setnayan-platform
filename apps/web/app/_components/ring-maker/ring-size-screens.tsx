'use client';

/**
 * 💍 TWO WAYS TO FIND A RING SIZE (RING_MAKER_PLAN_2026-12-12 §6, ways 2 and 3; step R4), one per screen, loaded only
 * when opened:
 *   · `SizerSize` — print the paper sizer (a strip and circles, at true size with its 5 cm square), then type the
 *     number it read. The reading is the inside measurement in mm; no size system's number is invented.
 *   · `WornSize` — a ring already worn, matched on this screen. The screen is set FIRST with a card of a known size
 *     (an ID-1 card: a bank card or a licence, 85.60 mm wide), then a circle is matched to the ring's inside. The
 *     setting is kept on this device so a second ring does not need it again.
 * Either way the jeweller confirms the size before making (the build sheet says so).
 */
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Printer } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { RING_SIZE_MM, f1 } from '@/lib/ring-config';
import { RING_CARD_MM, ringCircFromScreen } from '@/lib/ring-print';
import { MeasuredSize, Range, Sec } from './ring-parts';
import { RingPages } from './ring-pages';
import base from '../cake-maker/cake-designer.module.css';
import css from './ring-designer.module.css';

export function SizerSize({ start, onUse, onBack }: { start: number; onUse: (mm: number) => void; onBack: () => void }) {
  const [pages, setPages] = useState(false);
  return (
    <>
      <Sec title="Print a paper sizer" hint="At true size">
        <p className={base.note}>Print the page at 100%. Check its 5 cm square with a ruler. Cut out the strip, wrap it round the base of the finger, and read the number where the start meets the strip. Or lay a ring on the circles.</p>
        <div className={css.row}>
          <ActionButton tone="neutral" icon={Printer} label="Print the sizer" onClick={() => setPages(true)} data-ring-sizer-open="" />
        </div>
      </Sec>
      <MeasuredSize id="ring-sizer-read" title="The number you read" start={start} onUse={onUse} onBack={onBack} />
      {pages ? <RingPages what={{ kind: 'sizer' }} onClose={() => setPages(false)} /> : null}
    </>
  );
}

const CARD_KEY = 'sn-ring-card-px';
/** A first guess for the card's width on this screen: CSS's 96 px an inch, before the person sets it. */
const CARD_GUESS_PX = Math.round((RING_CARD_MM.w / 25.4) * 96);

export function WornSize({ start, onUse, onBack }: { start: number; onUse: (mm: number) => void; onBack: () => void }) {
  const [cardPx, setCardPx] = useState(CARD_GUESS_PX);
  const [set, setSet] = useState(false);
  const pxPerMm = cardPx / RING_CARD_MM.w;
  const [diaPx, setDiaPx] = useState(() => Math.round((start / Math.PI) * (CARD_GUESS_PX / RING_CARD_MM.w)));
  useEffect(() => {
    try {
      const kept = Number(window.localStorage.getItem(CARD_KEY));
      if (kept > 100 && kept < 1200) {
        setCardPx(kept);
        setSet(true);
        setDiaPx(Math.round((start / Math.PI) * (kept / RING_CARD_MM.w)));
      }
    } catch {
      /* private mode: set it each time */
    }
  }, [start]);
  const mm = ringCircFromScreen(diaPx, cardPx);

  if (!set) {
    return (
      <Sec title="First, set this screen" hint="With a card">
        <p className={base.note}>Hold a bank card or an ID flat on the screen, against the box’s left edge. Slide until the box is exactly as wide as the card.</p>
        <div style={{ width: cardPx, height: cardPx * (RING_CARD_MM.h / RING_CARD_MM.w), maxWidth: 'none' }} className="rounded-[3mm] border-2 border-ink/60" aria-label="A box the size of a card" role="img" data-ring-card-box="" />
        <Range id="ring-card-px" label="Box width" value={cardPx} min={150} max={900} step={1} out={`${cardPx} px`} onChange={setCardPx} />
        <div className={css.row}>
          <ActionButton
            tone="brand"
            main
            icon={Check}
            label="It matches the card"
            onClick={() => {
              try {
                window.localStorage.setItem(CARD_KEY, String(cardPx));
              } catch {
                /* kept for this visit only */
              }
              setDiaPx(Math.round((start / Math.PI) * pxPerMm));
              setSet(true);
            }}
            data-ring-card-set=""
          />
          <ActionButton tone="neutral" icon={ArrowLeft} label="Back" onClick={onBack} />
        </div>
      </Sec>
    );
  }
  const minPx = Math.round((RING_SIZE_MM.min / Math.PI) * pxPerMm), maxPx = Math.round((RING_SIZE_MM.max / Math.PI) * pxPerMm);
  return (
    <Sec title="A ring already worn" hint="Match it on the screen">
      <p className={base.note}>Lay the ring flat on the circle. Slide until the circle just fills the inside of the ring, edge to edge.</p>
      <div className="grid place-items-center py-2">
        <div style={{ width: diaPx, height: diaPx }} className="rounded-full border-2 border-ink/70" role="img" aria-label="A circle to match the ring’s inside" data-ring-worn-circle="" />
      </div>
      <Range id="ring-worn-px" label="Circle" value={Math.min(maxPx, Math.max(minPx, diaPx))} min={minPx} max={maxPx} step={1} out={mm == null ? '—' : `${f1(mm)} mm round`} onChange={setDiaPx} />
      <div className={css.row}>
        <ActionButton tone="brand" main icon={Check} label="Use this size" disabled={mm == null} onClick={() => mm != null && onUse(mm)} data-ring-worn-use="" />
        <ActionButton tone="neutral" icon={ArrowLeft} label="Back" onClick={onBack} />
        <button type="button" className={base.chipBtn} onClick={() => setSet(false)}>
          Set the screen again
        </button>
      </div>
    </Sec>
  );
}
