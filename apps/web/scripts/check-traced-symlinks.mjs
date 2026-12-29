#!/usr/bin/env node
/**
 * check-traced-symlinks.mjs — A BUILD VERCEL WOULD REFUSE TO DEPLOY FAILS HERE FIRST.
 *
 * Every server function ships the files its `*.nft.json` names. Vercel refuses the whole deployment when one function
 * names a symlink AND a file reached through that symlink ("The framework produced an invalid deployment package …
 * files in symlinked directories"). `next build` succeeds either way, so on 2026-12-29 every check was green and
 * production could not be deployed.
 *
 * Usage, after `next build`, from apps/web:  node scripts/check-traced-symlinks.mjs [.next]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Files of one trace that sit beneath a symlink the same trace also names. */
export function filesUnderTracedSymlinks(files, isSymlink) {
  const links = new Set(files.filter(isSymlink));
  const bad = [];
  for (const f of files) {
    for (let d = path.dirname(f); d !== path.dirname(d); d = path.dirname(d)) {
      if (links.has(d)) {
        bad.push({ link: d, file: f });
        break;
      }
    }
  }
  return bad;
}

function main() {
  const root = path.resolve(process.argv[2] ?? '.next');
  const traces = fs.readdirSync(path.join(root, 'server'), { recursive: true }).filter((f) => String(f).endsWith('.nft.json'));
  if (traces.length === 0) {
    console.error(`no traces under ${root}/server: run it after \`next build\``);
    process.exit(2);
  }
  const seen = new Map();
  const isSymlink = (f) => {
    if (!seen.has(f)) seen.set(f, fs.lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink() ?? false);
    return seen.get(f);
  };
  const found = new Map();
  for (const t of traces) {
    const at = path.join(root, 'server', String(t));
    const files = JSON.parse(fs.readFileSync(at, 'utf8')).files.map((f) => path.resolve(path.dirname(at), f));
    for (const { link, file } of filesUnderTracedSymlinks(files, isSymlink)) {
      const hit = found.get(link) ?? { file, functions: 0 };
      hit.functions += 1;
      found.set(link, hit);
    }
  }
  if (found.size === 0) {
    console.log(`traced symlinks: ${traces.length} functions, none ships a file beneath a symlink it also ships.`);
    return;
  }
  console.error('Vercel would refuse this build: files are listed through a symlink that is listed too.');
  for (const [link, { file }] of found) console.error(`  ${path.relative(process.cwd(), link)}\n    e.g. ${path.relative(process.cwd(), file)}`);
  console.error('Name them at their real path in `outputFileTracingIncludes` (next.config.ts), under ../../node_modules/.pnpm/.');
  process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
