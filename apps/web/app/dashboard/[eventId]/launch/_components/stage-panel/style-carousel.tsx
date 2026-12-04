'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { SP_STYLE_CARD, SP_STYLE_NAME, SP_STYLE_PICTURE, SP_STYLE_STRIP, styleCardIsWide } from '@/lib/maker-stage-room';
import { StylePreview } from './style-preview';

/**
 * 🎠 STYLE'S LOOK CARDS — the toolbar's rows 1–3 (owner 2026-10-09, `TOOLBAR-SPEC-2026-10-09.md` § STYLE; the
 * approved prototype's `.cr` / `.lc`): one card per SHIPPED style of the part's scene (`lib/scene-styles.ts`, never
 * a new family), each the phone-shaped frame AS TALL AS THE ROWS IT HAS (*"maximize the height … portrait"*)
 * holding a REAL miniature (`StylePreview` — centred and scaled to fit, never cut) over its short name — no
 * description line, no "Recommended" tag.
 *
 *   · THE ROW STARTS AT THE LEFT GUTTER (owner, 2 Dec 2026) and the picked card is brought into view — on opening,
 *     after a pick, and when a card changes width. The strip is swiped sideways; nothing here scrolls up and down.
 *   · A LOOK OF ONE LONG LINE (the Title, the Date, the Names in a row) gets a wider card — 60 % of the toolbar's
 *     inner width — so its words are read, not squeezed (`styleCardIsWide`, from the part as the page drew it).
 *
 * A tap applies at once (the page above IS the full preview), through the caller's save.
 */
export function StyleCards({
  options,
  value,
  onPick,
  pending,
  canvasKey,
  sceneType,
  focus = null,
  label = 'Layout',
  data = '',
  picture,
  dim = [],
}: {
  /**
   * 🌫 Looks shown but NOT offered yet — drawn faint (the prototype's `.lc.soon`, 45 %); a tap still reaches `onPick`,
   * which says why (never a dead tap). The Cover Scene's Opening: the openings the house has not switched on.
   */
  dim?: readonly string[];
  /**
   * 🎛 A look whose picture is DRAWN HERE instead of copied off the page (`StylePreview`) — for a part the canvas
   * does not draw. The card, its foot and the strip are the same; only what fills the picture differs.
   */
  picture?: (id: string, on: boolean) => ReactNode;
  /** 🔎 One block of the scene the cards are fitted on (`StylePreview` `focus`) — the palette's "Our colours". */
  focus?: string | null;
  /** What the set is, for a screen reader — "Layout" (a scene's styles), "Palette" (its palette looks). */
  label?: string;
  /** Which set this carousel is (`data-style-carousel`) — '' for a scene's own styles. */
  data?: string;
  /** `pro` — 💎 an Event Pro ◆ look: its name carries ◆ (tried free, named at ✓ Apply). */
  options: ReadonlyArray<{ id: string; name: string; pro?: boolean }>;
  value: string | null;
  onPick: (id: string) => void;
  pending: boolean;
  /** The part's canvas key (`w:countdown`) — what each miniature is copied from. */
  canvasKey: string | null;
  sceneType: string;
}) {
  const car = useRef<HTMLDivElement>(null);
  /** Which looks draw one long line (told by each miniature once it has measured its part). */
  const [wide, setWide] = useState<Readonly<Record<string, boolean>>>({});
  /**
   * ⬅ THE ROW STARTS AT THE LEFT GUTTER (owner screenshot 2 Dec 2026, #76: "Stacked" began mid-screen and "One line" was
   * cut at the right edge). The strip no longer pads its ends so the first card can rest in the middle: the cards start
   * at the gutter, and when they are wider than the strip it is swiped. The picked card is brought into view — as near
   * the middle as the row allows — never pushed off the left gutter.
   */
  const centre = useCallback((smooth: boolean) => {
    const c = car.current;
    if (!c) return;
    const on = c.querySelector<HTMLElement>('[data-style-card][aria-checked="true"]');
    if (!on) return;
    const left = Math.max(0, Math.min(c.scrollWidth - c.clientWidth, on.offsetLeft + on.offsetWidth / 2 - c.clientWidth / 2));
    c.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  }, []);
  /* On opening and whenever a card or the strip changes size (a card widened, the phone turned): at once. */
  useLayoutEffect(() => centre(false), [centre, wide, options.length]);
  useEffect(() => {
    const c = car.current;
    if (!c || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => centre(false));
    ro.observe(c);
    return () => ro.disconnect();
  }, [centre]);
  /* After a pick: it glides to the middle. */
  const picked = useRef(value);
  useEffect(() => {
    if (picked.current === value) return;
    picked.current = value;
    centre(true);
  }, [centre, value]);
  return (
    <div ref={car} role="radiogroup" aria-label={label} data-style-carousel={data} data-look-cards="" className={SP_STYLE_STRIP}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-style-card={o.id}
            data-wide={wide[o.id] ? '' : undefined}
            data-soon={dim.includes(o.id) ? '' : undefined}
            className={SP_STYLE_CARD}
            style={dim.includes(o.id) ? { opacity: 0.45 } : undefined}
            onClick={() => {
              if (!pending && !on) onPick(o.id);
            }}
          >
            {/* The part as a guest's phone draws it — whole, in the middle of the card. */}
            <span data-style-card-preview="" className={SP_STYLE_PICTURE}>
              {picture ? (
                picture(o.id, on)
              ) : (
                <StylePreview
                  canvasKey={canvasKey}
                  sceneType={sceneType}
                  styleId={o.id}
                  current={on}
                  focus={focus}
                  onDrawn={(shape) => {
                    const w = styleCardIsWide(shape);
                    setWide((was) => (Boolean(was[o.id]) === w ? was : { ...was, [o.id]: w }));
                  }}
                />
              )}
            </span>
            <span className={SP_STYLE_NAME}>{o.pro ? `${o.name} ◆` : o.name}</span>
          </button>
        );
      })}
    </div>
  );
}
