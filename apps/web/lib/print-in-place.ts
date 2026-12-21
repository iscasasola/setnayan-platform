'use client';

/**
 * 🖨 PRINT A FILE IN PLACE — the house rule for every print (no new tab, no new page): a hidden frame on this page
 * prints the PDF on a computer; on a phone (`isTouchPrint`) the caller hands the file to the share sheet instead, which
 * holds Print. Moved out of the Gown Maker's pattern pages so the Shoe Maker's build sheet prints the same way.
 */
export const isTouchPrint = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

/** Prints the PDF from a hidden frame on this page: no new tab, no new page (the house rule for every print). */
export function printInPlace(file: File): boolean {
  try {
    const url = URL.createObjectURL(file);
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.setAttribute('aria-hidden', 'true');
    frame.src = url;
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      } catch {
        /* the save path below is the fallback the caller offers */
      }
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(url);
      }, 10 * 60_000);
    };
    document.body.appendChild(frame);
    return true;
  } catch {
    return false;
  }
}
