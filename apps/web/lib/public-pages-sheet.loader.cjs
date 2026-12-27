// app/public-pages.css = globals.css with its own Tailwind config. One hand-written source, two compiled sheets.
//
// 🪤 BOTH SHEETS NAME THEIR CONFIG. Tailwind's plugin keeps the last `@config` it met and uses it for every later file
// that names none, so without the line in globals.css the FULL sheet was built from the public pages' code whenever it
// compiled second, and most of the app lost its styles (caught by scripts/write-sheet-order.mjs, 2026-12-28).
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const SOURCE = join(__dirname, '..', 'app', 'globals.css');
const FULL_CONFIG = '@config "../tailwind.config.ts";';
const PUBLIC_CONFIG = '@config "../tailwind.public.config.ts";';

function publicPagesSheet(globals) {
  if (!globals.startsWith(FULL_CONFIG)) throw new Error(`app/globals.css must start with ${FULL_CONFIG}`);
  return PUBLIC_CONFIG + globals.slice(FULL_CONFIG.length);
}

module.exports = function loader() {
  this.addDependency(SOURCE);
  return publicPagesSheet(readFileSync(SOURCE, 'utf8'));
};
module.exports.publicPagesSheet = publicPagesSheet;
