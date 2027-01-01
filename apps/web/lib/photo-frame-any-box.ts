import { frameRect, framingFromRef } from './photo-frame-display';
import { FRAME_ASPECT, type FrameShape } from './photo-frame-shape';

/**
 * A framed photo in a box whose shape changes with the screen (the shop page's hero: upright on a phone, wide on a
 * computer). `framedImageStyle` needs the box's shape up front, and a box of another shape stretches the photo. This is
 * the same rule (`deriveRect`: keep the frame and widen) written in the box's own units, so the browser works it out at
 * every width. The box must be a size container.
 *
 * One difference, where the photo runs out: an upright photo in a wide box shows only a band of its frame, and this keeps
 * the TOP of the frame. A cover's subject is mostly a face, and a face stands high. Sideways it keeps the right edge, as
 * `deriveRect` does.
 */
export function framedImageStyleInAnyBox(ref: string | null | undefined, shape: FrameShape) {
  const f = framingFromRef(ref);
  if (!f) return null;
  const { width: iw, height: ih } = f;
  const fr = frameRect(iw, ih, FRAME_ASPECT[shape], f);
  const n = (v: number) => String(Math.round(v * 1e5) / 1e5);
  // The whole photo's drawn width: as small as keeps the frame filling the box's short side, and never less than covers the box.
  const width = `max(min(100cqw * ${n(iw / fr.width)}, 100cqh * ${n(iw / fr.height)}), 100cqw, 100cqh * ${n(iw / ih)})`;
  const along = (box: '100cqw' | '100cqh', size: string, whole: number, start: number, length: number, keep: 'end' | 'start') => {
    const centred = `${box} / 2 - ${size} * ${n((start + length / 2) / whole)}`;
    const edge = keep === 'end' ? `${box} - ${size} * ${n((start + length) / whole)}` : `-1 * ${size} * ${n(start / whole)}`;
    // The frame fits: centred. It doesn't: the kept edge stands at the box's own edge.
    return `clamp(${box} - ${size}, ${keep === 'end' ? 'min' : 'max'}(${centred}, ${edge}), 0px)`;
  };
  return {
    position: 'absolute' as const,
    ['--ph-w' as string]: width,
    ['--ph-h' as string]: `calc(var(--ph-w) * ${n(ih / iw)})`,
    left: along('100cqw', 'var(--ph-w)', iw, fr.left, fr.width, 'end'),
    top: along('100cqh', 'var(--ph-h)', ih, fr.top, fr.height, 'start'),
    right: 'auto',
    bottom: 'auto',
    width: 'var(--ph-w)',
    height: 'var(--ph-h)',
    maxWidth: 'none' as const,
  };
}
