/**
 * The one way to put structured data into a page.
 *
 * Every `<script type="application/ld+json">` in the app renders its body through `jsonLdText`, never a raw
 * `JSON.stringify`. Much of what goes in is a person's own text (a supplier's tagline, city and package names,
 * an article title), and `JSON.stringify` leaves `<` alone, so a value holding `</script>` would end the tag
 * early. Escaping `<`, `>` and `&` as `<` / `>` / `&` keeps the JSON identical once parsed, and
 * U+2028 / U+2029 are escaped too because older parsers treat them as line breaks inside a string.
 *
 * Held by `lib/json-ld-sinks.test.ts`: any `ld+json` script fed by a raw `JSON.stringify` fails the build.
 */
export function jsonLdText(data: unknown): string {
  return (JSON.stringify(data) ?? 'null')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
