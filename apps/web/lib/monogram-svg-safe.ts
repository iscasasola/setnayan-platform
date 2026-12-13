/**
 * apps/web/lib/monogram-svg-safe.ts
 *
 * READ-TIME safety gate for the host-writable monogram SVG columns
 * (events.monogram_custom_svg · events.monogram_uploaded_svg).
 *
 * ── WHY THIS FILE EXISTS (SEC-3 · 2026-07-26) ──────────────────────────────
 * Both write paths already sanitize:
 *   • sanitizeBespokeSvg()  — lib/bespoke-monogram-engine.ts (AI + file upload)
 *   • sanitizeStudioSvg()   — lib/monogram-studio-shared.ts  (vector studio)
 *
 * But `events` UPDATE RLS is ROW-level, never column-level, and the Supabase
 * anon key is public. `monogram_custom_svg` is a legitimately host-written
 * column, so it stays in the column GRANT allow-list of
 * 20271005100000_events_column_update_privileges.sql — which means a host can
 *
 *     PATCH /rest/v1/events?event_id=eq.<their-own-event>
 *     { "monogram_custom_svg": "<svg …><script>…</script></svg>" }
 *
 * straight past PostgREST and never touch a server action. The write-time
 * sanitizer is simply not on that path. The stored value then reaches
 * `dangerouslySetInnerHTML` on OTHER people's screens — most severely the
 * vendor dashboard's client brief, which is a CROSS-TENANT execution context
 * (a couple's payload running in a vendor's authenticated session). There is
 * no `script-src` CSP to catch it (next.config.ts ships `frame-ancestors`
 * only), so the payload runs.
 *
 * The fix is therefore at the READ site, not the write site: nothing that came
 * out of the database is trusted, every consumer routes through
 * resolveEventMonogramSvg() / safeMonogramSvg(), and the gate is FAIL-CLOSED —
 * a mark that does not pass returns null and the surface falls back to the
 * typographic initials mark. Rejecting degrades the design; it never blanks a
 * page, and it never lets an untrusted mark render.
 *
 * ── AN ALLOWLIST, NOT A DENYLIST (11 Dec 2026) ─────────────────────────────
 * Until 11 Dec this gate was a list of patterns to refuse. A list of bad things
 * can always miss one, and two kinds of markup it did not name were found to
 * pass. The gate is now `monogramSvgMarkupAllowed()` below: every element,
 * attribute, character reference and inline-style property must be on a fixed
 * list, tags must nest, and there is exactly one root <svg>. Both write-time
 * sanitizers call the same function, so write and read agree by construction.
 * Comments, CDATA, DOCTYPEs and processing instructions are not markup a mark
 * needs; the write paths strip the inert ones (XML prolog, simple DOCTYPE,
 * comments) and the read gate rejects any that remain.
 *
 * ── THE ONE LEGITIMATE EXCEPTION: RASTER MARKS ─────────────────────────────
 * uploadMonogram() (dashboard/[eventId]/monogram/actions.ts) accepts PNG/JPEG/
 * WEBP, downscales through sharp, and stores the result as a machine-built
 * wrapper: `<svg …><image … href="data:image/webp;base64,…"/></svg>`. That
 * value legitimately contains <image>, href= and data: — three things this
 * gate otherwise rejects — so a blanket rule would silently blank every raster
 * monogram in production.
 *
 * It is admitted by RASTER_MARK below, which is a WHOLE-STRING anchored match
 * on the exact shape the server emits: every attribute is a literal, and the
 * payload charset is base64 only. A base64 run cannot contain `<`, `"`, `on…=`
 * or `javascript:`, so nothing can hide inside the exception — it is not a
 * relaxation of the element rules, it is a single provably-inert literal.
 *
 * ── DEFENCE IN DEPTH, NOT THE ONLY DEFENCE ─────────────────────────────────
 * Where a surface can render the mark as an inert data-URI <img> or a CSS
 * mask-image instead of inlining it, it should — an image context has no
 * script execution and no external fetches at all, so it does not depend on
 * this list being complete. That is already the house pattern
 * (BespokeMonogramMark, EventMonogram, GoldMonogramReveal — BespokeMonogramMotion
 * was deleted S40, 0 runtime importers: the 2026-06-23 reveal unification chose
 * StudioRevealPlayer for bespoke/studio marks, not monogram_motion_key). This
 * gate exists for the surfaces that genuinely need
 * the live DOM (stroke-tracing reveals, PDF embedding) and as a second layer
 * under the ones that don't.
 */

import { applyMarkInk } from './monogram-ink';
import { centreLogoOnItsInk } from './logo-layers';

/** Same ceiling the write-time sanitizers use. */
const MAX_SVG_BYTES = 400_000;

/**
 * The ONE machine-built markup shape that legitimately carries <image>, href=
 * and a data: URI — the sharp-produced raster wrapper from uploadMonogram().
 * Whole-string anchored, every attribute a literal, payload restricted to the
 * base64 alphabet. See "THE ONE LEGITIMATE EXCEPTION" in the header.
 */
const RASTER_MARK =
  /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d{1,5} \d{1,5}"><image width="\d{1,5}" height="\d{1,5}" href="data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}"\/><\/svg>$/;

/* ──────────────────────────────────────────────────────────────────────────
 * THE ALLOWLIST (11 Dec 2026). Replaces the earlier pattern denylist: a list of
 * bad things can always miss one, so the gate now names the GOOD things and
 * rejects everything else. The markup is scanned token by token; every element,
 * every attribute, every character reference and every inline-style property
 * must be on a list below, the tags must nest, and there must be exactly one
 * root <svg>. Nothing is repaired — one miss rejects the whole mark.
 *
 * The lists are what the repo's own producers emit (bespoke vector engine,
 * Logo editor layers, the studio's paper.js export, ornaments, ink policy) plus
 * the plain presentation attributes an Illustrator / Inkscape export carries.
 * Widen them only for legitimate generator output, and add the fixture to
 * monogram-svg-safe.test.ts in the same change.
 * ──────────────────────────────────────────────────────────────────────── */

/** Elements a mark may contain (compared lower-case). */
export const MONOGRAM_SVG_ELEMENTS: ReadonlySet<string> = new Set([
  'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'defs', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask',
  'title', 'desc',
]);

/** Attributes a mark may carry (compared lower-case), besides `data-*`. */
export const MONOGRAM_SVG_ATTRIBUTES: ReadonlySet<string> = new Set([
  // structure and geometry
  'id', 'viewbox', 'xmlns', 'xmlns:xlink', 'xml:space', 'version', 'preserveaspectratio',
  'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'fr',
  'width', 'height', 'd', 'points', 'pathlength', 'transform', 'transform-origin', 'enable-background',
  // presentation
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity',
  'clip-path', 'clip-rule', 'mask', 'color', 'display', 'visibility', 'vector-effect', 'paint-order',
  'mix-blend-mode', 'isolation', 'shape-rendering', 'style',
  // text
  'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'font-stretch',
  'letter-spacing', 'word-spacing', 'text-anchor', 'dominant-baseline', 'alignment-baseline',
  'baseline-shift', 'text-decoration', 'writing-mode', 'dx', 'dy', 'rotate', 'textlength', 'lengthadjust',
  // gradients, clips and masks
  'gradientunits', 'gradienttransform', 'spreadmethod', 'offset', 'stop-color', 'stop-opacity',
  'clippathunits', 'maskunits', 'maskcontentunits',
  // accessibility
  'role', 'aria-label', 'aria-hidden', 'aria-labelledby', 'aria-describedby', 'focusable', 'lang',
]);

/** Properties an inline `style="…"` may set (compared lower-case). */
const MONOGRAM_STYLE_PROPERTIES: ReadonlySet<string> = new Set([
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity', 'opacity',
  'clip-path', 'clip-rule', 'mask', 'color', 'display', 'visibility', 'vector-effect', 'paint-order',
  'mix-blend-mode', 'isolation', 'shape-rendering', 'stop-color', 'stop-opacity',
  'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant', 'font-stretch',
  'letter-spacing', 'word-spacing', 'text-anchor', 'dominant-baseline', 'alignment-baseline',
  'baseline-shift', 'text-decoration', 'writing-mode', 'transform', 'transform-origin', 'transform-box',
  'enable-background',
]);

/** Only the five XML entities; no numeric references, no HTML named ones. */
const ENTITY = /&(?:amp|lt|gt|quot|apos);/y;

// Whitespace is the HTML parser's own set (space, tab, LF, CR, FF), never JS `\s`, which also matches
// characters the browser treats as part of a name.
const OPEN_TAG = /<([A-Za-z][A-Za-z0-9]*)((?:[ \t\n\r\f]+[A-Za-z_][-A-Za-z0-9_:.]*[ \t\n\r\f]*=[ \t\n\r\f]*(?:"[^"<]*"|'[^'<]*'))*)[ \t\n\r\f]*(\/?)>/y;
const CLOSE_TAG = /<\/([A-Za-z][A-Za-z0-9]*)[ \t\n\r\f]*>/y;
const ATTR = /[ \t\n\r\f]+([A-Za-z_][-A-Za-z0-9_:.]*)[ \t\n\r\f]*=[ \t\n\r\f]*(?:"([^"<]*)"|'([^'<]*)')/g;

/** Entities in a value: only the five, so nothing can be spelled out of sight. */
function entitiesAllowed(text: string): boolean {
  for (let i = text.indexOf('&'); i !== -1; i = text.indexOf('&', i + 1)) {
    ENTITY.lastIndex = i;
    if (!ENTITY.test(text)) return false;
  }
  return true;
}

/** A value may point only inside the document: `url(#id)`. No escapes, no schemes. */
function valueAllowed(value: string): boolean {
  if (!entitiesAllowed(value)) return false;
  if (/[\\<>`]/.test(value)) return false;
  const v = value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const outside = v.replace(/url\(\s*(['"]?)#[A-Za-z0-9_.:-]+\1\s*\)/gi, '');
  if (/url\s*\(|expression\s*\(|image-set|@|javascript|vbscript|data\s*:|\/\*/i.test(outside)) return false;
  return true;
}

function styleAllowed(value: string): boolean {
  if (!valueAllowed(value)) return false;
  if (/[{}]/.test(value)) return false;
  for (const decl of value.split(';')) {
    if (!decl.trim()) continue;
    const colon = decl.indexOf(':');
    if (colon < 1) return false;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    if (!MONOGRAM_STYLE_PROPERTIES.has(prop)) return false;
  }
  return true;
}

function attributeAllowed(name: string, value: string): boolean {
  const n = name.toLowerCase();
  if (/^data-[a-z0-9-]+$/.test(n)) return valueAllowed(value);
  if (!MONOGRAM_SVG_ATTRIBUTES.has(n)) return false;
  if (n === 'style') return styleAllowed(value);
  return valueAllowed(value);
}

/**
 * The one markup rule. Every write path (sanitizeBespokeSvg, sanitizeStudioSvg)
 * and the read gate (safeMonogramSvg) call this, so what is stored and what is
 * drawn always agree. True only when the whole string is one <svg> element made
 * of allowlisted elements and attributes.
 */
export function monogramSvgMarkupAllowed(svg: string): boolean {
  const stack: string[] = [];
  let rootDone = false;
  let i = 0;
  const n = svg.length;
  while (i < n) {
    const c = svg[i];
    if (c === '<') {
      if (rootDone) return false;
      if (svg[i + 1] === '/') {
        CLOSE_TAG.lastIndex = i;
        const m = CLOSE_TAG.exec(svg);
        if (!m) return false;
        if (stack.pop() !== m[1]!.toLowerCase()) return false;
        if (stack.length === 0) rootDone = true;
        i = CLOSE_TAG.lastIndex;
        continue;
      }
      OPEN_TAG.lastIndex = i;
      const m = OPEN_TAG.exec(svg);
      if (!m) return false;
      const name = m[1]!.toLowerCase();
      if (!MONOGRAM_SVG_ELEMENTS.has(name)) return false;
      if (stack.length === 0 && name !== 'svg') return false;
      for (const a of m[2]!.matchAll(ATTR)) {
        if (!attributeAllowed(a[1]!, a[2] ?? a[3] ?? '')) return false;
      }
      if (m[3] === '/') {
        if (stack.length === 0) rootDone = true;
      } else {
        stack.push(name);
      }
      i = OPEN_TAG.lastIndex;
      continue;
    }
    if (c === '&') {
      ENTITY.lastIndex = i;
      if (!ENTITY.test(svg)) return false;
      i = ENTITY.lastIndex;
      continue;
    }
    // Text: only whitespace outside the root element.
    if (stack.length === 0 && !/[ \t\n\r\f]/.test(c!)) return false;
    i += 1;
  }
  return rootDone && stack.length === 0;
}

/**
 * Gate a stored monogram SVG for rendering. Returns the markup unchanged when
 * it passes, or null when it does not.
 *
 * REJECT, don't repair: a repairing sanitizer has to out-parse the browser,
 * and any disagreement between the two parsers is a bypass. A monogram is a
 * decorative mark with an initials fallback, so rejecting costs nothing.
 */
export function safeMonogramSvg(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const svg = raw.trim();
  if (!svg || svg.length > MAX_SVG_BYTES) return null;

  // The machine-built raster wrapper is the single admitted exception.
  if (RASTER_MARK.test(svg)) return svg;

  if (!monogramSvgMarkupAllowed(svg)) return null;

  // A viewBox is required — every legitimate producer emits one, and its
  // absence means the markup did not come from our engines.
  if (!/viewBox\s*=\s*"[^"]*"/i.test(svg)) return null;

  return svg;
}

/**
 * The canonical monogram-mark resolution, with the read-time gate applied to
 * BOTH columns.
 *
 * Precedence is `custom ?? uploaded` — the studio composition is the mark, and
 * an uploaded logo is the source it was composed from (see the flip note
 * below). A column that fails the gate is skipped rather
 * than failing the whole resolution, so a poisoned `monogram_uploaded_svg`
 * falls through to a clean `monogram_custom_svg` instead of blanking the mark.
 *
 * ── WHY THE INK POLICY IS APPLIED HERE (2026-09-20) ───────────────────────
 * A mark stamped `data-ink="palette"` comes back with every fill/stroke as
 * `currentColor`, so the surface's own themed text colour paints it — which is
 * how "follow our mood board" reaches a dozen read sites without any of them
 * learning about palettes. Doing it at the chokepoint rather than per-surface
 * is the whole point: the alternative is twelve callers that must each
 * remember, and the four that already forgot to ask this function at all are
 * exactly why that alternative does not work.
 *
 * 🔑 EVERY SURFACE THAT DRAWS THE COUPLE'S MARK MUST CALL THIS, never
 * `safeMonogramSvg(event.monogram_custom_svg)` directly — that bypass ignores
 * an uploaded mark AND its ink policy, silently, on a screen that still looks
 * correct. `apps/web/lib/the-mark-is-resolved-everywhere.test.ts` holds the line.
 */
/**
 * 🔘 THE LOGO SWITCH — `events.logo_wanted` ("Do you want a logo?" · "Yes, make one" / "No, use our names"). Owner
 * 2026-10-15 (DECISION_LOG "SIX OWNER ANSWERS", answer 4): *"make the Logo switch work"* — OFF ⇒ the couple's drawn
 * logo is on no surface; ON ⇒ it is where it always was.
 *
 * Only an explicit `false` is OFF. NULL is "not asked yet" (lib/event-answers.ts) and keeps the logo every existing
 * event already shows; a caller whose select did not name the column reads the same as NULL — which is why every
 * reader that guests or the public see names it (`lib/logo-switch-is-real.test.ts` lists them all).
 *
 * Asked HERE, in the one resolver every mark goes through (Batch 9 walk W3, 2026-10-16: the print sheet, the wax
 * seal, the recap / story / wall mastheads and the live screens each drew the logo with the switch off, because the
 * check lived in two callers instead of the chokepoint).
 */
export function logoSwitchedOff(row: { logo_wanted?: boolean | null } | null | undefined): boolean {
  return row?.logo_wanted === false;
}

export function resolveEventMonogramSvg(
  event:
    | {
        monogram_uploaded_svg?: string | null;
        monogram_custom_svg?: string | null;
        logo_wanted?: boolean | null;
      }
    | null
    | undefined,
  opts?: {
    /** The couple's mood-board ink, when this surface knows it. A mark stamped
     *  `data-ink="palette"` is repainted in it. WITHOUT it the mark keeps its
     *  own colours — never a fallback colour, never black. */
    ink?: string | null;
    /** The couple's OWN logo editor (the Maker's Logo step) reads the logo they made whatever the switch says —
     *  opening it must never read as "no logo" and save the names over it. Every surface guests or the public see
     *  leaves this unset. */
    evenIfSwitchedOff?: boolean;
  },
): string | null {
  if (!event) return null;
  /* 🔘 "No, use our names" — the caller draws the couple's lettered mark instead. */
  if (logoSwitchedOff(event) && !opts?.evenIfSwitchedOff) return null;
  /* ── THE COMPOSITION IS THE MARK (owner 2026-09-20) ──────────────────────
   * `custom ?? uploaded`, which is the REVERSE of the rule this function held
   * this morning. It flipped because the product flipped: an uploaded logo is
   * no longer a competing mark, it is the SOURCE the studio composes from
   * (engine.ts builds its base layer from the logo's pieces). What ships is the
   * re-rendered composition — owner, verbatim: "yes keep it. and only use the
   * rerendered version of the uploaded photo".
   *
   * The upload remains as the FALLBACK, not as an archive nobody reads: a
   * couple who uploaded a logo and has not opened the studio yet still has a
   * mark. Measured before flipping — of 11 events in production, 0 had both
   * marks and 1 had an upload only, so no event's live mark changed. */
  const mark = safeMonogramSvg(event.monogram_custom_svg) ?? safeMonogramSvg(event.monogram_uploaded_svg);
  /* ── CENTRED BY ITS INK (owner 2026-09-28) ────────────────────────────────
   * A Logo-editor composition is framed on what it draws, not on the editor's
   * artboard, so a logo placed left of centre (or an upload whose ink sits off
   * its canvas) is centred on every surface — "you should automatically center
   * it and not rely on how they aligned it to the left". Derived here, on read:
   * no stored logo changes, and no surface can skip it. Any other mark passes
   * through untouched (`lib/logo-layers.ts`). */
  const framed = centreLogoOnItsInk(mark);
  // applyMarkInk reads the policy off the mark itself and returns the stored
  // bytes unchanged for `file` (the default, and what an unstamped mark means),
  // so this is a no-op for every mark saved before the policy existed.
  return applyMarkInk(framed, undefined, opts?.ink ?? null);
}
