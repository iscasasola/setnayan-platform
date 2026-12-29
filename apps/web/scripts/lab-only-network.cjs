/**
 * lab-only-network.cjs — A LAB SERVER THAT CANNOT REACH ANYTHING OUTSIDE THIS COMPUTER.
 *
 * Loaded before the app (`NODE_OPTIONS='--require "<abs>/scripts/lab-only-network.cjs"'`) by the rush test
 * (`scripts/load-test-rsvp-papic.mjs`). ⛔ The live database, storage and email are out of reach by construction, whatever
 * the environment says:
 *   · every outgoing connection to a host that is not this computer is refused;
 *   · the ONE exception is redirected, not allowed: R2 (`<account>.r2.cloudflarestorage.com`, an address lib/r2.ts builds
 *     itself) goes to the stand-in's own object store, `LAB_STUB/__r2/…` (scripts/event-day-lab-stub.mjs --rush 1).
 */
'use strict';
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');

const STUB = new URL(process.env.LAB_STUB || 'http://127.0.0.1:54321');
const LOCAL = new Set(['localhost', '127.0.0.1', '::1', '::', '0.0.0.0', '']);
if (!LOCAL.has(STUB.hostname)) throw new Error('lab-only-network: LAB_STUB must be on this computer');
const isR2 = (host) => /(^|\.)r2\.cloudflarestorage\.com$/i.test(String(host || ''));

const httpsRequest = https.request;
https.request = function labRequest(...args) {
  const cb = typeof args[args.length - 1] === 'function' ? args.pop() : undefined;
  const from = typeof args[0] === 'string' || args[0] instanceof URL ? new URL(args[0]) : null;
  const o = { ...(from ? { hostname: from.hostname, path: from.pathname + from.search } : {}), ...((from ? args[1] : args[0]) || {}) };
  const host = o.hostname || o.host;
  if (!isR2(host)) return httpsRequest.call(https, o, cb);
  // `<bucket>.<account>.r2…` (virtual-hosted) or `<account>.r2…/<bucket>` (path style): one address at the store.
  const labels = String(host).split('.');
  const bucket = labels.length > 4 ? `/${labels[0]}` : '';
  return http.request(
    { method: o.method, headers: { ...o.headers, host: STUB.host }, hostname: STUB.hostname, port: STUB.port, path: `/__r2${bucket}${String(o.path || '/').split('?')[0]}` },
    cb,
  );
};
https.get = (...args) => {
  const r = https.request(...args);
  r.end();
  return r;
};

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function labConnect(...args) {
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const o = first && typeof first === 'object' ? first : typeof first === 'number' ? { host: typeof args[1] === 'string' ? args[1] : 'localhost' } : {};
  if (!o.path && !LOCAL.has(String(o.host || ''))) {
    process.nextTick(() => this.destroy(new Error(`lab-only-network: refused ${o.host}`)));
    return this;
  }
  return connect.apply(this, args);
};
