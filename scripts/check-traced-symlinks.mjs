#!/usr/bin/env node
/**
 * check-traced-symlinks — a release Vercel would refuse fails HERE, on the pull request.
 *
 * WHY (29 Dec 2026). #9648 began importing `@tensorflow/tfjs-backend-wasm`. pnpm makes that folder a LINK, so the
 * import packed the link; `outputFileTracingIncludes` also named files THROUGH the same folder. One server function
 * then held both, and Vercel refused the release after a green build: "invalid deployment package … files in
 * symlinked directories". Every pull request check had passed, and no release could go out until it was found.
 *
 * Reads what `next build` wrote (`.next/server/**\/*.nft.json`, the files each function carries) and fails when one
 * function holds a linked folder AND a file inside it. Name the real folder (`node_modules/.pnpm/…`) instead.
 *
 *   node scripts/check-traced-symlinks.mjs [apps/web/.next]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The files that sit inside a linked folder the same function also carries. `isLink` is asked once per path. */
export function filesInsideLinks(files, isLink) {
  const held = new Set(files);
  const bad = [];
  for (const f of files) {
    for (let dir = path.dirname(f); dir !== path.dirname(dir); dir = path.dirname(dir)) {
      if (held.has(dir) && isLink(dir)) {
        bad.push({ file: f, link: dir });
        break;
      }
    }
  }
  return bad;
}

function main() {
  const out = path.resolve(process.argv[2] ?? 'apps/web/.next');
  const server = path.join(out, 'server');
  const traces = fs.existsSync(server) ? fs.readdirSync(server, { recursive: true }).map(String).filter((f) => f.endsWith('.nft.json')) : [];
  if (traces.length === 0) {
    console.error(`::error title=traced symlinks::no *.nft.json under ${server} — this check read nothing. Run it after \`next build\`.`);
    process.exit(1);
  }
  const seen = new Map();
  const isLink = (p) => {
    if (!seen.has(p)) seen.set(p, fs.lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink() ?? false);
    return seen.get(p);
  };
  const found = new Map();
  for (const t of traces) {
    const at = path.join(server, t);
    const files = JSON.parse(fs.readFileSync(at, 'utf8')).files.map((f) => path.resolve(path.dirname(at), f));
    for (const b of filesInsideLinks(files, isLink)) {
      const row = found.get(b.file) ?? { link: b.link, functions: [] };
      row.functions.push(t);
      found.set(b.file, row);
    }
  }
  if (found.size === 0) {
    console.log(`traced symlinks: ${traces.length} server functions read, none carries a file inside a linked folder.`);
    return;
  }
  for (const [file, { link, functions }] of found) {
    console.error(`::error title=traced symlinks::${path.relative('.', file)} is inside the linked folder ${path.relative('.', link)}, in ${functions.length} function(s), e.g. ${functions[0]}`);
  }
  console.error('Vercel refuses this release. In outputFileTracingIncludes name the real folder (node_modules/.pnpm/…), not the link.');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
