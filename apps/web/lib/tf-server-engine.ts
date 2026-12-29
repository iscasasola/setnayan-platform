/**
 * tf-server-engine.ts — THE ONE PLACE the server picks the engine its picture models run on.
 *
 * The safety screen (lib/nsfw-screen.ts), the face blur (lib/face-blur.ts) and the face embedder
 * (lib/face-embed-server.ts) share ONE `@tensorflow/tfjs`, and its engine is a single global setting. While the first two
 * each set `cpu`, whichever model loaded last decided the speed of all of them.
 *
 * WASM first: a `.wasm` file, not a native build, already shipped and traced (next.config.ts). Measured 2026-12-29 on an
 * Apple M1 Pro, one picture: the safety screen 1,434 ms on `cpu` and 45 ms on `wasm`, scores equal to 0.000003. Either
 * way the picture is worked out ON the request's own thread, so those milliseconds are also how long nobody else on that
 * instance is served. If WASM cannot start, `cpu` is used: slower, same answers.
 *
 * Call it before EVERY use, not once at load: another model may have moved the setting since.
 */
type Tf = typeof import('@tensorflow/tfjs');
export type ServerEngine = 'wasm' | 'cpu';

let choice: Promise<ServerEngine> | null = null;

async function choose(tf: Tf): Promise<ServerEngine> {
  try {
    await import('@tensorflow/tfjs-backend-wasm'); // registers itself on the shared tfjs
    if (await tf.setBackend('wasm')) return 'wasm';
    console.warn('[tf-server-engine] wasm did not start; using cpu');
  } catch (err) {
    console.warn('[tf-server-engine] wasm did not load; using cpu:', err instanceof Error ? err.message : String(err));
  }
  return 'cpu';
}

/** The shared tfjs, on the server's engine. */
export async function tfOnServerEngine(): Promise<{ tf: Tf; engine: ServerEngine }> {
  const tf = await import('@tensorflow/tfjs');
  choice ??= choose(tf);
  const engine = await choice;
  if (tf.getBackend() !== engine) await tf.setBackend(engine);
  await tf.ready();
  return { tf, engine };
}

/** WASM failed while working: this instance stays on `cpu` from here on. */
export function leaveWasm(): void {
  choice = Promise.resolve('cpu');
}
