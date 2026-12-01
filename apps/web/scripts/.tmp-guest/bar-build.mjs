import { createRequire } from 'node:module';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const WEB = process.cwd(); const out = process.argv[2];
const fromTsx = createRequire(createRequire(join(WEB, '..', '..', 'package.json')).resolve('tsx/package.json'));
const esbuild = fromTsx('esbuild');
for (const [tag, mod] of [['before', './app/[slug]/_components/zz-tmp-bar-before'], ['after', './app/[slug]/_components/site-menu-bar']]) {
  const r = esbuild.buildSync({ stdin: { contents: `
    import { createElement } from 'react'; import { createRoot } from 'react-dom/client';
    import { SiteMenuBar } from '${mod}';
    const slots = [
      { key: 'home', label: 'Home', state: 'live', href: '?tab=home' },
      { key: 'gallery', label: 'Memories', state: 'live', href: '?tab=gallery' },
      { key: 'camera', label: 'Camera', state: 'live', href: '/papic/guest?from=ana-miguel' },
      { key: 'me', label: 'Me', state: 'live', href: '?tab=me' },
    ];
    createRoot(document.getElementById('root')).render(createElement(SiteMenuBar, { slots }));`, resolveDir: WEB, loader: 'tsx' },
    bundle: true, write: false, format: 'iife', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
    alias: { 'next/navigation': './scripts/.tmp-guest/nav-shim.ts', '@': '.' }, tsconfig: 'tsconfig.json' });
  writeFileSync(join(out, `bar-${tag}.js`), r.outputFiles[0].text);
  for (const th of ['light', 'dark']) writeFileSync(join(out, `bar-${tag}-${th}.html`), `<!doctype html><html${th==='dark'?' class="dark"':''}><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="fixture.css"></head><body class="bg-cream text-ink" style="min-height:300px"><div class="sn-editorial"><div id="root"></div></div><script src="bar-${tag}.js"></script></body></html>`);
}
