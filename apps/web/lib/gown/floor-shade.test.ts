/** 👗 gown/floor-shade — the shade lies away from the key light, as long as the light's slope says, under a wide hem. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gownFloorShadeLay } from './floor-shade';
import { GOWN_SCENES } from './scenes';

const away = (yaw: number) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

test('studio: the key is upper left and in front, so her shade falls to the right and behind her', () => {
  const L = gownFloorShadeLay({ keyP: GOWN_SCENES.studio.keyP, h: 1.7, hemReach: 0.45 }), d = away(L.cast.yaw);
  assert.ok(d.x > 0.5 && d.z < -0.7, `shade runs right and back (${d.x.toFixed(2)}, ${d.z.toFixed(2)})`);
  // Key at (−2.7, 4.6, 3.6): 4.5 across for 4.6 up, so the head's shade lands about her height away.
  assert.ok(Math.abs(L.cast.len - 0.45 - (1.7 * 4.5) / 4.6) < 1e-9);
  assert.ok(L.contact > 2 * 0.45, 'the contact patch reaches past the hem');
});

test('a low sun throws a long shade, capped; a wider hem widens the shade and the patch', () => {
  const sun = gownFloorShadeLay({ keyP: GOWN_SCENES.sunset.keyP, h: 1.7, hemReach: 0.4 });
  assert.ok(sun.cast.len <= 1.6 * 1.7 + 0.4 + 1e-9, 'capped at 1.6 × her height');
  const slim = gownFloorShadeLay({ keyP: GOWN_SCENES.studio.keyP, h: 1.7, hemReach: 0.25 }), ball = gownFloorShadeLay({ keyP: GOWN_SCENES.studio.keyP, h: 1.7, hemReach: 0.7 });
  assert.ok(ball.cast.width > slim.cast.width && ball.contact > slim.contact);
  for (const s of Object.values(GOWN_SCENES)) assert.ok(s.shade > 0 && s.shade <= 0.2, `${s.id}: a soft shade (${s.shade})`);
});

test('the floor fades into the wall: Studio\'s own floor, other scenes their backdrop lifted toward white', async () => {
  const { gownFloorTone, GOWN_FLOOR_SHADE } = await import('./scenes');
  assert.equal(gownFloorTone('studio'), GOWN_FLOOR_SHADE.studioFloor);
  for (const s of Object.values(GOWN_SCENES)) if (s.id !== 'studio') {
    const lum = (h: number) => ((h >> 16) & 255) + ((h >> 8) & 255) + (h & 255);
    assert.ok(lum(gownFloorTone(s.id)) > lum(parseInt(s.bg.slice(1), 16)), `${s.id}: the floor is lighter than its wall`);
  }
});
