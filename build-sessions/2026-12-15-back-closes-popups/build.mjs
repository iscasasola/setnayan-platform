// Bundles lab.tsx (the REAL Sheet, ConfirmDialog, DateSheet, SidePanel) for walk.cjs. Run from the repo root:
//   node build-sessions/2026-12-15-back-closes-popups/build.mjs && node build-sessions/2026-12-15-back-closes-popups/walk.cjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const W = join(HERE, '../../apps/web');
import { readdirSync } from 'node:fs';
// esbuild is not a direct dependency: take the one pnpm installed for the toolchain.
function esbuildPath() {
  for (const from of [join(W, 'package.json'), join(W, '../../package.json')]) {
    try { return createRequire(from).resolve('esbuild'); } catch {}
  }
  const store = join(W, '../../node_modules/.pnpm');
  const hit = readdirSync(store).filter((d) => d.startsWith('esbuild@')).sort().pop();
  return join(store, hit, 'node_modules/esbuild/lib/main.js');
}
const { build } = createRequire(import.meta.url)(esbuildPath());
const stub = { name: 'stub', setup(b) {
  b.onResolve({ filter: /^next\/(navigation|link|image|dynamic)$/ }, a => ({ path: a.path, namespace: 'stub' }));
  b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({ loader: 'tsx', resolveDir: W, contents: a.path === 'next/navigation'
    ? "export const useRouter=()=>({push(){},replace(){},refresh(){},back(){history.back()},prefetch(){}});export const usePathname=()=>'/';export const useSearchParams=()=>new URLSearchParams();export const redirect=()=>{};export const notFound=()=>{};"
    : a.path === 'next/link' ? "import {forwardRef} from 'react';export default forwardRef(function L({href,prefetch,...p},r){return <a ref={r} href={typeof href==='string'?href:'#'} {...p}/>});"
    : a.path === 'next/dynamic' ? "export default function d(){return ()=>null}" : "export default function I(p){return <img {...p}/>}" }));
  b.onResolve({ filter: /^@\// }, a => ({ path: require_resolve(a.path.replace(/^@\//, W + '/')) }));
}};
import { existsSync } from 'node:fs';
function require_resolve(p) { for (const s of ['', '.tsx', '.ts', '/index.tsx', '/index.ts', '.js']) if (existsSync(p + s) && !(s === '' && !/\.\w+$/.test(p))) return p + s; return p; }
await build({ entryPoints: [join(HERE, 'lab.tsx')], bundle: true, outfile: process.argv[2] || join(HERE, 'out/lab.js'), format: 'iife', jsx: 'automatic', plugins: [stub],
  nodePaths: [W + '/node_modules', join(W, '../../node_modules')], define: { 'process.env.NODE_ENV': '"development"' },
  loader: { '.css': 'empty', '.module.css': 'local-css', '.svg': 'text' }, logLevel: 'error' });
console.log('built');
