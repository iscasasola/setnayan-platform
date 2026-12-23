/**
 * 📸 A SCENE THAT LEAVES LIVE MUST ARRIVE ON THE CAMERA. The day template took Photo moments off the Live page
 * (`DAY_SCENES_OFF_LIVE`) because it "is the Camera's", and for two weeks no camera drew it: hosts wrote "phones down for
 * the vows" and no guest could read it on the day. This holds both ends, and when the camera stays quiet.
 */
import test, { before, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path, { join } from 'node:path';
import { DAY_SCENES_OFF_LIVE } from './day-moment';
import { stripComments } from './strip-comments';

/* `server-only` shim — same as lib/a-closed-day-takes-no-ask-and-no-yes.test.ts. */
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const SERVER_ONLY_STUB = path.join(process.cwd(), '__server_only_stub_camera_photo_moments__.js');
{
  const stub = new CjsModule(SERVER_ONLY_STUB);
  stub.filename = SERVER_ONLY_STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[SERVER_ONLY_STUB] = stub;
  const originalResolve = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return SERVER_ONLY_STUB;
    return originalResolve.call(this, request, ...rest);
  };
}
let cameraPhotoMoments: typeof import('./camera-photo-moments.server').cameraPhotoMoments;
before(async () => {
  ({ cameraPhotoMoments } = await import('./camera-photo-moments.server'));
});

const E = '00000000-0000-4000-8000-0000000000e1';
const CONFIG = { intro_copy: 'Hello', moments: [{ time_label: 'After dinner', title: 'The toasts', note: '', mode: 'camera_ok' }] };
const EVENT = {
  photo_moments_config: CONFIG as unknown, website_open_browse: false, event_date: '2026-12-24', event_end_date: null, launch_mode: 'manual', manual_phase: 'event',
  std_invitation_launch_date: null, cleared_at: null, venue_latitude: null, venue_longitude: null,
};
const SCENE = {
  widget_id: 'w', event_id: E, widget_type: 'photo_moments', display_order: 9, is_visible: true, is_always_on: false, tier: 'free',
  config_json: {} as Record<string, unknown>, created_at: '', updated_at: '', mode: 'auto', audience: 'public',
};
type Answer = { data: unknown; error: unknown };
const db = (event: Answer, scene: Answer) =>
  ({
    from: (table: string) => {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => (table === 'events' ? event : scene) };
      return q;
    },
  }) as unknown as Parameters<typeof cameraPhotoMoments>[0];
const ask = (event: Partial<typeof EVENT> = {}, scene: Partial<typeof SCENE> = {}) =>
  cameraPhotoMoments(db({ data: { ...EVENT, ...event }, error: null }, { data: { ...SCENE, ...scene }, error: null }), E);

test('on the day, the hosts’ moments reach the camera', async () => {
  assert.deepEqual(await ask(), CONFIG);
});

test('no card: none set, another stage, or hidden by the hosts', async () => {
  assert.equal(await ask({ photo_moments_config: { intro_copy: 'Hello', moments: [] } }), null, 'none set');
  assert.equal(await ask({ manual_phase: 'rsvp' }), null, 'before the day');
  assert.equal(await ask({}, { config_json: { stage_show: { event: false } } }), null, 'hidden on The Day');
  assert.equal(await ask({}, { is_visible: false, mode: 'hidden' }), null, 'hidden for the whole event');
});

test('a failed read opens the camera without the card, and is logged', async () => {
  const log = mock.method(console, 'error', () => {});
  try {
    const down = { data: null, error: { message: 'down' } };
    assert.equal(await cameraPhotoMoments(db(down, { data: SCENE, error: null }), E), null);
    assert.equal(await cameraPhotoMoments(db({ data: EVENT, error: null }, down), E), null);
    assert.equal(log.mock.callCount(), 2);
  } finally {
    log.mock.restore();
  }
});

test('the scene that left Live is handed to every guest camera', () => {
  assert.ok(DAY_SCENES_OFF_LIVE.includes('photo_moments'));
  const read = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
  for (const page of ['app/papic/guest/page.tsx', 'app/papic/seat/[token]/page.tsx']) {
    assert.match(read(page), /cameraPhotoMoments\(admin,/, page);
    assert.match(read(page), /photoMoments=\{photoMoments\}/, page);
  }
  assert.match(read('app/papic/guest/_components/papic-guest-capture.tsx'), /<CameraPhotoMoments\s+config=\{photoMoments\}/);
});
