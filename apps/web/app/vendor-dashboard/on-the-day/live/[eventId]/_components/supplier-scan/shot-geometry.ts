import { cinePicture, poseCrop, type Box } from '@/lib/booth-frames/frames';

type Size = { w: number; h: number };

/** Room the pose screen keeps around the guide: the page gutter, the picture's top, the shutter row and the pose dots. */
const GUTTER = 16;
const TOP = 16;
const LOW = 188;

/**
 * 📐 WHAT THE FRAME KEEPS, ON THE SCREEN — the biggest opening of `aspect` (w ÷ h) that fits the viewfinder above the
 * shutter, centred left to right. The corners are drawn here, and exactly this part of the picture is kept.
 */
export function poseGuide(vf: Size, aspect: number): Box {
  const maxW = Math.max(1, vf.w - GUTTER * 2);
  const maxH = Math.max(1, vf.h - TOP - LOW);
  const w = Math.min(maxW, maxH * aspect);
  const h = w / aspect;
  return { x: (vf.w - w) / 2, y: TOP + Math.max(0, (maxH - h) * 0.3), w, h };
}

/** A box on the viewfinder → the same box in the camera's own pixels (the video fills the viewfinder, `object-cover`). */
export function toVideo(box: Box, vf: Size, video: Size): Box {
  const scale = Math.max(vf.w / video.w, vf.h / video.h);
  const left = (video.w * scale - vf.w) / 2;
  const top = (video.h * scale - vf.h) / 2;
  const x = Math.max(0, (box.x + left) / scale);
  const y = Math.max(0, (box.y + top) / scale);
  return { x, y, w: Math.min(video.w - x, box.w / scale), h: Math.min(video.h - y, box.h / scale) };
}

/** No guide (Roaming): the part of what is ON SCREEN that fills the frame's opening. */
export function roamingKeep(vf: Size, aspect: number): Box {
  return poseCrop(vf.w, vf.h, aspect);
}

/** The part of a developed photo to print: what was kept, never Cine's black bars. */
export function printablePart(keep: Box, photo: Size, cine: boolean): Box {
  if (!cine) return keep;
  const pic = cinePicture(photo.w, photo.h);
  const y = Math.max(keep.y, pic.y);
  const h = Math.min(keep.y + keep.h, pic.y + pic.h) - y;
  return h > 0 ? { x: keep.x, y, w: keep.w, h } : pic;
}
