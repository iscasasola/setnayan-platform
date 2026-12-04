/**
 * lib/store-zip.test.ts — 🗜 the one zip a computer gets for Save (long-press select answer 1): every entry STORED byte
 * for byte (the original, never re-encoded), names in UTF-8 and never twice the same, and a file the format can read
 * back — the central directory pointing at each entry and the CRC matching.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, storeZip, uniqueNames } from './store-zip';

const enc = new TextEncoder();

test('crc32 is the zip CRC (the standard check value)', () => {
  assert.equal(crc32(enc.encode('123456789')), 0xcbf43926);
  assert.equal(crc32(new Uint8Array()), 0);
});

test('two entries never share a name', () => {
  assert.deepEqual(uniqueNames(['a.jpg', 'a.jpg', 'b.jpg', 'a.jpg', 'noext']), ['a.jpg', 'a (2).jpg', 'b.jpg', 'a (3).jpg', 'noext']);
});

/** Read a stored zip back by its central directory, the way an unzipper does. */
function readBack(zip: Uint8Array): { name: string; bytes: Uint8Array; flags: number; method: number }[] {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.byteLength - 22;
  assert.equal(v.getUint32(eocd, true), 0x06054b50, 'no end-of-central-directory record');
  const count = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = [];
  for (let i = 0; i < count; i++) {
    assert.equal(v.getUint32(at, true), 0x02014b50, 'a central entry is not where it should be');
    const flags = v.getUint16(at + 8, true);
    const method = v.getUint16(at + 10, true);
    const crc = v.getUint32(at + 16, true);
    const size = v.getUint32(at + 20, true);
    const nameLen = v.getUint16(at + 28, true);
    const local = v.getUint32(at + 42, true);
    const name = dec.decode(zip.subarray(at + 46, at + 46 + nameLen));
    assert.equal(v.getUint32(local, true), 0x04034b50, 'the local header is not where the directory says');
    const localName = v.getUint16(local + 26, true);
    const data = zip.subarray(local + 30 + localName, local + 30 + localName + size);
    assert.equal(crc32(data), crc, `${name}: the CRC does not match its bytes`);
    out.push({ name, bytes: data, flags, method });
    at += 46 + nameLen;
  }
  return out;
}

test('the zip reads back: every original, byte for byte, stored, UTF-8 names', () => {
  const a = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const b = enc.encode('second file — ñ');
  const zip = storeZip([
    { name: 'setnayan-photo-1.jpg', bytes: a },
    { name: 'Lumière ñ.jpg', bytes: b },
    { name: 'setnayan-photo-1.jpg', bytes: a },
  ]);
  const back = readBack(zip);
  assert.deepEqual(back.map((e) => e.name), ['setnayan-photo-1.jpg', 'Lumière ñ.jpg', 'setnayan-photo-1 (2).jpg']);
  assert.deepEqual([...back[0]!.bytes], [...a]);
  assert.deepEqual([...back[1]!.bytes], [...b]);
  for (const e of back) {
    assert.equal(e.method, 0, 'an entry was compressed — the original must be stored as it is');
    assert.equal(e.flags & 0x0800, 0x0800, 'the name is not flagged UTF-8');
  }
});
