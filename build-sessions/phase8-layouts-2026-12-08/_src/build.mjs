// node build.mjs [name-filter]   (needs HT_SRC, SHOTS; see ../README.md)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mods = ['./boards-chat.mjs', './boards-shop.mjs', './boards-start.mjs', './boards-sample.mjs', './boards-gallery.mjs', './boards-lock.mjs', './boards-qr.mjs', './boards-home.mjs', './index.mjs'];
const only = process.argv[2];
const made = [];
for (const m of mods) {
  if (!fs.existsSync(new URL(m, import.meta.url))) continue;
  const mod = await import(m);
  for (const list of Object.values(mod)) {
    if (!Array.isArray(list)) continue;
    for (const fn of list) {
      const b = fn(made);
      if (b.file !== 'index.html') made.push(b);
      if (only && !b.file.includes(only)) continue;
      fs.writeFileSync(path.join(OUT, b.file), b.full);
      console.log(b.file, Math.round(b.full.length / 1024) + ' KB');
    }
  }
}
