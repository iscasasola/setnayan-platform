import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOGO_PRINT_PX,
  logoFileBackground,
  logoFileInkHex,
  logoFileInkOffered,
  logoFileMark,
  logoFileName,
  logoFileSvg,
} from './logo-files';

/* A studio-shaped mark: a transformed group, a motion attribute, one part with its own colour, one with none. */
const MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" data-logo="layers">' +
  '<g transform="translate(100 100)" data-in="draw"><path d="M0 0 L200 0 L200 400 Z" fill="#1E2229"/></g>' +
  '<path d="M500 500 L700 500 L700 700 Z"/></svg>';

test('the file is a still: motion attributes and transforms are gone, every part is a plain path', () => {
  const flat = logoFileMark(MARK);
  assert.ok(flat);
  const svg = logoFileSvg(flat, { ink: null, fallbackInk: '#5c0700', background: null });
  assert.doesNotMatch(svg, /data-in|transform=|<g\b/);
  assert.match(svg, new RegExp(`width="${LOGO_PRINT_PX}" height="${LOGO_PRINT_PX}"`));
});

test('own colours keep each part; a part with no colour takes the hero ink, never an invented one', () => {
  const svg = logoFileSvg(logoFileMark(MARK)!, { ink: null, fallbackInk: '#5c0700', background: null });
  assert.match(svg, /fill="#1e2229"/);
  assert.match(svg, /fill="#5c0700"/);
});

test('a single-colour choice paints every part', () => {
  const svg = logoFileSvg(logoFileMark(MARK)!, { ink: '#000000', fallbackInk: '#5c0700', background: null });
  const fills = [...svg.matchAll(/<path[^>]*fill="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(new Set(fills), new Set(['#000000']));
});

test('on white draws a ground under the ink; the plain PNG and the SVG stay clear', () => {
  assert.equal(logoFileBackground('png-white'), '#ffffff');
  assert.equal(logoFileBackground('png'), null);
  assert.equal(logoFileBackground('svg'), null);
  const svg = logoFileSvg(logoFileMark(MARK)!, { ink: null, fallbackInk: '#000', background: '#ffffff' });
  assert.match(svg, /^<svg[^>]*><rect [^>]*fill="#ffffff"\/>/);
});

test('the event colour is offered only when the event has a valid one', () => {
  assert.equal(logoFileInkHex('event', '#C97B4B'), '#c97b4b');
  assert.equal(logoFileInkHex('event', null), null);
  assert.equal(logoFileInkOffered('event', 'not-a-colour'), false);
  assert.equal(logoFileInkOffered('black', null), true);
  assert.equal(logoFileInkHex('own', '#C97B4B'), null);
});

test('files are named after the event', () => {
  assert.equal(logoFileName('cale-ice', 'png', 'own'), 'cale-ice-logo-3000.png');
  assert.equal(logoFileName('cale-ice', 'png-white', 'black'), 'cale-ice-logo-3000-white-bg-black.png');
  assert.equal(logoFileName('cale-ice', 'svg', 'event'), 'cale-ice-logo-event-colour.svg');
  assert.equal(logoFileName(null, 'svg', 'own'), 'event-logo.svg');
  assert.equal(logoFileName('../Weird Slug!', 'png', 'own'), 'weird-slug-logo-3000.png');
});

test('a mark the flattener cannot draw is refused, never half drawn', () => {
  assert.equal(logoFileMark('<svg xmlns="http://www.w3.org/2000/svg"><text>IC</text></svg>'), null);
  assert.equal(logoFileMark(null), null);
});
