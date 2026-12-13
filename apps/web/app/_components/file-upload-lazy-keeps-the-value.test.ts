/**
 * 🛡 THE LAZY UPLOADER POSTS ITS VALUE BEFORE ITS CODE ARRIVES (`file-upload-lazy.tsx`, 2026-12-08).
 *
 * Love Story's Add/Edit a moment draws the uploader through its lazy door, and the moment's save reads
 * `formData.getAll('media')` — absent means NO photos (`lib/love-story-moment-intent.ts`). So while the uploader's
 * chunk is on its way, the slot must carry the field's current refs as the same hidden inputs the uploader writes, or
 * a Keep pressed in that moment would erase the moment's photos.
 *
 * Rendered on the server, the lazy body has not resolved: what is drawn IS the arriving state.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { FileUpload } from './file-upload-lazy';

(globalThis as unknown as { React: unknown }).React = React;

const base = { bucket: 'media' as const, pathPrefix: 'events/x/love-story', unsavedHint: 'press Keep this moment below' };
const hidden = (html: string, name: string) =>
  [...html.matchAll(/<input[^>]*>/g)]
    .map((m) => m[0])
    .filter((t) => /type="hidden"/.test(t) && t.includes(`name="${name}"`))
    .map((t) => /value="([^"]*)"/.exec(t)?.[1]);

test('a multiple uploader posts every current ref while its code arrives', () => {
  const html = renderToString(React.createElement(FileUpload, { ...base, name: 'media', multiple: true, currentValue: ['r2://a.jpg', 'r2://b.jpg', ''] }));
  assert.deepEqual(hidden(html, 'media'), ['r2://a.jpg', 'r2://b.jpg']);
  assert.match(html, /data-lazy-slot="rows"/, 'the arriving state is the house slot, not a blank');
});

test('a single uploader posts only its one ref, and an empty one posts nothing', () => {
  const one = renderToString(React.createElement(FileUpload, { ...base, name: 'hero_image_url', currentValue: 'r2://hero.jpg' }));
  assert.deepEqual(hidden(one, 'hero_image_url'), ['r2://hero.jpg']);
  const none = renderToString(React.createElement(FileUpload, { ...base, name: 'media', multiple: true, currentValue: null }));
  assert.deepEqual(hidden(none, 'media'), []);
});
