## 2026-12-11 · fix(security): structured data and monogram markup are sanitised

- **Structured data.** Every `<script type="application/ld+json">` in the app (37 scripts in 21 files, the supplier shop `/v/[slug]` among them) now renders through one helper, `lib/json-ld.ts` (`jsonLdText`), which escapes `<`, `>`, `&`, U+2028 and U+2029. The Articles page's own escaper now re-exports it. 🔒 `lib/json-ld-sinks.test.ts` fails the build if any `ld+json` script is fed by a raw `JSON.stringify`.
- **Monogram markup.** The monogram SVG gate (`lib/monogram-svg-safe.ts`) is now an allowlist: `monogramSvgMarkupAllowed()` accepts only listed SVG elements, listed attributes (plus `data-*`), the five XML entities, `url(#id)` references and listed inline-style properties, with tags nested under one root `<svg>`. Anything else rejects the whole mark, which then falls back to the initials. The two write paths (`sanitizeBespokeSvg`, `sanitizeStudioSvg`) call the same function, so what is stored and what is drawn agree. Before checking, the write paths drop comments as well as the XML prolog and a simple DOCTYPE. The raster upload wrapper is still admitted. 🔒 `lib/monogram-svg-safe.test.ts`.

Not checked: monogram SVGs already stored in production. A stored mark that uses an element or attribute not on the list now draws as the initials until it is saved again.

SPEC IMPACT: None.
