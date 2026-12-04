import {
  deriveMonogram,
  resolveMonogram,
  resolveMonogramDesign,
  monogramFrameAssetUrl,
  splitInitials,
} from '@/lib/monogram';
import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import { MonogramMark, type MonogramMarkStyle } from '@/app/_components/monogram-mark';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { CoupleLogo } from '@/app/_components/couple-logo';
import { coupleLogoPlays } from '@/lib/couple-logo-plays';

/**
 * Circular monogram badge — iteration 0000 § event switcher (locked 2026-05-15).
 *
 * Renders the per-event monogram as the left-anchor of the dashboard chrome.
 * The text falls back to the derived monogram from `display_name` when the
 * couple has not set `events.monogram_text` yet (V1 scope is text-only — SVG
 * upload arrives with the Monogram Hero upgrade in iteration 0004).
 *
 * The pure presentational shape — no Link, no long-press — keeps it reusable
 * from both the outer dashboard chrome and the per-event header.
 */

type Event = {
  display_name: string | null;
  monogram_text: string | null;
  monogram_color: string | null;
  // Onboarding free-monogram design (owner-locked 2026-06-03). When present,
  // the badge renders the couple's chosen font + ink instead of the legacy
  // serif-italic + color. Optional — older / non-onboarding events have neither.
  monogram_frame_key?: string | null;
  monogram_font_key?: string | null;
  // Lockup style (bar · script · duo · framed · infinity) — owner 2026-06-04.
  // Authoritative when present; resolveMonogramDesign falls back to frame+font.
  monogram_style?: string | null;
  // Cipher / Bespoke-AI custom mark (owner 2026-06-15: "show the custom SVG
  // everywhere"). When present it IS the couple's monogram and outranks the
  // lettered design below — so the chrome icon matches the website hero (one
  // mark everywhere, no letters-in-chrome / SVG-on-hero split).
  monogram_custom_svg?: string | null;
  /* 🔑 THE UPLOADED MARK OUTRANKS THE STUDIO ONE — and this component used to
   * read `monogram_custom_svg` ALONE, so a couple who uploaded a logo still saw
   * their old designed mark in the account switcher, the album shelf, the photos
   * tab and their public /u/ profile. Four screens quietly disagreeing with the
   * banner that promises "it outranks the studio mark everywhere".
   * Both columns in, resolveEventMonogramSvg decides. */
  monogram_uploaded_svg?: string | null;
};

type Size = 'sm' | 'md' | 'lg';

const SIZE_TOKENS: Record<Size, { box: string; text: string; px: number }> = {
  sm: { box: 'h-7 w-7', text: 'text-[10px]', px: 28 },
  md: { box: 'h-9 w-9', text: 'text-xs', px: 36 },
  lg: { box: 'h-11 w-11', text: 'text-sm', px: 44 },
};

export function EventMonogram({
  event,
  size = 'md',
  shape = 'circle',
  className,
  plays = false,
  place = 'event-chip',
}: {
  event: Event;
  size?: Size;
  /** OPT-IN chip shape (home-launcher pixel pass 2026-07-15): 'square' renders
   *  the badge as a rounded-square chip (the prototype's 12px-radius event-card
   *  monogram) instead of the default circle. Only the launcher passes it —
   *  every other mount keeps the circular badge unchanged. */
  shape?: 'circle' | 'square';
  className?: string;
  /** The logo moves and the animation is on (`logoPlaysFor`) — the chip plays
   *  it (owner 2026-09-29: "all logos should animate if animation is active").
   *  Absent → the still chip, exactly as before. */
  plays?: boolean;
  /** Which surface — a moving logo plays once per place (`CoupleLogo`). */
  place?: string;
}) {
  const { text, color } = resolveMonogram({
    display_name: event.display_name,
    monogram_text: event.monogram_text,
    monogram_color: event.monogram_color,
  });
  // When the couple designed a monogram in onboarding, render their REAL created
  // mark so the switcher logo IS the onboarding monogram: the `framed` lockup
  // draws its gold filigree frame + initials (below); the four type-only lockups
  // render letters-forward in the chosen font + ink. Otherwise keep the legacy
  // serif-italic + color badge so older / non-onboarding events are unchanged.
  const design = resolveMonogramDesign({
    monogram_frame_key: event.monogram_frame_key,
    monogram_font_key: event.monogram_font_key,
    monogram_style: event.monogram_style,
  });
  const ink = design?.color ?? color;
  const { box, text: textSize, px } = SIZE_TOKENS[size];
  // Radius token per shape — 'square' uses the md radius token (--m-r-md ≈ the
  // prototype's 12px chip corner; nearest owner-locked step).
  const shapeClass = shape === 'square' ? 'rounded-xl' : 'rounded-full';

  // Custom mark (Cipher / Bespoke AI) outranks the lettered design — when one
  // exists it IS the couple's monogram, so the chrome icon shows the SAME mark
  // as the website hero / QR center (owner 2026-06-15 "show the custom SVG
  // everywhere"). Rendered as an inert <img> data-URI (no script context),
  // object-contain inside the round chip so the full mark reads, never clipped.
  // SEC-3: gated on read — events.monogram_* are host-writable via PostgREST.
  // (This site already renders via an inert data-URI <img>; the gate is the
  // second layer, and it also stops a poisoned mark reaching the data URI.)
  //
  // 🌓 THE PLATE STAYS LIGHT IN DARK MODE (1 Dec 2026). The mark carries its
  // own baked ink (usually near-black), but `bg-cream` turns into the page
  // (#121110) under `html.dark` — so in the phone ☰ the couple's logo drew
  // dark on dark and the slot read as an empty band. `dark:bg-paper-deep` is
  // the plate paper that never darkens with the page; the guest Event Hub is
  // never dark, so it is untouched. `the-monogram-plate-stays-light.test.ts`.
  const customSvg = resolveEventMonogramSvg(event);
  if (customSvg) {
    return (
      <span
        aria-hidden
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-cream dark:bg-paper-deep ${shapeClass} ${box} ${
          className ?? ''
        }`
          .replace(/\s+/g, ' ')
          .trim()}
        title={text}
      >
        <CoupleLogo
          svg={customSvg}
          plays={coupleLogoPlays(customSvg, plays)}
          place={place}
          className="flex h-full w-full p-0.5"
          still={
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={bespokeSvgToDataUri(customSvg)}
              alt=""
              className="h-full w-full object-contain p-0.5"
              draggable={false}
            />
          }
        />
      </span>
    );
  }

  // Type-only lockup (bar · duo · script · infinity) → draw the couple's REAL
  // chosen mark, not just their initials in a font (owner 2026-06-13, reversing
  // the 2026-06-03 letters-forward lock). Needs BOTH initials — a single-name
  // event ("S") has no second glyph for the lockup, so it falls through to the
  // letters-forward badge below. `framed` is deliberately NOT a mark style: its
  // ornate gold ring is illegible at chrome size, so it keeps the framed branch.
  const markStyle: MonogramMarkStyle | null =
    design?.style === 'bar' ||
    design?.style === 'duo' ||
    design?.style === 'script' ||
    design?.style === 'infinity'
      ? design.style
      : null;
  if (markStyle && design) {
    const [ia, ib] = splitInitials(text);
    if (ia && ib) {
      return (
        <MonogramMark
          style={markStyle}
          a={ia}
          b={ib}
          fontFamily={design.fontFamily}
          fontStyle={design.fontStyle}
          letterSpacing={design.letterSpacing}
          color={ink}
          px={px}
          /* No square `box` here — the mark fills the chip HEIGHT (px) and its
             width follows its natural aspect, so wide lockups (∞ / bar / script)
             read at full size instead of letterboxing inside a square. */
          className={`shrink-0 ${className ?? ''}`}
          title={text}
        />
      );
    }
  }

  // Framed — the couple's REAL onboarding monogram: the gold frame webp + their
  // initials in the chosen font + ink, exactly like the onboarding medallion,
  // scaled to chrome size (owner "what the monogram looks like on the
  // onboarding" 2026-06-03). The frame IS the shape → no border/circle.
  if (design?.frameKey) {
    return (
      <span
        aria-hidden
        className={`relative inline-flex shrink-0 items-center justify-center ${box} ${
          className ?? ''
        }`
          .replace(/\s+/g, ' ')
          .trim()}
        style={{
          backgroundImage: `url(${monogramFrameAssetUrl(design.frameKey)})`,
          backgroundSize: 'contain',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'center',
        }}
      >
        <span
          style={{
            color: ink,
            // Chrome size (~28–44px) renders the SMALL stack (2026-06-12):
            // identical to the chosen face except for hero-only hairline
            // scripts, which fall back to a legible sibling.
            fontFamily: design.smallFontFamily,
            fontStyle: design.smallFontStyle,
            letterSpacing: design.smallLetterSpacing,
            fontSize: `${Math.max(7, Math.round(px * 0.28))}px`,
            lineHeight: 1,
            whiteSpace: 'nowrap',
            fontWeight: 600,
          }}
        >
          {text}
        </span>
      </span>
    );
  }

  // Letters-forward (a design with no frame) or legacy (no design): a bordered
  // cream circle with the initials in the chosen / fallback face.
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center border bg-cream font-semibold ${shapeClass} ${
        design ? '' : 'font-serif italic'
      } ${box} ${textSize} ${className ?? ''}`
        .replace(/\s+/g, ' ')
        .trim()}
      style={{
        color: ink,
        borderColor: ink,
        ...(design
          ? {
              // Small stack — see the framed branch note above.
              fontFamily: design.smallFontFamily,
              fontStyle: design.smallFontStyle,
              letterSpacing: design.smallLetterSpacing,
            }
          : {}),
      }}
    >
      {text}
    </span>
  );
}

/**
 * Empty-state "+" monogram — iteration 0000 § event switcher. Rendered when
 * the user has zero events and is therefore on the create-event empty state.
 */
export function EmptyEventMonogram({
  size = 'md',
  className,
}: {
  size?: Size;
  className?: string;
}) {
  const { box, text } = SIZE_TOKENS[size];
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-dashed border-terracotta/50 bg-cream font-semibold text-terracotta ${box} ${text} ${
        className ?? ''
      }`.trim()}
    >
      +
    </span>
  );
}

// Re-export deriveMonogram so callers don't have to import from two places
// when they just want the default label.
export { deriveMonogram };
