/**
 * Renderer for `a-chat-stands-on-its-risen-screen.spec.ts` — prints the REAL risen page (`PanelFrame` → `RiseRoute` →
 * `RiseScreen`) bundled for the browser with esbuild, as `window.__open(late)`: a page whose content is a full-screen
 * layer of its own, the way a picked supplier's chat is (`picked-shell.tsx`: <body>, the pop layer, the house modal
 * contract). `late` false = the page was loaded ahead and comes in the same go as its screen; true = it comes after.
 * Only the router is a stand-in. Run by the spec in a `tsx` child process (Playwright's transform cannot bundle the JSX).
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

const WEB = join(__dirname, '..', '..');

async function main() {
  const fromTsx = createRequire(createRequire(join(WEB, '..', '..', 'package.json')).resolve('tsx/package.json'));
  const esbuild = fromTsx('esbuild') as { build: (o: Record<string, unknown>) => Promise<{ outputFiles: { text: string }[] }> };
  const out = await esbuild.build({
    stdin: {
      contents: `
        import { Suspense, startTransition, use, useRef, useState } from 'react';
        import { createPortal } from 'react-dom';
        import { createRoot } from 'react-dom/client';
        import { PanelFrame } from './app/_components/panels/panel-frame';
        import { useModalA11y } from './lib/use-modal-a11y';
        import { usePortalHost } from './lib/use-portal-host';
        function Chat() {
          const host = usePortalHost();
          const ref = useRef(null);
          const [up, setUp] = useState(true);
          useModalA11y({ open: up && Boolean(host), onClose: () => setUp(false), containerRef: ref, lockScroll: false, back: false });
          if (!up) return null;
          const chat = (
            <div ref={ref} role="dialog" aria-modal="true" id="chat" className="fixed inset-0 z-sn-pop">
              <button type="button" id="more">More</button>
            </div>
          );
          return host ? createPortal(chat, host) : chat;
        }
        function Waits({ on }) { use(on); return <Chat />; }
        function Tab() {
          const [late, setLate] = useState(null);
          window.__open = (isLate) => {
            const on = isLate ? new Promise((done) => setTimeout(done, 400)) : null;
            startTransition(() => setLate({ on }));
          };
          return (
            <>
              <button type="button" id="row">The row</button>
              {late ? (
                <PanelFrame kind="rise" title="Supplier" data="event-panel-test" column="">
                  <Suspense fallback={<p>Loading</p>}>{late.on ? <Waits on={late.on} /> : <Chat />}</Suspense>
                </PanelFrame>
              ) : null}
            </>
          );
        }
        createRoot(document.getElementById('app')).render(<Tab />);`,
      resolveDir: WEB,
      loader: 'tsx',
    },
    plugins: [
      {
        name: 'the-router',
        setup(b: { onResolve: (o: object, f: () => object) => void; onLoad: (o: object, f: () => object) => void }) {
          b.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'router', namespace: 'stand-in' }));
          b.onLoad({ filter: /.*/, namespace: 'stand-in' }, () => ({
            contents: `
              const router = { back: () => { window.__left = (window.__left || 0) + 1; }, replace() {}, push() {} };
              export const useRouter = () => router;
              export const usePathname = () => '/page';
              export const useSearchParams = () => new URLSearchParams();`,
            loader: 'js',
          }));
        },
      },
    ],
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
    logLevel: 'silent',
  });
  process.stdout.write(JSON.stringify({ engine: out.outputFiles[0]!.text }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
