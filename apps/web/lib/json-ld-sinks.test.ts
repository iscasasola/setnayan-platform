/**
 * json-ld-sinks.test.ts — every structured-data script in the app goes through the one escaping helper.
 *
 *   1 · `jsonLdText` escapes the characters that can end or confuse a script tag, and parses back unchanged
 *   2 · the shop page's structured data, holding a tagline with a closing script tag, renders escaped
 *   3 · no `application/ld+json` script anywhere under app/, components/ or lib/ is fed by a raw JSON.stringify
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { jsonLdText } from './json-ld';
import { stripComments } from './strip-comments';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('1 · jsonLdText escapes < > & U+2028 U+2029 and round-trips', () => {
  const data = {
    name: '</script><script>alert(1)</script>',
    amp: 'A & B <!-- x -->',
    lines: 'one\u2028two\u2029three',
  };
  const text = jsonLdText(data);
  assert.doesNotMatch(text, /[<>&\u2028\u2029]/);
  assert.deepEqual(JSON.parse(text), data);
  assert.equal(jsonLdText(undefined), 'null');
});

test('2 · shop structured data with a closing-script tagline renders escaped', () => {
  // Shaped like the `vendorJsonLd` the shop page builds from supplier text.
  const vendorJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: 'Shop',
    description: 'Best photos</script><script>alert(document.cookie)</script>',
    address: { '@type': 'PostalAddress', addressLocality: 'Cebu</script><img src=x onerror=alert(1)>' },
    makesOffer: [{ '@type': 'Offer', name: 'Gold </SCRIPT >', description: '<!--' }],
  };
  const html = renderToStaticMarkup(
    React.createElement('script', {
      type: 'application/ld+json',
      dangerouslySetInnerHTML: { __html: jsonLdText(vendorJsonLd) },
    }),
  );
  // Exactly one closing tag: the element's own.
  assert.equal(html.toLowerCase().split('</script').length - 1, 1);
  assert.ok(html.endsWith('</script>'));
  const body = html.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
  assert.deepEqual(JSON.parse(body), vendorJsonLd);

  const page = stripComments(readFileSync(join(WEB, 'app/v/[slug]/page.tsx'), 'utf8'));
  assert.match(page, /__html:\s*jsonLdText\(vendorJsonLd\)/);
  assert.match(page, /__html:\s*jsonLdText\(breadcrumbJsonLd\)/);
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

test('3 · every ld+json script body goes through jsonLdText, never a raw JSON.stringify', () => {
  const files = ['app', 'components', 'lib'].flatMap((d) => walk(join(WEB, d)));
  const offenders: string[] = [];
  let sinks = 0;
  for (const file of files) {
    const src = stripComments(readFileSync(file, 'utf8'));
    let at = src.indexOf('ld+json');
    while (at !== -1) {
      // The script tag's body: the next __html within this element.
      const tail = src.slice(at, at + 600);
      const end = tail.search(/\/>|<\/script>/);
      const el = end === -1 ? tail : tail.slice(0, end);
      const m = el.match(/__html\s*:\s*([A-Za-z_$][\w$.]*)\s*\(/);
      if (m) {
        sinks += 1;
        if (m[1] !== 'jsonLdText') offenders.push(`${relative(WEB, file)}: __html: ${m[1]}(…)`);
      } else if (/__html\s*:/.test(el)) {
        sinks += 1;
        offenders.push(`${relative(WEB, file)}: __html is not a jsonLdText(…) call`);
      }
      at = src.indexOf('ld+json', at + 7);
    }
  }
  assert.ok(sinks >= 30, `expected to find the app's ld+json scripts, found ${sinks}`);
  assert.deepEqual(offenders, [], `ld+json scripts must render through jsonLdText (lib/json-ld.ts):\n${offenders.join('\n')}`);
});
