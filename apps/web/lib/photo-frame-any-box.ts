import { frameRect, framingFromRef } from './photo-frame-display';
import { FRAME_ASPECT, type FrameShape } from './photo-frame-shape';

/**
 * A framed photo in a box whose shape changes with the screen (the shop page's hero: upright on a phone, wide on a
 * computer). `framedImageStyle` needs the box's shape up front, and a box of another shape stretches the photo. This is
 * the same rule (`deriveRect`: keep the frame and widen) written in the box's own units, so the browser works it out at
 * every width. The box must be a size container.
 *
 * One difference, where the box shows only a part of the frame: `deriveRect` keeps the frame's lower right, the photo
 * mark's side. Behind a cover's shade and the card below it the mark can't be read anyway, and what the cover shows is
 * mostly people: so sideways the MIDDLE of the frame stays, and up and down its TOP, where the faces are.
 */
export function framedImageStyleInAnyBox(ref: string | null | undefined, shape: FrameShape) {
  const f = framingFromRef(ref);
  if (!f) return null;
  const { width: iw, height: ih } = f;
  const fr = frameRect(iw, ih, FRAME_ASPECT[shape], f);
  const n = (v: number) => String(Math.round(v * 1e5) / 1e5);
  // The whole photo's drawn width: as small as keeps the frame filling the box's short side, and never less than covers the box.
  const width = `max(min(100cqw * ${n(iw / fr.width)}, 100cqh * ${n(iw / fr.height)}), 100cqw, 100cqh * ${n(iw / ih)})`;
  const held = (box: string, size: string, at: string) => `clamp(${box} - ${size}, ${at}, 0px)`;
  const middle = (box: string, size: string, whole: number, start: number, length: number) => `${box} / 2 - ${size} * ${n((start + length / 2) / whole)}`;
  return {
    position: 'absolute' as const,
    ['--ph-w' as string]: width,
    ['--ph-h' as string]: `calc(var(--ph-w) * ${n(ih / iw)})`,
    left: held('100cqw', 'var(--ph-w)', middle('100cqw', 'var(--ph-w)', iw, fr.left, fr.width)),
    top: held('100cqh', 'var(--ph-h)', `max(${middle('100cqh', 'var(--ph-h)', ih, fr.top, fr.height)}, -1 * var(--ph-h) * ${n(fr.top / ih)})`),
    right: 'auto',
    bottom: 'auto',
    width: 'var(--ph-w)',
    height: 'var(--ph-h)',
    maxWidth: 'none' as const,
  };
}
