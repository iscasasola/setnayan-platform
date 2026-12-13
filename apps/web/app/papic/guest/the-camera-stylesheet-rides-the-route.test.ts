/**
 * 🎨 THE CAMERA'S STYLESHEET RIDES THE ROUTE, NEVER THE COMPONENT (5 Dec 2026). The Event Hub's body draws the guest
 * camera, and the e2e suite server-renders that body with plain `tsx`, which cannot load a `.css` import — one import
 * in `papic-challenge-panel.tsx` broke every Event Hub render spec. So no component the camera pulls in imports CSS,
 * and every route that draws the `.pc-*` pieces imports `papic-challenges.css` itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..', '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const SHEET = "import '@/app/papic/guest/_components/papic-challenges.css';";

test('no camera component imports a stylesheet', () => {
  const dir = join(WEB, 'app/papic/guest/_components');
  for (const f of readdirSync(dir).filter((n) => /\.tsx?$/.test(n))) {
    assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /^import ['"][^'"]+\.css['"];/m, `${f} imports CSS`);
  }
});

test('every route that draws the camera or its tiles imports the sheet', () => {
  for (const route of [
    'app/papic/guest/page.tsx',
    'app/papic/seat/[token]/page.tsx',
    'app/[slug]/layout.tsx',
    'app/dashboard/[eventId]/memories/page.tsx',
    'app/dev/papic-camera-lab/page.lab.tsx',
    // 🎟 The supplier's claim scanner wears the camera's scanner, full screen (drawing supplier_scan_camera_2026-12-07).
    'app/vendor-dashboard/on-the-day/live/[eventId]/page.tsx',
    'app/dev/supplier-lab/page.lab.tsx',
  ]) {
    assert.ok(read(route).includes(SHEET), `${route} does not import papic-challenges.css`);
  }
});
