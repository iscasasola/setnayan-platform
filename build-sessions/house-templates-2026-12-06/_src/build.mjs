import fs from 'node:fs';
import path from 'node:path';
const OUT = process.env.OUT || '/tmp/claude-0/s/257498760703/scratchpad/out';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(OUT + '-artifact', { recursive: true });
const mods = ['./pieces.mjs', './templates.mjs', './layouts-a.mjs', './layouts-b.mjs', './layouts-c.mjs', './layouts-d.mjs', './index.mjs'];
const only = process.argv[2];
let n = 0;
for (const m of mods) {
  if (!fs.existsSync(new URL(m, import.meta.url))) continue;
  const mod = await import(m);
  for (const list of Object.values(mod)) {
    if (!Array.isArray(list)) continue;
    for (const fn of list) {
      const b = fn();
      if (only && !b.file?.includes(only)) continue;
      fs.writeFileSync(path.join(OUT, b.file), b.full);
      fs.writeFileSync(path.join(OUT + '-artifact', b.file), b.file === 'index.html' ? b.bare : b.full);
      n++; console.log(b.file, Math.round(b.full.length / 1024) + ' KB');
    }
  }
}
console.log(n, 'boards');
