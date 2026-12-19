import { build } from '/home/user/setnayan-platform/node_modules/.pnpm/esbuild@0.28.1/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
import path from 'node:path';
const WEB = '/tmp/claude-0/s/694043073977/scratchpad/wt-toolkit/apps/web';
const ST = '/tmp/claude-0/s/694043073977/scratchpad/tk-esb/stubs';
const OUT = '/tmp/claude-0/s/694043073977/scratchpad/tk-esb/out';
const stubMap = { 'next/navigation': 'navigation.tsx', 'next/link': 'link.tsx', 'next/image': 'image.tsx', 'next/dynamic': 'dynamic.tsx' };
const stubbed = [];
const plugin = {
  name: 'verify',
  setup(b) {
    b.onResolve({ filter: /^\// }, (a) => (a.kind === 'url-token' ? { path: a.path, external: true } : undefined));
    b.onResolve({ filter: /^@\// }, async (a) => {
      const r = await b.resolve('./' + a.path.slice(2), { resolveDir: WEB, kind: a.kind });
      return r;
    });
    b.onResolve({ filter: /^next\// }, (a) => {
      if (/app-router-context/.test(a.path)) return { path: path.join(ST, 'app-router-context.tsx') };
      if (stubMap[a.path]) return { path: path.join(ST, stubMap[a.path]) };
      if (a.path.startsWith('next/font')) return { path: path.join(ST, 'node-empty.cjs') };
      if (/^next\/(cache|headers|server|dist\/)/.test(a.path)) return { path: path.join(ST, 'node-empty.cjs') };
      return undefined;
    });
    b.onResolve({ filter: /^(node:)?(http|https|http2|net|tls|fs|fs\/promises|path|os|stream|stream\/web|zlib|url|util|child_process|events|buffer|dns|assert|querystring|worker_threads|async_hooks|module|tty|readline|perf_hooks|vm|string_decoder|diagnostics_channel|process|timers|timers\/promises|constants|punycode)$/ }, () => ({ path: path.join(ST, 'node-empty.cjs') }));
    b.onResolve({ filter: /^crypto$/ }, () => ({ path: path.join(ST, 'node-crypto.cjs') }));
    b.onResolve({ filter: /^node:crypto$/ }, () => ({ path: path.join(ST, 'node-crypto.cjs') }));
    b.onResolve({ filter: /^(server-only|@sentry\/nextjs|@vercel\/analytics.*|@vercel\/speed-insights.*)$/ }, () => ({ path: path.join(ST, 'node-empty.cjs') }));
    b.onLoad({ filter: /\.(ts|tsx)$/ }, (a) => {
      if (!a.path.startsWith(WEB)) return undefined;
      const src = fs.readFileSync(a.path, 'utf8');
      const head = src.replace(/^(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/, '');
      if (!/^['"]use server['"]/.test(head)) return undefined;
      const names = new Set();
      for (const m of src.matchAll(/export\s+(?:async\s+)?function\s+(\w+)/g)) names.add(m[1]);
      for (const m of src.matchAll(/export\s+const\s+(\w+)/g)) names.add(m[1]);
      for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) { const k = n.trim().split(/\s+as\s+/).pop(); if (k && !k.startsWith('type ')) names.add(k); }
      stubbed.push(path.relative(WEB, a.path));
      if (/open-guest-card\.tsx?$/.test(a.path)) return { contents: "export const openGuestCard = async () => ({ ok: false, reason: '(Lab, no database: the card itself is not drawn here.)' });", loader: 'js' };
      const body = [...names].map((n) => `export const ${n} = async (...a) => { console.warn('[stub server action] ${n}'); return { ok: false, error: 'Lab: nothing is saved here.', message: 'Lab: nothing is saved here.' }; };`).join('\n');
      return { contents: body || 'export {};', loader: 'js' };
    });
  },
};
const r = await build({
  entryPoints: ['/tmp/claude-0/s/694043073977/scratchpad/tk-esb/entry.client.tsx'],
  bundle: true, external: ['/hero/*', '/placeholders/*', '/brand/*', '/images/*', '/fonts/*', '/textures/*'], outdir: OUT, format: 'esm', splitting: true, platform: 'browser', target: 'es2022',
  jsx: 'automatic', loader: { '.css': 'css', '.module.css': 'local-css', '.svg': 'file', '.png': 'file', '.woff2': 'file', '.glb': 'file', '.jpg': 'file', '.webp': 'file' },
  define: { 'process.env.NODE_ENV': '"development"', 'process.browser': 'true' },
  banner: { js: 'var process = globalThis.process || (globalThis.process = { env: { NODE_ENV: "development", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54399", NEXT_PUBLIC_SUPABASE_ANON_KEY: "dummy" } });' },
  nodePaths: [path.join(WEB, 'node_modules'), '/home/user/setnayan-platform/node_modules'],
  plugins: [plugin], logLevel: 'error', sourcemap: false, metafile: false, tsconfig: path.join(WEB, 'tsconfig.json'),
});
fs.writeFileSync(path.join(OUT, 'stubbed.txt'), stubbed.join('\n'));
console.log('built; stubbed use-server modules:', stubbed.length, r.errors.length, r.warnings.length);
