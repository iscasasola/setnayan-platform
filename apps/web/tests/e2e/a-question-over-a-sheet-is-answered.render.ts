/**
 * Renderer for `a-question-over-a-sheet-is-answered.spec.ts` — prints the REAL pop-ups (`RiseScreen`, `Sheet`,
 * `useConfirm`) bundled for the browser with esbuild, as `window.__ask(layers)`:
 *   0 = a form that asks before it is sent · 1 = a question on a plain page · 2 = asked from a sheet · 3 = asked from a sheet on a page that rose over another.
 * The question stands on the page before the sheet opens, as it does on every screen that calls `useConfirm`.
 * Run by the spec in a `tsx` child process (Playwright's transform cannot bundle the app's JSX).
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';

const WEB = join(__dirname, '..', '..');

async function main() {
  const fromTsx = createRequire(createRequire(join(WEB, '..', '..', 'package.json')).resolve('tsx/package.json'));
  const esbuild = fromTsx('esbuild') as { buildSync: (o: Record<string, unknown>) => { outputFiles: { text: string }[] } };
  const out = esbuild.buildSync({
    stdin: {
      contents: `
        import { useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import { RiseScreen } from './app/_components/rise/rise-screen';
        import { Sheet } from './app/_components/sheet';
        import { useConfirm } from './app/_components/confirm-dialog';
        import { ConfirmForm } from './app/_components/confirm-form';
        function Part({ inSheet }) {
          const { confirm, dialog } = useConfirm();
          const [open, setOpen] = useState(false);
          const ask = async () => {
            window.__asked += 1;
            if (await confirm({ title: 'Record it?', body: 'No money moves.', confirmLabel: 'Yes, record' })) window.__sent += 1;
          };
          const button = <button type="button" id="ask" onClick={ask}>Ask</button>;
          return (
            <section>
              {dialog}
              {inSheet ? (
                <>
                  <button type="button" id="open-sheet" onClick={() => setOpen(true)}>Open the sheet</button>
                  <Sheet open={open} onClose={() => setOpen(false)} title="The sheet"><div id="sheet">{button}</div></Sheet>
                </>
              ) : button}
            </section>
          );
        }
        function Page({ layers }) {
          const [up, setUp] = useState(false);
          if (layers === 0) {
            return (
              <ConfirmForm action={async () => { window.__sent += 1; }} title="Record it?" message="No money moves." confirmLabel="Yes, record">
                <button type="submit" id="ask">Ask</button>
              </ConfirmForm>
            );
          }
          if (layers < 3) return <Part inSheet={layers === 2} />;
          return (
            <>
              <button type="button" id="open-page" onClick={() => setUp(true)}>Open the page</button>
              {up ? <RiseScreen title="The page" onClose={() => setUp(false)}><div id="risen"><Part inSheet /></div></RiseScreen> : null}
            </>
          );
        }
        window.__asked = 0;
        window.__sent = 0;
        window.__ask = (layers) => createRoot(document.getElementById('app')).render(<Page layers={layers} />);`,
      resolveDir: WEB,
      loader: 'tsx',
    },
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
