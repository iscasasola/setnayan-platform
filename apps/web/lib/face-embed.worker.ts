/**
 * The Papic face pass, OFF the page's thread (live fault 14 Dec 2026, the owner's iPhone: after the FIRST photo every
 * button stopped answering for a moment). face-api.js on TF.js used to read the clean frame on the page's one thread,
 * and its first read builds the WebGL programs for the landmark and recognition nets — measured at 2–5 s of one
 * unbroken task on a 4×-throttled laptop. Here it runs in a Web Worker: the camera stays pressable while it reads.
 *
 * The SAME reader as the page (lib/face-embed.ts): the same face-api.js build and weights from the same host
 * (NEXT_PUBLIC_FACE_MODEL_URL), the same calls (`detectAllFaces(…).withFaceLandmarks().withFaceDescriptors()`) on the
 * same pixels (the clean copy decoded and drawn at its own size, as the page drew it), the same answer: one 128-d
 * descriptor per face plus the dominant face's centre. TF.js runs on WebGL in the worker (OffscreenCanvas) where the
 * browser allows it, else on its CPU backend — slower, same numbers, still off the page.
 *
 * 🔒 ON-DEVICE: the clean copy arrives here as a Blob from the same phone, is read in memory and dropped; only the
 * numbers go back to the page, which sends the vectors on exactly as before. Nothing here talks to any server except
 * to download the reader and its weights.
 */

type FaceBoxLike = { x: number; y: number; width: number; height: number };
type FaceDetection = { descriptor: Float32Array; detection: { box: FaceBoxLike } };
type FaceApiWorker = {
  env: { setEnv(env: Record<string, unknown>): void };
  tf: { setBackend(name: string): Promise<boolean>; ready(): Promise<void>; getBackend(): string };
  nets: {
    ssdMobilenetv1: { loadFromUri(url: string): Promise<void> };
    faceLandmark68Net: { loadFromUri(url: string): Promise<void> };
    faceRecognitionNet: { loadFromUri(url: string): Promise<void> };
  };
  detectAllFaces(input: OffscreenCanvas): { withFaceLandmarks(): { withFaceDescriptors(): Promise<FaceDetection[]> } };
};

/** What the page asks. `init` loads the reader once; `embed` reads one clean copy; `prime` runs it once on a blank frame. */
export type FaceWorkerRequest =
  | { kind: 'init'; id: number; scriptUrl: string; modelUrl: string }
  | { kind: 'embed'; id: number; blob: Blob }
  | { kind: 'prime'; id: number };

export type FaceWorkerReply = {
  id: number;
  ok: boolean;
  /** This worker cannot read faces at all (no OffscreenCanvas, the script or the weights did not load). */
  unsupported?: boolean;
  backend?: string;
  vectors?: number[][];
  subjectCenter?: { x: number; y: number } | null;
};

const scope = self as unknown as {
  importScripts(...urls: string[]): void;
  faceapi?: FaceApiWorker;
  fetch: typeof fetch;
  postMessage(msg: FaceWorkerReply): void;
  onmessage: ((e: MessageEvent<FaceWorkerRequest>) => void) | null;
};

let loading: Promise<FaceApiWorker | null> | null = null;

/** Can this worker draw at all? (OffscreenCanvas 2D + createImageBitmap — Safari 16.4+, every current Chrome.) */
function canDraw(): boolean {
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return false;
    return !!new OffscreenCanvas(1, 1).getContext('2d');
  } catch {
    return false;
  }
}

async function load(scriptUrl: string, modelUrl: string): Promise<FaceApiWorker | null> {
  if (!canDraw()) return null;
  scope.importScripts(scriptUrl);
  const faceapi = scope.faceapi;
  if (!faceapi) return null;
  // face-api.js knows a page and Node only; in a worker its canvas is an OffscreenCanvas.
  faceapi.env.setEnv({
    Canvas: OffscreenCanvas,
    CanvasRenderingContext2D: OffscreenCanvasRenderingContext2D,
    Image: ImageBitmap,
    ImageData,
    Video: class NoVideo {},
    createCanvasElement: () => new OffscreenCanvas(1, 1),
    createImageElement: () => {
      throw new Error('no <img> in a worker');
    },
    createVideoElement: () => {
      throw new Error('no <video> in a worker');
    },
    fetch: scope.fetch.bind(self),
    readFile: () => {
      throw new Error('no filesystem in a worker');
    },
  });
  // WebGL in the worker where the browser gives one; TF.js's CPU backend otherwise — the same numbers, slower.
  let backend = false;
  try {
    backend = await faceapi.tf.setBackend('webgl');
    if (backend) await faceapi.tf.ready();
  } catch {
    backend = false;
  }
  if (!backend) {
    await faceapi.tf.setBackend('cpu');
    await faceapi.tf.ready();
  }
  const base = modelUrl.replace(/\/+$/, '');
  await Promise.all([
    faceapi.nets.ssdMobilenetv1.loadFromUri(base),
    faceapi.nets.faceLandmark68Net.loadFromUri(base),
    faceapi.nets.faceRecognitionNet.loadFromUri(base),
  ]);
  return faceapi;
}

/** One face-api read of a canvas: one descriptor per face + the dominant (largest) face's normalised centre. */
async function read(faceapi: FaceApiWorker, canvas: OffscreenCanvas): Promise<{ vectors: number[][]; subjectCenter: { x: number; y: number } | null }> {
  const dets = await faceapi.detectAllFaces(canvas).withFaceLandmarks().withFaceDescriptors();
  if (dets.length === 0) return { vectors: [], subjectCenter: null };
  const vectors = dets.map((d) => Array.from(d.descriptor));
  const w = canvas.width || 1;
  const h = canvas.height || 1;
  let best: FaceBoxLike | null = null;
  for (const d of dets) {
    const b = d.detection.box;
    if (!best || b.width * b.height > best.width * best.height) best = b;
  }
  if (!best) return { vectors, subjectCenter: null };
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return { vectors, subjectCenter: { x: clamp((best.x + best.width / 2) / w), y: clamp((best.y + best.height / 2) / h) } };
}

scope.onmessage = (e: MessageEvent<FaceWorkerRequest>) => {
  const msg = e.data;
  void (async () => {
    try {
      if (msg.kind === 'init') {
        if (!loading) {
          const attempt = load(msg.scriptUrl, msg.modelUrl).catch(() => null);
          loading = attempt;
          // A failed load is never cached: the next ask retries it (a dropped connection at the venue).
          if (!(await attempt) && loading === attempt) loading = null;
        }
        const api = loading ? await loading : null;
        scope.postMessage({ id: msg.id, ok: !!api, unsupported: !api, backend: api?.tf.getBackend() });
        return;
      }
      const api = loading ? await loading : null;
      if (!api) {
        scope.postMessage({ id: msg.id, ok: false, unsupported: true });
        return;
      }
      if (msg.kind === 'prime') {
        // A blank frame: no face is read, nothing is kept. It builds the detector's programs before the first photo.
        const c = new OffscreenCanvas(64, 64);
        c.getContext('2d')?.fillRect(0, 0, 64, 64);
        await read(api, c);
        scope.postMessage({ id: msg.id, ok: true });
        return;
      }
      // The clean copy, decoded and drawn at its own size — exactly what the page drew before it read.
      const bmp = await createImageBitmap(msg.blob);
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      canvas.getContext('2d')?.drawImage(bmp, 0, 0);
      bmp.close();
      const out = await read(api, canvas);
      canvas.width = 0;
      canvas.height = 0;
      scope.postMessage({ id: msg.id, ok: true, vectors: out.vectors, subjectCenter: out.subjectCenter });
    } catch {
      scope.postMessage({ id: msg.id, ok: false });
    }
  })();
};
