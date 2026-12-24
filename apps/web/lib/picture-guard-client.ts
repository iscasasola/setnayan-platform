/**
 * "IS THIS REALLY A PICTURE?" — asked of a photo the moment it is picked, in the browser (`<FileUpload>` imports it
 * lazily). A renamed or damaged file says `image/jpeg` and holds no picture: it was uploaded, saved into the scene, and
 * every guest saw a broken picture (couple walk, 24 Dec 2026).
 *
 * Only the four kinds every browser opens are asked. HEIC and AVIF open on some devices only, so "this browser could not
 * open it" would refuse a good photo. FAIL-OPEN like every other `<FileUpload>` check: only a plain "cannot open it"
 * refuses; no answer in time lets the file through.
 */
const OPENS_EVERYWHERE = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']);
const ANSWER_WITHIN_MS = 8000;

/** Whether this file's type is one the check can answer for (pure). */
export const pictureCheckable = (type: string | null | undefined): boolean => OPENS_EVERYWHERE.has((type ?? '').toLowerCase());

export const notAPictureWords = (name: string): string => `${name} couldn’t be opened as a photo. Please choose another one.`;

export async function validateOpensAsPicture(file: File): Promise<string | null> {
  if (!pictureCheckable(file.type) || typeof Image === 'undefined') return null;
  const src = URL.createObjectURL(file);
  try {
    const opens = await new Promise<boolean>((resolve) => {
      const img = new Image();
      const wait = setTimeout(() => resolve(true), ANSWER_WITHIN_MS);
      const say = (ok: boolean) => {
        clearTimeout(wait);
        resolve(ok);
      };
      img.onload = () => say(true);
      img.onerror = () => say(false);
      img.src = src;
    });
    return opens ? null : notAPictureWords(file.name);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}
