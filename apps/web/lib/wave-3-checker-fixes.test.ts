/**
 * 🧾 WAVE 3 CHECKER FIXES (27 Nov walkthrough, re-measured 29 Nov: C11b · C17c · C18e · G16b). One test per row; each
 * fails on the code that was on main before the fix.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const ROOT = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));

test('C11b · the guest card opens on a skeleton of its rows, never the sentence "Opening their card…" on screen', () => {
  const sk = read('components/skeletons/index.tsx');
  assert.match(sk, /export function FoldRowsSkeleton\(/);
  assert.match(sk, /<span className="sr-only">\{label\}<\/span>/, 'the words are for assistive tech only');
  for (const rel of ['app/dashboard/[eventId]/guests/_components/guest-card-sheet.tsx', 'app/_components/inspector/inspector-column.tsx']) {
    const src = read(rel);
    assert.match(src, /<FoldRowsSkeleton label="Opening their card…" \/>/, `${rel}: the card's wait is not the skeleton`);
    assert.doesNotMatch(src, />\s*Opening their card…\s*</, `${rel}: "Opening their card…" is painted as text again`);
  }
});

test('C17c · "credits left" takes its singular, and the count goes through formatCount', () => {
  const home = read('app/dashboard/[eventId]/_components/event-dashboard.tsx');
  assert.match(home, /`photos gathered · \$\{countNoun\(papicHome\.shotsLeft, 'credit', 'credits'\)\} left`/);
  assert.doesNotMatch(home, /shotsLeft\.toLocaleString/, 'a hand-made count format is back');
  const details = read('app/dashboard/[eventId]/details/page.tsx');
  assert.match(details, /\$\{countNoun\(pool\.totalPoints, 'credit', 'credits'\)\} left`/);
  assert.doesNotMatch(details, /\} credits left`/, '"1 of 1 credits left" is back');
});

test('C18e · the booking workspace’s empty contracts is one line and one door, the shared empty state', () => {
  const src = read('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.match(src, /<ContractsEmptyState message="No contracts yet\." action=\{\{ href: conversationHref, label: 'Open chat' \}\} \/>/);
  assert.doesNotMatch(src, /can upload PDFs from/, 'the explaining empty state is back');
});

/* ── G16b ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.tsx') && !p.includes('.test.')) out.push(p);
  }
  return out;
}

/** Every `<input …>` tag in a source, braces balanced, so `onChange={(e) => …}` does not end the tag early. */
function inputTags(src: string): string[] {
  const tags: string[] = [];
  const re = /<input\b/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let depth = 0;
    let k = m.index;
    for (; k < src.length; k++) {
      const c = src[k];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    tags.push(src.slice(m.index, k + 1));
  }
  return tags;
}

test('G16b · across the whole tree, a clipped file input that a button opens is not a second Tab stop', () => {
  const files = [...walk(join(ROOT, 'app')), ...walk(join(ROOT, 'components'))];
  // Inputs opened by id from ANOTHER file (the chat ＋ sheet's rows click them with getElementById).
  const clickedIds = new Set<string>();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/getElementById\(\s*([A-Z_]+)\s*\)\?\.click\(\)/g)) clickedIds.add(m[1]!);
    // `getElementById(ATTACH_INPUT[row.attach])` — the ids are read through a map: every id the map names counts.
    for (const m of src.matchAll(/getElementById\(\s*([A-Z_]+)\[/g)) {
      const map = src.match(new RegExp(`const ${m[1]}[^=]*=\\s*\\{([^}]*)\\}`))?.[1] ?? '';
      for (const v of map.matchAll(/:\s*([A-Z_]+)/g)) clickedIds.add(v[1]!);
    }
  }
  const offenders: string[] = [];
  let seen = 0;
  for (const f of files) {
    const src = stripComments(readFileSync(f, 'utf8'));
    for (const tag of inputTags(src)) {
      if (!/type="file"/.test(tag) || !/className="sr-only"/.test(tag)) continue;
      seen++;
      if (/\btabIndex=/.test(tag)) continue;
      const ref = tag.match(/\bref=\{(\w+)\}/)?.[1];
      const byRef = ref ? new RegExp(`\\b${ref}\\.current\\??\\.click\\(\\)`).test(src) : false;
      const id = tag.match(/\bid=\{(\w+)\}/)?.[1];
      const byId = id ? clickedIds.has(id) : false;
      if (byRef || byId) offenders.push(`${relative(ROOT, f)}: ${tag.slice(0, 80).replace(/\s+/g, ' ')}…`);
    }
  }
  assert.ok(seen >= 10, `the scan found only ${seen} clipped file inputs — it has stopped reading the tree`);
  assert.deepEqual(offenders, [], 'a clipped file input beside a button that opens it is a second, invisible Tab stop');
});

test('G16b · the inputs a button or a sheet row opens step aside; a <label>-only input stays the keyboard’s way in', () => {
  for (const rel of [
    'app/[slug]/pabuya/_components/gift-record-sheet.tsx',
    'app/dashboard/[eventId]/_components/new-manual-vendor-modal.tsx',
    'app/dashboard/[eventId]/launch/_components/maker-logo.tsx',
  ]) {
    assert.match(read(rel), /ref=\{\w+\}\s*tabIndex=\{-1\}\s*type="file"/, `${rel}: the hidden input is a second Tab stop`);
  }
  assert.match(read('app/dashboard/[eventId]/monogram/upload-mark.tsx'), /tabIndex=\{!decoded && !\(hasUpload && savedSvg\) \? undefined : -1\}/);
  const chat = read('app/_components/chat-send-form.tsx');
  assert.match(chat, /tabIndex=\{attachInputId \? -1 : undefined\}/);
  assert.match(chat, /id=\{CHAT_CAMERA_INPUT_ID\} tabIndex=\{lead \? -1 : undefined\}/);
  assert.match(chat, /id=\{CHAT_PHOTO_INPUT_ID\} tabIndex=\{lead \? -1 : undefined\}/);
});
