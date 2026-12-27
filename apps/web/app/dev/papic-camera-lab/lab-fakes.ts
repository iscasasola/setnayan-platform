'use client';

/**
 * 🧪 `&fake=1` — the lab answers for the camera and the server, so every state of the approved camera
 * (`papic_challenges_fun_2026-12-05_fable.html` v10) can be walked and photographed in any browser, with no device
 * camera and no network. DEV-ONLY (this folder 404s in production; `the-lab-never-ships.test.ts`).
 *
 *   · the camera is a drawn, moving stream (a canvas), front or back; the back lens reports zoom from 0.5 and a torch
 *     (`&lens=plain` reports nothing, like an iPhone); `&cam=real` keeps the device's own camera (filming on a phone,
 *     served over https so the camera is allowed) while the server stays faked;
 *   · /api/papic/guest-missions answers the prototype's ten challenges (`&paused=1` — the host paused them);
 *   · completing, sharing and tagging answer OK;
 *   · the upload lane: `&up=ok` (default) lands every shot · `hang` keeps it sending · `off` cuts the signal ·
 *     `memory` is a private window (the phone keeps nothing) · `bad` the event refuses it · `lost` the phone's copy is
 *     gone before it was sent ("Couldn't save 1") · `fail` the server faults every time (the stuck words, Try again).
 *
 * Installed once, at module load, before the camera mounts (a child's effects run before its parent's).
 */

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
const ON = q?.get('fake') === '1';
const UP = q?.get('up') ?? 'ok';
const PAUSED = q?.get('paused') === '1';
const REAL_CAM = q?.get('cam') === 'real';

const row = (
  n: number,
  mission_type: string,
  capture_kind: 'photo' | 'clip',
  extra: { title?: string; prompt?: string; vendor_name?: string; clip_seconds?: number; completed?: boolean; consent_shared?: boolean },
) => ({
  mission_id: `lab-m${n}`,
  mission_type,
  prompt: extra.prompt ?? '',
  vendor_id: extra.vendor_name ? `lab-v${n}` : null,
  vendor_name: extra.vendor_name ?? null,
  target_guest_id: null,
  target_role: null,
  completed: extra.completed === true,
  consent_shared: extra.consent_shared === true,
  source: extra.vendor_name ? 'vendor' : 'setnayan',
  capture_kind,
  library_id: null,
  board_slot: n,
  title: extra.title ?? null,
  clip_seconds: capture_kind === 'clip' ? (extra.clip_seconds ?? 10) : null,
});

/** The prototype's ten (its `M` fixture), in its order. */
const MISSIONS = [
  row(1, 'prompt', 'clip', { title: 'Bust your best move', prompt: 'Your best move, on the floor, no warning.' }),
  row(2, 'video_greeting', 'clip', { title: 'Message for the couple', prompt: 'Ten seconds to camera: your message for the couple.' }),
  row(3, 'vendor_booth', 'photo', { vendor_name: 'Seda Vertis North', completed: true, consent_shared: true }),
  row(4, 'vendor_booth', 'photo', { vendor_name: 'Santuario de San Vicente de Paul Parish & Shrine of the Poor' }),
  row(5, 'toast_or_dance', 'clip', { title: 'Dance with the newlyweds', prompt: 'Sneak onto the floor and dance with the bride or groom. Now. Go.' }),
  row(6, 'video_greeting', 'clip', { title: 'Tell your couple story', prompt: 'Share a story about your most memorable experience with the couple. Ten seconds.' }),
  row(7, 'video_greeting', 'clip', { title: 'One wish, five seconds', prompt: 'Five seconds to camera: your wish for them.', clip_seconds: 5 }),
  row(8, 'prompt', 'photo', { title: 'Catch the kiss', prompt: 'Catch the newlyweds mid-kiss.', completed: true }),
  row(9, 'prompt', 'photo', { title: 'Whole table, one frame', prompt: 'Get your whole table in one frame. Nobody hides.', completed: true }),
  row(10, 'prompt', 'photo', { title: 'Hunt the loudest laugh', prompt: 'Find the loudest laugh in the room and catch it.' }),
];

function drawnStream(): MediaStream {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 1280;
  const g = c.getContext('2d')!;
  const dots = Array.from({ length: 18 }, (_, i) => ({ x: (i * 397) % 720, y: (i * 613) % 900, r: 30 + ((i * 37) % 70), p: i }));
  const draw = (t: number) => {
    const bg = g.createLinearGradient(0, 0, 0, 1280);
    bg.addColorStop(0, '#3a2418');
    bg.addColorStop(0.55, '#8a5a3c');
    bg.addColorStop(1, '#2a1c16');
    g.fillStyle = bg;
    g.fillRect(0, 0, 720, 1280);
    for (const d of dots) {
      g.beginPath();
      g.fillStyle = `rgba(255, 214, 150, ${0.18 + 0.12 * Math.sin(t / 900 + d.p)})`;
      g.arc(d.x + 20 * Math.sin(t / 1400 + d.p), d.y, d.r, 0, Math.PI * 2);
      g.fill();
    }
    // Two figures at a table — enough of a picture to read as a party.
    g.fillStyle = '#1d1410';
    for (const [x, s] of [
      [250, 1],
      [470, 0.92],
    ] as const) {
      g.beginPath();
      g.arc(x, 700 - 40 * s, 70 * s, 0, Math.PI * 2);
      g.fill();
      g.fillRect(x - 110 * s, 780 - 40 * s, 220 * s, 420);
    }
    g.fillStyle = '#e9dcc8';
    g.fillRect(0, 1040, 720, 240);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
  const stream = c.captureStream(30);
  // An Android-like rear lens: zoom from 0.5 (so .5 · 1 · 2 are offered), a torch (so Flash is drawn) and single-shot
  // focus and exposure (so a tap draws the focus square). The selfie camera reports none, as a phone's does.
  // `&lens=plain` draws a camera that reports nothing (an iPhone: no zoom, no torch, no focus control).
  const track = stream.getVideoTracks()[0];
  if (track && q?.get('lens') !== 'plain') {
    const rear = !/user/.test(String(lastFacing));
    track.getCapabilities = () =>
      (rear
        ? {
            torch: true,
            zoom: { min: 0.5, max: 5, step: 0.1 },
            focusMode: ['manual', 'single-shot', 'continuous'],
            exposureMode: ['manual', 'continuous'],
          }
        : {}) as unknown as MediaTrackCapabilities;
    track.applyConstraints = async () => {};
  }
  return stream;
}

let lastFacing: unknown = 'environment';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let captureN = 0;

function installDrawnCamera(md: MediaDevices) {
  Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true });
  md.getUserMedia = async (c?: MediaStreamConstraints) => {
    const v = c?.video;
    lastFacing = typeof v === 'object' && v ? JSON.stringify(v.facingMode ?? v.deviceId ?? 'environment') : 'environment';
    return drawnStream();
  };
  md.enumerateDevices = async () =>
    [
      { deviceId: 'lab-back', kind: 'videoinput', label: 'Back Camera', groupId: 'lab' },
      { deviceId: 'lab-front', kind: 'videoinput', label: 'Front Camera', groupId: 'lab' },
    ] as MediaDeviceInfo[];
}

function install() {
  if (!ON || (window as unknown as { __labFakes?: boolean }).__labFakes) return;
  (window as unknown as { __labFakes?: boolean }).__labFakes = true;

  const md = navigator.mediaDevices ?? ({} as MediaDevices);
  if (!REAL_CAM) installDrawnCamera(md);

  if (UP === 'memory') Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
  if (UP === 'off') Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true });
  // `lost`: the phone's stored copy is gone before it was sent (cleared site data) — the uploader's real "Couldn't save
  // N" refusal. Every IndexedDB read answers without the stored bytes; nothing else changes.
  if (UP === 'lost') {
    const strip = <T extends { getAll: (...a: never[]) => IDBRequest }>(proto: T) => {
      const getAll = proto.getAll;
      proto.getAll = function (this: T, ...a: never[]) {
        const req = getAll.apply(this, a);
        const real = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result')!.get!;
        Object.defineProperty(req, 'result', {
          get() {
            const items = real.call(req) as Array<{ payload?: { blob?: unknown; buffer?: unknown } }> | undefined;
            return items?.filter((i) => !(i?.payload?.blob instanceof Blob) && !(i?.payload?.buffer instanceof ArrayBuffer));
          },
        });
        return req;
      } as T['getAll'];
    };
    strip(IDBObjectStore.prototype as unknown as { getAll: (...a: never[]) => IDBRequest });
    strip(IDBIndex.prototype as unknown as { getAll: (...a: never[]) => IDBRequest });
  }

  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const path = url.startsWith('http') ? new URL(url).pathname : url.split('?')[0]!;
    if (path === '/api/papic/guest-missions') return json({ missions: MISSIONS, paused: PAUSED });
    if (path === '/api/papic/guest-complete-mission' || path === '/api/papic/guest-mission-consent') return json({ ok: true });
    // 📸 The host's current look (lib/papic-live-look.ts). `?look=` sets the answer, and `window.__labLook` changes it
    // mid-session (the walk's "host changed the look"); `?look=fail` answers 500 (a failed read keeps the last look).
    if (path === '/api/papic/event-look') {
      const look = (window as unknown as { __labLook?: string }).__labLook ?? q?.get('look') ?? 'ORIG';
      // 🔁 A shut camera asks too: `window.__labAgain` is the server's answer (lib/papic-camera-again.ts).
      const camera = (window as unknown as { __labAgain?: unknown }).__labAgain ?? { again: false };
      return look === 'fail' ? json({ error: 'unreadable' }, 500) : json({ style: look, camera });
    }
    if (path === '/api/papic/guest-share-choice') {
      const b = JSON.parse(String(init?.body ?? '{}')) as { share?: boolean };
      return json({ ok: true, share: b.share === true, takenDown: b.share ? 0 : 2 });
    }
    if (path === '/api/papic/guest-tag') return json({ ok: true, tagged: 1, names: ['Ana Reyes'] });
    // The fake storage PUT goes to a reserved, never-resolving host (RFC 2606 `.invalid`) — not a path, so the Ugat
    // map never reads it as a page.
    if (url.startsWith('https://lab.invalid/')) {
      if (UP === 'hang') return new Promise<Response>(() => {});
      return new Response(null, { status: 200 });
    }
    if (path === '/api/papic/guest-capture' || path === '/api/papic/seat-capture') {
      if (UP === 'off') throw new TypeError('Failed to fetch');
      if (UP === 'hang') return new Promise<Response>(() => {});
      if (UP === 'bad') return json({ error: 'guest_capture_closed' }, 403);
      if (UP === 'fail') return json({ error: 'lab_fault' }, 500);
      const body = JSON.parse(String(init?.body ?? '{}')) as { op?: string };
      if (body.op === 'sign') return json({ uploadUrl: 'https://lab.invalid/put' });
      if (body.op === 'record') return json({ captureId: `lab-capture-${++captureN}`, wantFull: false });
      return json({ ok: true });
    }
    return real(input, init);
  };
}

if (typeof window !== 'undefined') install();

export const LAB_FAKES_ON = ON;
