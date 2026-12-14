// "Save to phone" — get a Papic photo/video onto the guest's or couple's device.
//
// On mobile the clean path is the Web Share API with a file: navigator.share
// opens the native share sheet, where the user taps "Save to Photos" (iOS) /
// "Save image" (Android) → it lands in the camera roll. Browsers can't write to
// the gallery silently (a security boundary), so the share sheet is as close to
// "1-tap save" as the web allows. Where file-sharing isn't supported (older
// browsers, most desktop), we fall back to a plain download (lands in Files /
// Downloads). Feature-detected per-file via navigator.canShare({ files }).

import { storeZip, ZipTooLargeError } from './store-zip';
import { saveInDesktopApp, savesThroughDesktopApp } from './desktop-save';

/** True when the browser can share an actual file (→ native "Save to Photos"). */
export function canShareFiles(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  );
}

export type SaveResult = 'shared' | 'downloaded' | 'failed';

/**
 * Fetch a (presigned) image/clip URL and hand it to the OS to save. Prefers the
 * native share sheet ("Save to Photos"); falls back to a download. Best-effort —
 * returns 'failed' rather than throwing. A user cancelling the share sheet counts
 * as success (they saw the option), not a failure.
 */
export async function saveImageToDevice(url: string, filename: string): Promise<SaveResult> {
  try {
    const res = await fetch(url);
    if (!res.ok) return 'failed';
    const blob = await res.blob();
    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });

    if (canShareFiles() && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (e) {
        // User dismissed the share sheet — not a failure; don't double-prompt.
        if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
        // Anything else → fall through to the download fallback.
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/**
 * 📸 SAVE ALL — a guest's own photos, together (owner 2026-11-13, "SIX CALLS SETTLED" (4)). The viewer's own Save
 * (`saveImageToDevice`), for many: every photo fetched as it is served (the full-size picture the viewer shows), then
 * ONE share sheet with all of them where the phone can share files ("Save N Images"), else one download each. A photo
 * that could not be fetched is skipped and counted, never pretended. Never throws.
 */
export async function saveImagesToDevice(
  urls: readonly string[],
  baseName: string,
): Promise<{ result: SaveResult; saved: number; missed: number }> {
  const files: File[] = [];
  let missed = 0;
  for (const [i, url] of urls.entries()) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        missed += 1;
        continue;
      }
      const blob = await res.blob();
      const type = blob.type || 'image/jpeg';
      const ext = type.includes('avif') ? 'avif' : type.includes('webp') ? 'webp' : extForType(type);
      files.push(new File([blob], `${baseName}-${i + 1}.${ext}`, { type }));
    } catch {
      missed += 1;
    }
  }
  if (files.length === 0) return { result: 'failed', saved: 0, missed };
  if (canShareFiles() && navigator.canShare({ files })) {
    try {
      await navigator.share({ files });
      return { result: 'shared', saved: files.length, missed };
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return { result: 'shared', saved: files.length, missed };
      // else fall through to the downloads
    }
  }
  for (const file of files) downloadFile(file);
  return { result: 'downloaded', saved: files.length, missed };
}

/** The house download: a File made or fetched in the page, handed to the browser under its own name. */
export function downloadFile(file: File): void {
  const objectUrl = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

/**
 * 📲 SAVE TO PHOTOS, MANY FILES (owner 14 Dec 2026, the guest camera's My shots). The files already in hand go to the
 * phone's share sheet in ONE call — so it runs inside the tap — where the phone can share them (`canShare({ files })`:
 * "Save N Images" puts them in the camera roll); where it cannot (a computer, an old browser) each file is downloaded.
 * `dismissed`: the guest closed the sheet (silent, never a failure). `expired`: the phone refused because the tap ran
 * out (`NotAllowedError`) — the caller keeps the files and asks for one more tap. Any other refusal is `failed`, never
 * a download pretended on a phone (a dozen downloads there open a dozen tabs). Never throws.
 */
export type ShareManyResult = 'shared' | 'dismissed' | 'expired' | 'downloaded' | 'failed';

export async function shareFilesOrDownload(files: readonly File[]): Promise<ShareManyResult> {
  if (files.length === 0) return 'failed';
  try {
    if (canShareFiles() && navigator.canShare({ files: [...files] })) {
      try {
        await navigator.share({ files: [...files] });
        return 'shared';
      } catch (e) {
        const name = e instanceof Error || e instanceof DOMException ? (e as { name?: string }).name : '';
        if (name === 'AbortError') return 'dismissed';
        if (name === 'NotAllowedError') return 'expired';
        return 'failed';
      }
    }
    for (const file of files) downloadFile(file);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** What a `saveFileToDevice` call ended as — `expired` is iOS refusing a share whose tap ran out while the file was
 *  being made (`NotAllowedError`): the caller keeps the File and asks for one more tap. */
export type SaveFileResult = 'shared' | 'dismissed' | 'downloaded' | 'expired' | 'failed';

/**
 * 🐞 Owner 2026-10-27 (iPhone app): a download *"opened the file with no close button and it did not download"*.
 * Hand a File made IN THE PAGE (a PDF drawn in the browser, a text script, a rendered reel) to the device, with the
 * file name exactly as given — the phone's SHARE SHEET on a touch device that can share it (Save to Files / Save
 * Video / open in another app; the app's web view has no Downloads folder, so a blob `<a download>` there saves
 * nothing), a plain download on a computer. Same choice as `usePrintSave` (print-save-button.tsx). Never throws.
 * In the desktop app the file goes through the app's own `save_download` (lib/desktop-save.ts): its web view saves
 * nothing from a blob `<a download>`, so `downloaded` there is only said once Rust has written the file.
 */
export async function saveFileToDevice(file: File): Promise<SaveFileResult> {
  try {
    if (savesThroughDesktopApp()) return (await saveInDesktopApp(file)).ok ? 'downloaded' : 'failed';
    const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (touch && canShareFiles() && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'dismissed';
        if (e instanceof DOMException && e.name === 'NotAllowedError') return 'expired';
        // else fall through to the download
      }
    }
    const objectUrl = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/**
 * Save an already-in-hand Blob (e.g. a client-rendered reel) to the device.
 * Like saveMediaToDevice but skips the network fetch — the blob is local. The
 * filename's extension is derived from the blob's type. Best-effort; never
 * throws. A dismissed share sheet counts as 'shared' (the user saw the option).
 */
export async function shareBlobToDevice(
  blob: Blob,
  baseName: string,
): Promise<SaveResult> {
  try {
    const filename = `${baseName}.${extForType(blob.type)}`;
    const file = new File([blob], filename, {
      type: blob.type || 'application/octet-stream',
    });

    if (canShareFiles() && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
        // else fall through to download
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/** File extension for a fetched media blob, so a saved file is labelled right
 *  (a Papic clip is webm on Chrome/Firefox, mp4 on Safari — the container the
 *  recorder picked, not a fixed guess). */
function extForType(type: string): string {
  if (type.includes('webm')) return 'webm';
  if (type.includes('quicktime')) return 'mov';
  if (type.includes('mp4')) return 'mp4';
  if (type.includes('png')) return 'png';
  if (type.includes('jpeg') || type.includes('jpg')) return 'jpg';
  return 'mp4'; // clips default — the only caller saves video
}

/**
 * Save a media URL (e.g. a presigned R2 video) to the device. Like
 * saveImageToDevice, but derives the file extension from the fetched blob's
 * content type — and crucially fetches→blob→object-URL so the download works for
 * a CROSS-ORIGIN presigned URL (a bare `<a download href={r2Url}>` is ignored by
 * browsers cross-origin and just opens the file). `baseName` excludes the
 * extension. Best-effort; never throws.
 */
export async function saveMediaToDevice(url: string, baseName: string): Promise<SaveResult> {
  try {
    const res = await fetch(url);
    if (!res.ok) return 'failed';
    const blob = await res.blob();
    const filename = `${baseName}.${extForType(blob.type)}`;
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });

    if (canShareFiles() && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'shared';
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return 'shared';
        // else fall through to download
      }
    }

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}

/**
 * 📸 SAVE THE PICKED PHOTOS — long-press select's Save (owner 3 Dec 2026, answer 1: *"one share sheet with all files on
 * phone (Web Share with files, falling back to a zip); one zip on desktop"*). The files are the ORIGINALS the caller
 * names (`saveUrl` / `downloadUrl` through `shareSourceOf` — never a screen copy), fetched a few at a time. A file that
 * could not be fetched is skipped and counted, never pretended. Never throws.
 *
 * `expired`: the phone refused the share because the tap ran out while the files were fetched (`NotAllowedError`) —
 * the caller keeps `files` and asks for one more tap (`shareOrZipFiles` with them in hand).
 */
export type SaveManyResult = 'shared' | 'dismissed' | 'zipped' | 'expired' | 'too-large' | 'failed';

export async function fetchFilesForSave(
  sources: readonly { url: string; baseName: string }[],
  nameFor: (baseName: string, type: string) => string,
): Promise<{ files: File[]; missed: number }> {
  const files: (File | null)[] = new Array(sources.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < sources.length) {
      const i = next++;
      const s = sources[i]!;
      try {
        const res = await fetch(s.url);
        if (!res.ok) continue;
        const blob = await res.blob();
        const type = blob.type || 'image/jpeg';
        files[i] = new File([blob], nameFor(s.baseName, type), { type });
      } catch {
        /* counted below as missed */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, sources.length) }, worker));
  const got = files.filter((f): f is File => f !== null);
  return { files: got, missed: sources.length - got.length };
}

/** The share sheet with every file on a touch device that can take them; else (and on a computer) ONE zip. */
export async function shareOrZipFiles(files: readonly File[], zipName: string): Promise<SaveManyResult> {
  if (files.length === 0) return 'failed';
  const touch = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  if (touch && canShareFiles() && navigator.canShare({ files: [...files] })) {
    try {
      await navigator.share({ files: [...files] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'dismissed';
      if (e instanceof DOMException && e.name === 'NotAllowedError') return 'expired';
      // else fall through to the zip
    }
  }
  try {
    let bytes: Uint8Array;
    try {
      bytes = storeZip(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), date: new Date(f.lastModified) }))));
    } catch (e) {
      if (e instanceof ZipTooLargeError) return 'too-large';
      throw e;
    }
    const zip = new File([bytes as BlobPart], zipName, { type: 'application/zip' });
    const objectUrl = URL.createObjectURL(zip);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = zip.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'zipped';
  } catch {
    return 'failed';
  }
}
