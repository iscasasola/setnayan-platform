'use client';

/**
 * file-upload-lazy.tsx — the STAND-IN for the shared uploader (`file-upload.tsx`), for a screen that draws it only
 * after a tap or only off the Maker. Same name, same props; its code is its own chunk, loaded the first time it draws.
 *
 * ⚡ WHY (headroom, 2026-12-08): the uploader is ~15KB gz with its own imports, and two Maker files put it in the Maker's first load
 * (`scripts/check-maker-js-budget.mjs`, 509KB, never raised), where it sat ~0.4KB under its ceiling:
 *   · Details › Hero (`maker-made-once.tsx`) — a server file, so Next shipped the uploader eagerly although the Maker
 *     hands that panel the Cover Scene's rows and never draws the form;
 *   · Love Story's Add a moment (`moment-sheet.tsx`) — drawn only inside the sheet, after a tap.
 * The Maker warms this door while the phone is idle (`maker-tools.tsx`, `warmDynamicExports`), so the sheet's first
 * open draws the real drop zone. A server-drawn uploader is rendered with its page and hydrates when its code lands.
 * A screen whose MAIN job is uploading keeps importing `file-upload.tsx` itself.
 */
import { lazy, Suspense } from 'react';
import type { FileUploadProps } from './file-upload';
import { SlotRows } from '@/app/dashboard/[eventId]/launch/_components/lazy-slot';

/** The uploader's code — exported so a screen can warm it while idle (`warmDynamicExports`, `maker-tools.tsx`). */
export const LazyFileUploadBody = lazy(() =>
  import(/* webpackChunkName: "file-upload" */ './file-upload').then((m) => ({ default: m.FileUpload })),
);

/**
 * 🛡 A FIELD THAT HAS NOT ARRIVED STILL POSTS ITS VALUE. Until the code lands, the slot carries the field's current
 * refs as the same hidden inputs the uploader writes (`name`, one per ref), so a form saved in that moment keeps them —
 * an edited Love Story moment saved before its uploader arrived would otherwise lose its photos (`media` absent = none).
 */
function FileUploadArriving({ name, currentValue, multiple }: Pick<FileUploadProps, 'name' | 'currentValue' | 'multiple'>) {
  const refs = (Array.isArray(currentValue) ? currentValue : [currentValue]).filter(
    (v): v is string => typeof v === 'string' && v.length > 0,
  );
  return (
    <>
      {name ? (multiple ? refs : refs.slice(0, 1)).map((v) => <input key={v} type="hidden" name={name} value={v} />) : null}
      <SlotRows />
    </>
  );
}

export function FileUpload(props: FileUploadProps) {
  return (
    <Suspense fallback={<FileUploadArriving name={props.name} currentValue={props.currentValue} multiple={props.multiple} />}>
      <LazyFileUploadBody {...props} />
    </Suspense>
  );
}
