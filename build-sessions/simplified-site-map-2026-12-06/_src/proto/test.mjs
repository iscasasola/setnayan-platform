// Builds the prototype from only the named module files, for checking one module on its own:
//   LUCIDE_ICONS=<icons> node _src/proto/test.mjs <out.html> host-today.mjs [more.mjs]
// Doors to panels or screens that another module provides are listed as problems but do not stop the build.
import fs from 'node:fs';
import { assemble } from './assemble.mjs';
const [out, ...only] = process.argv.slice(2);
const { html, problems, stats } = await assemble({ only: only.length ? only : null });
fs.writeFileSync(out, html);
console.log(JSON.stringify(stats));
for (const p of problems) console.log('PROBLEM', p);
