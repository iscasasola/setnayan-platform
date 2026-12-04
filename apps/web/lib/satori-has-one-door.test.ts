/**
 * satori has ONE door: `lib/satori.ts` (see its header for the 2026-11-29 box-model story).
 *
 * 1. No file outside the door imports 'satori' — a direct import skips `withBorderBox`, and that card's padded
 *    frame silently runs off its edges again.
 * 2. Through the door, a fixed-size padded box keeps its padding on ALL four sides (the 0.26 layout every card
 *    was drawn in). Rendered for real, read back as pixels.
 * 3. Through the door, letter-spacing still follows a space — a spaced-out two-word line is wider than the same
 *    letters run together by one space plus one letter-space (the 0.33–0.48 regression that ruled those out).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import satori, { withBorderBox } from '@/lib/satori';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOOR = join(WEB, 'lib', 'satori.ts');
const FONT = readFileSync(join(WEB, 'lib', 'social', 'fonts', 'Poppins-Medium.ttf'));
const fonts = [{ name: 'Poppins', data: FONT, weight: 500 as const, style: 'normal' as const }];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) out.push(p);
  }
  return out;
}

test('no file imports satori except the one door', () => {
  const offenders = ['app', 'lib', 'components']
    .flatMap((d) => walk(join(WEB, d)))
    .filter((f) => f !== DOOR)
    .filter((f) => /(from\s+|import\s*\(\s*|require\s*\(\s*)['"]satori(\/[^'"]*)?['"]/.test(stripComments(readFileSync(f, 'utf8'))))
    .map((f) => relative(WEB, f));
  assert.deepEqual(offenders, [], `import satori from '@/lib/satori' instead: ${offenders.join(', ')}`);
});

test('withBorderBox never overrides a box that names its own sizing, and never mutates', () => {
  const tree = Object.freeze({
    type: 'div',
    props: Object.freeze({
      style: Object.freeze({ boxSizing: 'content-box' }),
      children: [Object.freeze({ type: 'span', props: Object.freeze({ children: 'x' }) }), 'text', null],
    }),
  });
  const out = withBorderBox(tree) as { props: { style: Record<string, unknown>; children: unknown[] } };
  assert.equal(out.props.style.boxSizing, 'content-box');
  const span = out.props.children[0] as { props: { style: Record<string, unknown>; children: unknown } };
  assert.equal(span.props.style.boxSizing, 'border-box');
  assert.equal(span.props.children, 'x');
  assert.equal(out.props.children[1], 'text');
  assert.equal(out.props.children[2], null);
});

async function inkBox(svg: string, threshold = 60) {
  const { data, info } = await sharp(Buffer.from(svg))
    .flatten({ background: '#888888' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if ((data[y * info.width + x] ?? 255) < threshold) {
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
  return { x0, x1, y0, y1, w: x1 - x0 };
}

test('a fixed-size padded card keeps its padding on all four sides', async () => {
  const card = {
    type: 'div',
    props: {
      style: { width: '600px', height: '300px', display: 'flex', padding: '36px', backgroundColor: '#ffffff' },
      children: { type: 'div', props: { style: { flex: '1', display: 'flex', border: '2px solid #000000' } } },
    },
  };
  const svg = await satori(card as unknown as React.ReactNode, { width: 600, height: 300, fonts });
  const box = await inkBox(svg);
  assert.deepEqual([box.x0, box.y0, box.x1, box.y1], [36, 36, 600 - 36 - 1, 300 - 36 - 1]);
});

test('letter-spacing follows a space, as in a browser', async () => {
  const line = (text: string) => ({
    type: 'div',
    props: {
      style: { display: 'flex', width: '600px', height: '40px', backgroundColor: '#ffffff' },
      children: {
        type: 'div',
        props: { style: { fontFamily: 'Poppins', fontSize: '17px', letterSpacing: '10px', color: '#000000' }, children: text },
      },
    },
  });
  const render = async (t: string) =>
    inkBox(await satori(line(t) as unknown as React.ReactNode, { width: 600, height: 40, fonts }), 128);
  const [spaced, joined] = await Promise.all([render('AB CD'), render('ABCD')]);
  // One space should add its own advance (~4px at 17px Poppins) PLUS the 10px letter-space after it: ~14px.
  // satori 0.33–0.48 dropped the letter-space after a space and added only ~4px. 10 sits between the two.
  const added = spaced.w - joined.w;
  assert.ok(added >= 10, `a word gap added only ${added}px — the letter-space after the space was dropped`);
});
