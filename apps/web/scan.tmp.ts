import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './lib/strip-comments';
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(n) && !/test|lab/.test(n) ? [p] : []; });
for (const r of process.argv.slice(2)) for (const f of walk(r)) stripComments(readFileSync(f, 'utf8')).split('\n').forEach((l, i) => { if (/(['"`>]|label: ?['"`])\s*Reception\b[^'"`<]*(['"`<])/.test(l)) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 160)}`); });
