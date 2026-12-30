/**
 * RELEASE REHEARSAL — the stand-in file storage.
 *
 * The app keeps every picture, receipt and contract in Cloudflare R2. The rehearsal has no key to it and must never have
 * one, so uploads used to take the "not configured" path and no walk could prove that a file sent by one person opens on
 * the other's phone. This is a small store on this machine that speaks the few R2 (S3) calls the app makes: put, get
 * (whole or a range), head, delete, copy, list. Files live in memory and are gone when the run ends.
 *
 * ⛔ HOW IT CANNOT REACH THE REAL ONE: the account is made up (`rehearsal-local`), its key is made up, and the workflow
 * points every one of its host names at 127.0.0.1 before the app starts (and refuses to go on when one resolves outward).
 *
 * Two doors: https on 443 as `<bucket>.rehearsal-local.r2.cloudflarestorage.com` (what the app signs), and plain http on
 * STORE_PUBLIC_PORT for the public media address (`R2_PUBLIC_URL`). A signature is not checked: the real store does that.
 */
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';

const ACCOUNT_HOST = 'rehearsal-local.r2.cloudflarestorage.com';
const PUBLIC_BUCKET = 'setnayan-media';
const log = process.env.STORE_LOG ?? '';

type Stored = { body: Buffer; type: string; at: Date; disposition?: string; cache?: string; meta: Record<string, string> };
const files = new Map<string, Stored>();

const say = (line: string) => {
  if (log) fs.appendFileSync(log, `${line}\n`);
};
const xml = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?>\n${inner}`;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const etag = (b: Buffer) => `"${b.length.toString(16)}-${b.subarray(0, 8).toString('hex')}"`;

function read(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = [];
    req.on('data', (c: Buffer) => parts.push(c));
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

async function answer(req: http.IncomingMessage, res: http.ServerResponse, publicDoor: boolean): Promise<void> {
  const host = (req.headers.host ?? '').split(':')[0] ?? '';
  const url = new URL(req.url ?? '/', 'http://store');
  const method = req.method ?? 'GET';
  let bucket = PUBLIC_BUCKET;
  let key = decodeURIComponent(url.pathname.slice(1));
  if (!publicDoor) {
    if (host === ACCOUNT_HOST) [bucket = '', key = ''] = [key.split('/')[0], key.split('/').slice(1).join('/')];
    else bucket = host.slice(0, -(ACCOUNT_HOST.length + 1));
  }
  const at = `${bucket}/${key}`;
  const cors = {
    'access-control-allow-origin': req.headers.origin ?? '*',
    'access-control-allow-methods': 'GET, PUT, HEAD',
    'access-control-allow-headers': String(req.headers['access-control-request-headers'] ?? '*'),
    'access-control-expose-headers': 'etag, content-length',
  };
  const send = (status: number, headers: Record<string, string | number> = {}, body?: Buffer | string) => {
    say(`${status} ${method} ${at}`);
    res.writeHead(status, { ...cors, ...headers });
    res.end(method === 'HEAD' ? undefined : body);
  };
  const missing = () => send(404, { 'content-type': 'application/xml' }, xml(`<Error><Code>NoSuchKey</Code><Key>${esc(key)}</Key></Error>`));

  if (method === 'OPTIONS') return send(204);
  if (publicDoor && method !== 'GET' && method !== 'HEAD') return send(405);

  if (method === 'PUT') {
    const from = req.headers['x-amz-copy-source'];
    const now = new Date();
    if (typeof from === 'string') {
      const source = files.get(decodeURIComponent(from).replace(/^\//, ''));
      if (!source) return missing();
      files.set(at, { ...source, at: now });
      return send(200, { 'content-type': 'application/xml' }, xml(`<CopyObjectResult><ETag>${etag(source.body)}</ETag><LastModified>${now.toISOString()}</LastModified></CopyObjectResult>`));
    }
    const body = await read(req);
    const meta: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.headers)) if (k.startsWith('x-amz-meta-') && typeof v === 'string') meta[k] = v;
    files.set(at, {
      body, at: now, meta,
      type: String(req.headers['content-type'] ?? 'application/octet-stream'),
      disposition: req.headers['content-disposition'],
      cache: req.headers['cache-control'],
    });
    return send(200, { etag: etag(body) });
  }

  if (method === 'DELETE') {
    files.delete(at);
    return send(204);
  }
  if (method === 'POST' && url.searchParams.has('delete')) {
    const keys = [...(await read(req)).toString('utf8').matchAll(/<Key>([^<]*)<\/Key>/g)].map((m) => m[1] ?? '');
    for (const k of keys) files.delete(`${bucket}/${k}`);
    return send(200, { 'content-type': 'application/xml' }, xml('<DeleteResult></DeleteResult>'));
  }
  if (method === 'GET' && !key && !publicDoor) {
    const prefix = `${bucket}/${url.searchParams.get('prefix') ?? ''}`;
    const rows = [...files].filter(([k]) => k.startsWith(prefix));
    const list = rows.map(([k, f]) => `<Contents><Key>${esc(k.slice(bucket.length + 1))}</Key><LastModified>${f.at.toISOString()}</LastModified><Size>${f.body.length}</Size></Contents>`);
    return send(200, { 'content-type': 'application/xml' }, xml(`<ListBucketResult><Name>${bucket}</Name><KeyCount>${rows.length}</KeyCount><IsTruncated>false</IsTruncated>${list.join('')}</ListBucketResult>`));
  }
  if (method !== 'GET' && method !== 'HEAD') return send(501, {}, 'the rehearsal store does not do this');

  const file = files.get(at);
  if (!file) return missing();
  const headers: Record<string, string | number> = {
    ...file.meta,
    'content-type': url.searchParams.get('response-content-type') ?? file.type,
    'last-modified': file.at.toUTCString(),
    'accept-ranges': 'bytes',
    etag: etag(file.body),
  };
  const disposition = url.searchParams.get('response-content-disposition') ?? file.disposition;
  if (disposition) headers['content-disposition'] = disposition;
  if (file.cache) headers['cache-control'] = file.cache;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : file.body.length - 1, file.body.length - 1);
    if (start > end) return send(416, { 'content-range': `bytes */${file.body.length}` });
    const part = file.body.subarray(start, end + 1);
    return send(206, { ...headers, 'content-range': `bytes ${start}-${end}/${file.body.length}`, 'content-length': part.length }, part);
  }
  return send(200, { ...headers, 'content-length': file.body.length }, file.body);
}

const door = (publicDoor: boolean) => (req: http.IncomingMessage, res: http.ServerResponse) => {
  answer(req, res, publicDoor).catch((e: unknown) => {
    say(`500 ${req.method} ${req.url} ${String(e)}`);
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
};

const tls = { key: fs.readFileSync(process.env.STORE_KEY ?? ''), cert: fs.readFileSync(process.env.STORE_CERT ?? '') };
https.createServer(tls, door(false)).listen(Number(process.env.STORE_PORT ?? 443), '127.0.0.1');
http.createServer(door(true)).listen(Number(process.env.STORE_PUBLIC_PORT ?? 54330), '127.0.0.1');
// The names are pinned to ::1 as well. A machine without IPv6 just uses the door above.
https
  .createServer(tls, door(false))
  .on('error', (e) => say(`no IPv6 door: ${String(e)}`))
  .listen(Number(process.env.STORE_PORT ?? 443), '::1');
console.log('the rehearsal file store is up');
