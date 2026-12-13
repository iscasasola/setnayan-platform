import { test, expect, chromium, type Browser, type Page } from '@playwright/test';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

import { guestHubSavePaths, offlineCopiesUntil } from '../../lib/offline-copies';
import { GUEST_QR_ROUTE, PASS_CARD_ROUTE, passRouteForEvent } from '../../lib/pass-card';

/**
 * 📶 THE DAY'S TICKET AND MEMORIES WORK WITH NO SIGNAL — the REAL `public/sw.js`, in a real Chromium, measured.
 *
 * The walk of the Event Hub (8 Dec 2026, row 21) could not see offline on a real event (none was inside the saving
 * window), and found in the code that the ticket picture, the Gallery and the 3D walk were not kept. This spec serves
 * the real worker from a small stand-in origin (the guest pages are stand-ins speaking the shipped protocol — the
 * `OFFLINE_VIEWER` script every guest page carries and the `OFFLINE_SAVE` the hub mark posts, held to the real pages by
 * `app/sw-offline-copies.test.ts`), warms the guest's hub with signal, then CUTS THE NETWORK (the server drops every
 * connection, and the browser is set offline) and opens:
 *   · Me — from the saved copy, and its ticket `<img>` drawn from the kept picture (the guest's own, by its size);
 *   · the Gallery's shell, and the 3D walk opened by its tokened link (`/venue?t=…`);
 * then proves the two leak rules in the browser: a page the worker cannot vouch for gets no ticket, and another guest
 * on the phone erases it.
 *
 * Needs no app server and no sign-in: it runs in CI's e2e job like every spec here. A production-like host name is
 * mapped to 127.0.0.1 (the worker passes everything through on a development host), and that plain-http origin is
 * treated as secure so a service worker may register on it.
 */
const WEB = join(__dirname, '..', '..');
const SW = readFileSync(process.env.SW_OFFLINE_FROM || join(WEB, 'public', 'sw.js'), 'utf8');
const HOST = 'hub.setnayan-offline.example';
const SLUG = 'ana-ben';
const BASE = `/${SLUG}`;
const EVENT_ID = '0e0e0e0e-0000-4000-8000-000000000001';
const VIEWERS = { ana: 'g-0e0e0e0e-0000-4000-8000-0000000000aa', ben: 'g-0e0e0e0e-0000-4000-8000-0000000000bb' } as const;
type Who = keyof typeof VIEWERS;
const TICKET = passRouteForEvent(PASS_CARD_ROUTE, EVENT_ID);
const CODE = passRouteForEvent(GUEST_QR_ROUTE, EVENT_ID);
/** Each guest's ticket is a different size, so the picture on screen says whose it is. */
const TICKET_SIZE: Record<Who, [number, number]> = { ana: [30, 40], ben: [50, 50] };

/** A real PNG of one colour — what the ticket route answers (the real one is 1080 × 1440). */
function png(w: number, h: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Buffer) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([200, 160, 90], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const who = (req: IncomingMessage): Who | null => {
  const m = /(?:^|;\s*)guest=(ana|ben)/.exec(req.headers.cookie ?? '');
  return m ? (m[1] as Who) : null;
};

/** The stand-in guest page: the seal, the shipped `OFFLINE_VIEWER` line, and what each page draws. */
function page(address: string, viewer: Who | null): string {
  const seal = viewer ? `<div data-hub-saved="" data-sn-copy-viewer="${VIEWERS[viewer]}" hidden></div>` : '';
  const tell = viewer
    ? `<script>try{var c=navigator.serviceWorker&&navigator.serviceWorker.controller;if(c)c.postMessage({type:"OFFLINE_VIEWER",viewer:${JSON.stringify(VIEWERS[viewer])}})}catch(e){}</script>`
    : '';
  const body =
    address === `${BASE}?tab=me`
      ? `<h1>Me</h1><img id="ticket" src="${TICKET}" alt="Your ticket"><a href="${CODE}" download>Save my code</a>`
      : address === `${BASE}?tab=gallery`
        ? '<h1>Gallery</h1><p id="gallery-shell">The day’s photos</p>'
        : address === `${BASE}/venue`
          ? '<h1 id="venue">Explore the venue</h1>'
          : address === `${BASE}/find-seat`
            ? '<h1 id="find-seat">Find your seat</h1>'
            : `<h1>${address}</h1>`;
  return `<!doctype html><html><head><title>${address}</title></head><body data-address="${address}">${seal}${tell}${body}</body></html>`;
}

class StandIn {
  server: Server;
  down = false;
  /** Lie-fi: the connection is accepted and nothing ever comes back (the browser still says it is online). */
  hang = false;
  sockets = new Set<Socket>();
  constructor() {
    this.server = createServer((req, res) => this.answer(req, res));
    this.server.on('connection', (s) => {
      this.sockets.add(s);
      s.on('close', () => this.sockets.delete(s));
    });
  }
  answer(req: IncomingMessage, res: ServerResponse) {
    if (this.down) {
      req.socket.destroy();
      return;
    }
    if (this.hang) return; // never answered
    const url = new URL(req.url ?? '/', `http://${HOST}`);
    const address = url.pathname + url.search;
    const send = (status: number, type: string, body: string | Buffer, extra: Record<string, string> = {}) => {
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
      res.end(body);
    };
    if (url.pathname === '/sw.js') return send(200, 'application/javascript', SW);
    if (url.pathname === '/offline.html') return send(200, 'text/html', '<!doctype html><title>Offline</title><h1 id="offline">You’re offline</h1>');
    if (url.pathname === '/manifest.json') return send(200, 'application/json', '{"name":"Setnayan"}');
    if (url.pathname.endsWith('.svg')) return send(200, 'image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    const viewer = who(req);
    if (url.pathname === PASS_CARD_ROUTE || url.pathname === GUEST_QR_ROUTE) {
      if (!viewer) return send(401, 'text/plain', 'Open your invitation link first.');
      const [w, h] = TICKET_SIZE[viewer];
      return send(200, 'image/png', png(w, h), { 'Cache-Control': 'private, no-cache' });
    }
    if (address === `${BASE}/announcement`) return send(200, 'application/json', '{"body":null}');
    // A page that is nobody's saved copy and never tells the worker who it is (a stranger's page left open).
    if (url.pathname === '/elsewhere') return send(200, 'text/html', '<!doctype html><title>elsewhere</title><h1>Elsewhere</h1>');
    if (url.pathname === `${BASE}/start`) {
      // The stand-in for opening a personal link: who this browser is.
      return send(200, 'text/html', `<!doctype html><title>start</title>${page(address, viewer)}`);
    }
    return send(200, 'text/html; charset=utf-8', page(address, viewer));
  }
  async listen(): Promise<number> {
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    return (this.server.address() as AddressInfo).port;
  }
  cut() {
    this.down = true;
    for (const s of this.sockets) s.destroy();
  }
}

let standIn: StandIn;
let browser: Browser;
let origin: string;

test.beforeAll(async () => {
  standIn = new StandIn();
  const port = await standIn.listen();
  origin = `http://${HOST}:${port}`;
  browser = await chromium.launch({
    // CI installs the pinned Chromium; a machine with another one names it (`E2E_CHROMIUM_PATH`).
    // The full Chromium (`channel: 'chromium'`, its new headless mode), never the default headless SHELL: the shell
    // ignores `--unsafely-treat-insecure-origin-as-secure`, so `navigator.serviceWorker` is undefined there and the
    // worker can never register (measured 9 Dec 2026: both tests fail on the shell, pass on full Chromium).
    ...(process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : { channel: 'chromium' }),
    args: [`--host-resolver-rules=MAP ${HOST} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${origin}`, '--no-proxy-server'],
  });
});

test.afterAll(async () => {
  await browser?.close();
  await new Promise((r) => standIn?.server.close(r));
});

/** Registers the real worker and waits until it controls the page. */
async function controlled(p: Page) {
  await p.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  if (!(await p.evaluate(() => Boolean(navigator.serviceWorker.controller)))) await p.reload();
  await expect.poll(() => p.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

/** What the hub mark asks for (`useOfflineCopy` → `OFFLINE_SAVE`), from the page, with its answer. */
async function saveHub(p: Page, viewer: string) {
  const paths = guestHubSavePaths(BASE, ['live', 'home', 'details', 'gallery']);
  const today = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10); // Philippine date
  const until = offlineCopiesUntil(today);
  return p.evaluate(
    ({ viewer, paths, until, eventId }) =>
      new Promise<{ ok: boolean; failed: string[] }>((resolve) => {
        const ch = new MessageChannel();
        ch.port1.onmessage = (e) => resolve(e.data);
        navigator.serviceWorker.controller!.postMessage({ type: 'OFFLINE_SAVE', viewer, eventId, until, paths, force: true }, [ch.port2]);
      }),
    { viewer, paths, until, eventId: SLUG },
  );
}

const ticketSize = (p: Page) =>
  p.evaluate(async () => {
    const img = document.getElementById('ticket') as HTMLImageElement | null;
    if (!img) return null;
    if (!img.complete) await new Promise((r) => { img.onload = img.onerror = r; });
    return [img.naturalWidth, img.naturalHeight];
  });

test('no signal at the door: the saved Me shows the guest’s own ticket; the Gallery’s shell and the 3D walk open', async () => {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: 'guest', value: 'ana', url: origin }]);
  const p = await context.newPage();
  await p.goto(`${origin}${BASE}?tab=me`);
  await controlled(p);
  const saved = await saveHub(p, VIEWERS.ana);
  expect(saved, JSON.stringify(saved)).toMatchObject({ ok: true, failed: [] });
  await p.goto(`${origin}${BASE}?tab=me`); // a warm load with signal
  expect(await ticketSize(p)).toEqual(TICKET_SIZE.ana);

  // ✂ No signal: the server drops every connection, and the browser says it is offline.
  standIn.cut();
  await context.setOffline(true);

  await p.goto(`${origin}${BASE}?tab=me`);
  expect(await p.evaluate(() => document.documentElement.dataset.snSavedCopy), 'Me did not open from the saved copy').toBeTruthy();
  expect(await ticketSize(p), 'the saved Me did not draw the guest’s own ticket').toEqual(TICKET_SIZE.ana);
  // "Save my code" works with no signal too: the code's picture is the kept one.
  const code = await p.evaluate(async (a) => {
    const r = await fetch(a);
    return { status: r.status, type: r.headers.get('Content-Type'), bytes: (await r.arrayBuffer()).byteLength };
  }, CODE);
  expect(code.status).toBe(200);
  expect(code.type).toBe('image/png');
  expect(code.bytes).toBeGreaterThan(0);
  await p.screenshot({ path: test.info().outputPath('offline-me-375.png') });

  await p.goto(`${origin}${BASE}?tab=gallery`);
  await expect(p.locator('#gallery-shell')).toBeVisible();
  await p.goto(`${origin}${BASE}/venue?t=tok-ana-0123456789`);
  await expect(p.locator('#venue')).toHaveText('Explore the venue');
  // Find my seat opens from the saved copy too.
  await p.goto(`${origin}${BASE}/find-seat`);
  await expect(p.locator('#find-seat')).toHaveText('Find your seat');
  expect(await p.evaluate(() => document.documentElement.dataset.snSavedCopy), 'find-seat did not open from the saved copy').toBeTruthy();

  // 🔒 A page the worker cannot vouch for (opened online, never said who it is) gets no ticket with no signal.
  standIn.down = false;
  await context.setOffline(false);
  await p.goto(`${origin}/elsewhere`);
  standIn.cut();
  await context.setOffline(true);
  const stranger = await p.evaluate(async (a) => {
    try {
      const r = await fetch(a);
      return r.status;
    } catch {
      return 'failed';
    }
  }, TICKET);
  expect(stranger, 'a page the worker cannot vouch for got the kept ticket').toBe('failed');
  await context.close();
});

test('another guest on the same phone erases the first guest’s ticket — it never opens for them', async () => {
  standIn.down = false;
  const context = await browser.newContext();
  await context.addCookies([{ name: 'guest', value: 'ana', url: origin }]);
  const p = await context.newPage();
  await p.goto(`${origin}${BASE}?tab=me`);
  await controlled(p);
  expect(await saveHub(p, VIEWERS.ana)).toMatchObject({ ok: true });
  const keptNow = () =>
    p.evaluate(async () => {
      if (!(await caches.has('setnayan-offline-pages-v1'))) return [];
      return (await (await caches.open('setnayan-offline-pages-v1')).keys()).map((r) => new URL(r.url).pathname + new URL(r.url).search);
    });
  expect(await keptNow(), 'Ana’s ticket was never kept — this test proves nothing').toContainEqual(expect.stringContaining('/pass/'));
  // Ben opens his own invitation on Ana's phone: his page tells the worker who is here now.
  await context.addCookies([{ name: 'guest', value: 'ben', url: origin }]);
  await p.goto(`${origin}${BASE}/start`);
  // What the phone keeps now (read straight from Cache Storage, as the hub mark does): none of Ana's.
  await expect.poll(keptNow).not.toContainEqual(expect.stringContaining('/pass/'));
  standIn.cut();
  await context.setOffline(true);
  const opened = await p.goto(`${origin}${BASE}?tab=me`).then(
    async () => (await p.evaluate(() => document.documentElement.dataset.snSavedCopy ?? null)),
    () => null, // the browser's own "no internet" page: nothing was opened from a copy
  );
  expect(opened, 'Ana’s saved Me opened after Ben took the phone').toBeNull();
  await context.close();
});

test('lie-fi at the venue: "connected" but nothing comes back — the saved Me and Find my seat still open', async () => {
  test.setTimeout(60_000);
  standIn.down = false;
  standIn.hang = false;
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: 'guest', value: 'ana', url: origin }]);
  const p = await context.newPage();
  await p.goto(`${origin}${BASE}?tab=me`);
  await controlled(p);
  expect(await saveHub(p, VIEWERS.ana)).toMatchObject({ ok: true, failed: [] });

  // 📶 The browser still says online; the server takes every request and never answers.
  standIn.hang = true;
  for (const [address, sel] of [
    [`${BASE}?tab=me`, '#ticket'],
    [`${BASE}/find-seat`, '#find-seat'],
  ] as const) {
    const t0 = Date.now();
    await p.goto(`${origin}${address}`, { timeout: 20_000, waitUntil: "domcontentloaded" });
    const took = Date.now() - t0;
    await expect(p.locator(sel)).toBeAttached();
    expect(await p.evaluate(() => document.documentElement.dataset.snSavedCopy), `${address} did not open from the saved copy`).toBeTruthy();
    // The worker's wait (6 s) plus a margin — never the browser's own minute-long wait.
    expect(took, `${address} took ${took} ms on lie-fi`).toBeLessThan(12_000);
    // Me's ticket picture: the kept one, the guest's own, after the same short wait.
    if (sel === '#ticket') expect(await ticketSize(p), 'the ticket did not draw on lie-fi').toEqual(TICKET_SIZE.ana);
  }
  // A page this viewer never kept is not answered from anything: it keeps waiting on the network, as before.
  const unkept = await p.goto(`${origin}/elsewhere`, { timeout: 8_000 }).then(
    () => 'opened',
    () => 'waited',
  );
  expect(unkept).toBe('waited');
  standIn.hang = false;
  await context.close();
});

test('slow 3G with signal: the network’s fresh page wins, never the saved copy', async () => {
  test.setTimeout(60_000);
  standIn.down = false;
  standIn.hang = false;
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  await context.addCookies([{ name: 'guest', value: 'ana', url: origin }]);
  const p = await context.newPage();
  await p.goto(`${origin}${BASE}?tab=me`);
  await controlled(p);
  expect(await saveHub(p, VIEWERS.ana)).toMatchObject({ ok: true });
  // Chrome DevTools' "Slow 3G": 400 ms latency, ~50 KB/s each way.
  const cdp = await context.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: (500 * 1024) / 8,
    uploadThroughput: (500 * 1024) / 8,
  });
  await p.goto(`${origin}${BASE}/find-seat`);
  await expect(p.locator('#find-seat')).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.dataset.snSavedCopy ?? null), 'a slow but working network served the copy').toBeNull();
  await context.close();
});
