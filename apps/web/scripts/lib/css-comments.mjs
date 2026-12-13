/**
 * css-comments.mjs — blank every CSS comment, newlines kept, so a line number read after it is still the raw line.
 *
 * The repo's ONE stripper (`port-controls.mjs` `stripComments`) is a JS/TS lexer: in a `.css` file it would read
 * `url(//cdn…)` as a line comment. A stylesheet has one comment form, `/* … *\/`, so this is all it needs.
 * Used by the design-polish ratchets (`lint-full-height`, `lint-raw-hex`) for the `.css` files they scan.
 */
export function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}
