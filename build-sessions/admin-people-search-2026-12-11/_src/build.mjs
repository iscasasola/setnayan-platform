// HT_SRC=<corpus prototypes/house_templates_2026-12-06/_src> SHOTS=<audit shots folder> node build.mjs   (see ../README.md)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mods = [['./board-search.mjs', 'searchBoard'], ['./board-person.mjs', 'personBoard'], ['./board-supplier.mjs', 'supplierBoard'], ['./board-event.mjs', 'eventBoard']];
const made = [];
for (const [m, fn] of mods) {
  if (!fs.existsSync(new URL(m, import.meta.url))) continue;
  const b = (await import(m))[fn]();
  made.push(b);
  fs.writeFileSync(path.join(OUT, b.file), b.full);
  console.log(b.file, Math.round(b.full.length / 1024) + ' KB');
}
if (fs.existsSync(new URL('./index.mjs', import.meta.url))) {
  const b = (await import('./index.mjs')).indexPage(made);
  fs.writeFileSync(path.join(OUT, b.file), b.full);
  console.log(b.file, Math.round(b.full.length / 1024) + ' KB');
}
