/**
 * fonts-preload-only-the-first-paint.test.ts — A GUEST'S PHONE DOWNLOADS THE
 * FACES ITS PAGE SETS, NOT EVERY FACE WE SHIP.
 *
 * 🔴 THE FAILURE THIS EXISTS FOR IS INVISIBLE ON A LAPTOP. `next/font` preloads
 * a face by DEFAULT: leave out `preload: false` and every file of that face
 * becomes a `Link: <…>; rel=preload; as="font"` on every page that sits under
 * the declaring module — downloaded whether or not one letter is set in it.
 * Nothing breaks, nothing logs, and on wifi nobody notices. Measured on
 * 2026-09-27 (production build, 390×844, 150 ms RTT, 1.6 Mbps): a plain guest
 * page preloaded 36 font files — 1,066 KB — to set text in 4 of them, and its
 * last font landed ~8 s after the request.
 *
 * 🪤 IT HAD ALREADY BEEN FIXED ONCE, AND THE FIX SURVIVED ONLY AS A COMMENT.
 * The 2026-07-02 perf sweep set `preload: false` on the seven monogram faces in
 * `app/layout.tsx`; the move to local files (3b1fade66) dropped the setting and
 * kept the comment, which went on saying `preload: false` for two months over
 * code that preloaded all seven. So this reads the CODE — every `localFont`
 * call in the app, comments stripped — never the prose around it.
 *
 * 🔑 THE RULE: every face says `preload: false` (and `display: 'swap'`, so text
 * paints at once in the metric-matched fallback), except the faces on
 * FIRST_PAINT below, each of which carries the measurement that put it there.
 * A face is not first-paint because it is pretty or because a page CAN use it —
 * only because the first screen of the page 99% of our viewers open sets text
 * in it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
// Comments out before reading — a COMMENT saying `preload: false` is not the setting.
import { createRequire } from 'node:module';
import { stripComments } from './strip-comments';
import { EARLY_FACES } from '../app/_fonts/early-faces';

const WEB = join(__dirname, '..');

/**
 * The faces that ARE preloaded — `<file>#<const>` → why. Measured 2026-09-27 on
 * a production build with a fixture event (a plain House page, a Velvet page
 * and a Great Gatsby page), reading which text in the first 844 px is set in
 * which face (`getComputedStyle`) and which faces the browser actually loaded
 * (`document.fonts`, status "loaded").
 *
 * ⚠ A FACE HERE IS PRELOADED ON EVERY PAGE — it is declared in the root layout.
 * Fraunces and Cormorant sat here until 2026-12-28, and /pricing downloaded two
 * files it never used. A face only SOME trees open in goes in ASKED_FOR_EARLY.
 */
const FIRST_PAINT: Record<string, string> = {
  'app/layout.tsx#hanken':
    'THE UI FACE — every button, label and sentence of chrome on every page: the guest page’s "Together with their families", "Get inside", the cookie notice; the whole marketing home (it sets text in nothing else); the Maker and dashboards.',
};

/** Every source file that can declare a face. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

type Face = { at: string; file: string; name: string; body: string; preload: 'true' | 'false' | 'absent'; srcs: string[] };

function faces(): Face[] {
  const out: Face[] = [];
  for (const abs of [...sourceFiles(join(WEB, 'app')), ...sourceFiles(join(WEB, 'lib'))]) {
    const raw = readFileSync(abs, 'utf8');
    if (!raw.includes('next/font/local')) continue;
    const src = stripComments(raw);
    const file = relative(WEB, abs);
    for (const m of src.matchAll(/const (\w+) = localFont\(/g)) {
      // Balanced parens from the call's opening one — the body, whatever its layout.
      let depth = 0;
      let end = (m.index ?? 0) + m[0].length - 1;
      for (; end < src.length; end++) {
        if (src[end] === '(') depth++;
        else if (src[end] === ')' && --depth === 0) break;
      }
      const body = src.slice((m.index ?? 0) + m[0].length, end);
      const p = /\bpreload:\s*(true|false)\b/.exec(body)?.[1] as 'true' | 'false' | undefined;
      const srcs = [...body.matchAll(/path:\s*'([^']+)'/g)].map((x) => resolve(dirname(abs), x[1] as string));
      out.push({ at: `${file}#${m[1]}`, file, name: m[1] as string, body, preload: p ?? 'absent', srcs });
    }
  }
  return out;
}

const ALL = faces();

test('precondition: the scan reaches every file that declares a face', () => {
  const files = new Set(ALL.map((f) => f.file));
  for (const f of [
    'app/layout.tsx',
    'app/_fonts/choice-faces.ts',
    'app/[slug]/_components/skins/site-skin.tsx',
    'app/[slug]/invite/_components/themes/velvet.tsx',
  ]) {
    assert.ok(files.has(f), `${f} declares faces and was not scanned — the guard would be blind to it`);
  }
  assert.ok(ALL.length >= 40, `precondition: faces found (${ALL.length})`);
  for (const f of ALL) assert.ok(f.srcs.length > 0, `${f.at}: no src path read — the parser missed its shape`);
});

test('📱 no face is preloaded unless the first paint sets text in it', () => {
  // `absent` IS a preload — next/font's default — and is exactly how the seven
  // monogram faces came back: the line went, the default took over.
  const offenders = ALL.filter((f) => f.preload !== 'false' && !(f.at in FIRST_PAINT)).map(
    (f) => `${f.at} (preload ${f.preload === 'absent' ? 'not stated → next/font preloads it' : f.preload})`,
  );
  assert.deepEqual(
    offenders,
    [],
    `these faces would be downloaded on every page under them, used or not — say \`preload: false\`, or measure the first paint and add them to FIRST_PAINT with the reason:\n  ${offenders.join('\n  ')}`,
  );
});

test('⚡ every first-paint face exists, and says `preload: true` in so many words', () => {
  const byAt = new Map(ALL.map((f) => [f.at, f]));
  for (const [at, why] of Object.entries(FIRST_PAINT)) {
    assert.ok(why.length > 40, `${at} needs its measured reason, not a label`);
    const f = byAt.get(at);
    // A stale entry reads as a decision and hides nothing — it must go.
    assert.ok(f, `FIRST_PAINT names ${at}, which no longer declares a face`);
    assert.equal(f.preload, 'true', `${at} is a first-paint face — state \`preload: true\`, do not lean on the default`);
  }
});

test('🌗 every face paints its text at once in the fallback (`display: swap`)', () => {
  const blocking = ALL.filter((f) => !/\bdisplay:\s*'swap'/.test(f.body)).map((f) => f.at);
  assert.deepEqual(blocking, [], `invisible text until the face arrives: ${blocking.join(', ')}`);
});

test('🔗 one file, one URL — a face declared twice says the same `preload` both times', () => {
  /*
    next/font names the emitted file `<hash>[-s][.p].woff2`: `.p` only when
    preloaded. Two declarations of ONE file that disagree about `preload` are
    TWO URLs for the same bytes, and a guest who walks from the door (which
    declares Bodoni and Jost) onto the page (which declares them again) pays for
    the file twice. The `-s` half is `adjustFontFallback`, stated on every face.
  */
  const byFile = new Map<string, Map<string, string[]>>();
  for (const f of ALL) {
    for (const s of f.srcs) {
      const m = byFile.get(s) ?? new Map<string, string[]>();
      m.set(f.preload, [...(m.get(f.preload) ?? []), f.at]);
      byFile.set(s, m);
    }
  }
  const split = [...byFile].filter(([, m]) => m.size > 1).map(([s, m]) => `${relative(WEB, s)}: ${[...m].map(([p, ats]) => `${p} ← ${ats.join(', ')}`).join(' | ')}`);
  assert.deepEqual(split, [], `one file, two URLs:\n  ${split.join('\n  ')}`);
  // Non-vacuity: files ARE shared across declarations, so the check has teeth.
  assert.ok([...byFile.values()].some((m) => [...m.values()].flat().length > 1), 'precondition: some file is declared twice');
});

/**
 * The faces one tree opens in and others do not (`app/_fonts/early-faces.ts`): file → the faces it asks for, and why.
 */
const ASKED_FOR_EARLY: Record<string, { faces: string[]; why: string }> = {
  'app/layout.tsx': { faces: ['frauncesUpright'], why: 'public page headings (`font-pahina`) and the names and date on a guest page' },
  'app/[slug]/layout.tsx': { faces: ['cormorant', 'frauncesItalic'], why: 'the House theme’s headings and monogram; the slanted lines of the masthead' },
  'app/dashboard/layout.tsx': { faces: ['cormorant'], why: 'the hosts’ home and the account pages set their title in it' },
  'app/u/[userSlug]/page.tsx': { faces: ['cormorant'], why: 'the public profile’s name and headings' },
};

test('📍 a face is asked for early only by the trees that open in it, before they wait on anything', () => {
  const found: Record<string, string[]> = {};
  for (const abs of sourceFiles(join(WEB, 'app'))) {
    const file = relative(WEB, abs);
    if (file === 'app/_fonts/early-faces.ts') continue;
    const src = stripComments(readFileSync(abs, 'utf8'));
    if (!src.includes('loadFacesEarly(')) continue;
    const at = src.indexOf('loadFacesEarly(');
    found[file] = [...(/loadFacesEarly\(([^)]*)\)/.exec(src)?.[1] ?? '').matchAll(/'(\w+)'/g)].map((m) => m[1] as string);
    const body = src.slice(src.indexOf('export default'), at);
    assert.ok(src.indexOf('export default') < at, `${file}: ask inside the default export`);
    assert.doesNotMatch(body, /\bawait\b/, `${file}: ask before the first await, or the request waits for the read`);
  }
  assert.deepEqual(found, Object.fromEntries(Object.entries(ASKED_FOR_EARLY).map(([f, v]) => [f, v.faces])));
});

test('🔗 each early face is the very file its @font-face names — never a second copy', () => {
  // The installed Next's own naming rule. If an upgrade changes it, this fails before a phone downloads a face twice.
  const req = createRequire(join(WEB, 'package.json'));
  const loader = readFileSync(req.resolve('next/dist/build/webpack/loaders/next-font-loader/index.js'), 'utf8');
  const RULE = "`static/media/[hash]${isUsingSizeAdjust ? '-s' : ''}${preload ? '.p' : ''}.${ext}`";
  assert.ok(loader.includes(RULE), 'Next names font files differently now — re-derive EARLY_FACES');
  const { interpolateName } = req('next/dist/compiled/loader-utils3') as {
    interpolateName: (ctx: object, name: string, opts: { content: Buffer }) => string;
  };
  for (const [key, { file, url }] of Object.entries(EARLY_FACES)) {
    const abs = join(WEB, 'app/_fonts', file);
    const name = interpolateName({}, 'static/media/[hash]-s.woff2', { content: readFileSync(abs) });
    assert.equal(url, `/_next/${name}`, `${key}: the font file changed — this is its new address`);
    // `-s` and no `.p` hold only while every declaration says `preload: false` and states a fallback.
    const declared = ALL.filter((f) => f.srcs.includes(abs));
    assert.ok(declared.length > 0, `${key}: ${file} is declared nowhere`);
    for (const f of declared) {
      assert.equal(f.preload, 'false', `${f.at}: a preloaded declaration gives this file a second address`);
      assert.match(f.body, /adjustFontFallback:\s*'/, `${f.at}: without a stated fallback the file has another address`);
    }
  }
});
