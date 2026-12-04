/**
 * IN-APP BROWSER BRIDGE NOISE (live, Dec 2026). Five Facebook ads land people on /start and /for-suppliers inside
 * Facebook's own browser. The Problems list showed two "page crashes" there:
 *   · PAGE_CRASH uncaught /start — "ReferenceError: Uncaught ReferenceError: WebViewJavascriptBridge is not defined"
 *   · PAGE_CRASH uncaught /for-suppliers — "Error: [name]: Error invoking postMessage: Java object is gone"
 *     ("[name]" was the name scrub eating "Uncaught Error").
 * Neither is ours: no code of ours names either bridge (checked below), so they are the in-app browser's injected
 * scripts. They are skipped ONLY when they also come from outside our bundle; the same words from our bundle stay.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

import {
  WEBVIEW_BRIDGE_ERRORS,
  crashMessage,
  fromOurBundle,
  isInAppBridgeNoise,
  scriptWhere,
} from './fault-observer';
import { scrubText } from './fault-normalize';

const INJECTED = { file: '', stack: null };
const OUR_BUNDLE = {
  file: 'https://setnayan.com/_next/static/chunks/app/start/page-abc123.js',
  stack: 'Error\n    at x (https://setnayan.com/_next/static/chunks/app/start/page-abc123.js:1:200)',
};

test('the exact bridge patterns are listed (a new one is added here on purpose, not by drift)', () => {
  assert.deepEqual(
    WEBVIEW_BRIDGE_ERRORS.map((re) => re.source),
    [
      'WebViewJavascriptBridge',
      'Java object is gone',
      'Error invoking postMessage',
      '_AutofillCallbackHandler',
      'WeixinJSBridge',
      'instantSearchSDKJSBridgeClearHighlight',
      "Can't find variable: gmo\\b",
    ],
  );
});

test('the two live crashes, thrown by an injected script, are not page crashes', () => {
  const start = crashMessage('ReferenceError', 'Uncaught ReferenceError: WebViewJavascriptBridge is not defined');
  const suppliers = crashMessage('Error', 'Uncaught Error: Error invoking postMessage: Java object is gone');
  assert.equal(start, 'ReferenceError: WebViewJavascriptBridge is not defined');
  assert.equal(suppliers, 'Error: Error invoking postMessage: Java object is gone');
  assert.ok(isInAppBridgeNoise(start, INJECTED));
  assert.ok(isInAppBridgeNoise(suppliers, INJECTED));
  // From the page URL itself (an inline injected script) is still not our bundle.
  assert.ok(isInAppBridgeNoise(suppliers, { file: 'https://setnayan.com/for-suppliers', stack: null }));
});

test('the same words from OUR bundle are still a crash (never swallow our own errors)', () => {
  const start = crashMessage('ReferenceError', 'Uncaught ReferenceError: WebViewJavascriptBridge is not defined');
  assert.equal(isInAppBridgeNoise(start, OUR_BUNDLE), false);
  assert.equal(isInAppBridgeNoise(start, { file: '', stack: OUR_BUNDLE.stack }), false, 'a /_next/ frame in the stack is ours');
  assert.equal(isInAppBridgeNoise('TypeError: x is undefined', INJECTED), false, 'an unlisted message is never skipped');
  assert.ok(fromOurBundle(OUR_BUNDLE) && !fromOurBundle(INJECTED));
});

test('the name scrub no longer turns "Uncaught Error" into [name]', () => {
  const out = scrubText(crashMessage('Error', 'Uncaught Error: Error invoking postMessage: Java object is gone'));
  assert.ok(!out.includes('[name]'), out);
});

test('a crash row says where its script lives', () => {
  assert.equal(scriptWhere('', 'https://setnayan.com'), 'none');
  assert.equal(scriptWhere('https://connect.example.net/x.js', 'https://setnayan.com'), 'other-site');
  assert.match(scriptWhere(OUR_BUNDLE.file, 'https://setnayan.com'), /^\/_next\//);
});

test('our code calls none of these bridges (so a bridge error can only be the in-app browser\'s)', () => {
  let hits = '';
  try {
    hits = execFileSync(
      'git',
      ['grep', '-n', '-E', 'WebViewJavascriptBridge|_AutofillCallbackHandler|WeixinJSBridge|instantSearchSDKJSBridge', '--', '.', ':!lib/telemetry/fault-observer.ts', ':!lib/telemetry/in-app-browser-bridge-noise.test.ts'],
      { encoding: 'utf8' },
    );
  } catch {
    hits = ''; // git grep exits 1 when nothing matches
  }
  assert.equal(hits.trim(), '', `our code now names an in-app bridge — its errors are ours, take it off the list:\n${hits}`);
});
