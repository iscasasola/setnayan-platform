import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { stripComments } from './lib/strip-comments';
const roots = process.argv.slice(2).map((r) => `'${r}'`).join(' ');
const files = execSync(`find ${roots} \\( -name '*.ts' -o -name '*.tsx' \\) ! -name '*.test.*' ! -name '*lab*'`).toString().trim().split('\n');
console.error('files', files.length);
const RX = /\b(wedding|bride|groom|the couple|couple’s|newlyweds?|your partner|you two|both of you)\b/i;
for (const f of files) stripComments(readFileSync(f, 'utf8')).split('\n').forEach((l, i) => { if (RX.test(l) && /['"`>]/.test(l) && !/import |console\.|'bride'|'groom'|'wedding'|=== |\.bride|\.groom|bride_|groom_|wedding_|eventType|isWedding|className=/.test(l)) console.log(`${f}:${i + 1}: ${l.trim().slice(0, 170)}`); });
