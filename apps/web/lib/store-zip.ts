/**
 * lib/store-zip.ts — 🗜 ONE ZIP OF THE PICKED PHOTOS, MADE IN THE BROWSER (owner 3 Dec 2026, long-press select answer 1:
 * "one share sheet with all files on phone … one zip on desktop"). Pure, so `store-zip.test.ts` reads back what it
 * writes.
 *
 * Photos and clips are already compressed, so every entry is STORED (method 0): no compressor is shipped and nothing is
 * re-encoded — the file inside is byte for byte the ORIGINAL the save route handed over. Names are UTF-8 (flag bit 11).
 * A plain zip holds at most 4 GB and 65,535 entries — the FORMAT's limits, not a number we chose; past them `storeZip`
 * throws, and the caller says so instead of handing over a broken file.
 */

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** The DOS time and date a zip entry carries. */
function dosStamp(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f),
  };
}

export type ZipEntry = { name: string; bytes: Uint8Array; date?: Date };

export class ZipTooLargeError extends Error {}

/** Two entries never share a name: a repeat becomes "name (2).jpg". */
export function uniqueNames(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    if (n === 1) return name;
    const dot = name.lastIndexOf('.');
    return dot > 0 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
  });
}

export function storeZip(entries: readonly ZipEntry[]): Uint8Array {
  if (entries.length > 0xffff) throw new ZipTooLargeError('more entries than one zip holds');
  const enc = new TextEncoder();
  const names = uniqueNames(entries.map((e) => e.name)).map((n) => enc.encode(n));
  let size = 22;
  entries.forEach((e, i) => (size += 30 + names[i]!.length + e.bytes.length + 46 + names[i]!.length));
  if (size > 0xffffffff) throw new ZipTooLargeError('larger than one zip holds');

  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  const u16 = (v: number) => {
    view.setUint16(at, v, true);
    at += 2;
  };
  const u32 = (v: number) => {
    view.setUint32(at, v >>> 0, true);
    at += 4;
  };
  const central: { name: Uint8Array; crc: number; len: number; offset: number; time: number; date: number }[] = [];

  entries.forEach((e, i) => {
    const name = names[i]!;
    const crc = crc32(e.bytes);
    const { time, date } = dosStamp(e.date ?? new Date());
    const offset = at;
    u32(0x04034b50);
    u16(20); // version needed
    u16(0x0800); // UTF-8 names
    u16(0); // stored
    u16(time);
    u16(date);
    u32(crc);
    u32(e.bytes.length);
    u32(e.bytes.length);
    u16(name.length);
    u16(0);
    out.set(name, at);
    at += name.length;
    out.set(e.bytes, at);
    at += e.bytes.length;
    central.push({ name, crc, len: e.bytes.length, offset, time, date });
  });

  const cdStart = at;
  for (const c of central) {
    u32(0x02014b50);
    u16(20); // made by
    u16(20); // needed
    u16(0x0800);
    u16(0);
    u16(c.time);
    u16(c.date);
    u32(c.crc);
    u32(c.len);
    u32(c.len);
    u16(c.name.length);
    u16(0); // extra
    u16(0); // comment
    u16(0); // disk
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(c.offset);
    out.set(c.name, at);
    at += c.name.length;
  }
  const cdSize = at - cdStart;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(central.length);
  u16(central.length);
  u32(cdSize);
  u32(cdStart);
  u16(0);
  return out;
}
