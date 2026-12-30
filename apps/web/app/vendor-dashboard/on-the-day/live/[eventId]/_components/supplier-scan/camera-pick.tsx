'use client';

/** 📷 CHOOSE CAMERA, the pieces (owner 30 Dec 2026, "Approve the drawing"): the button by the ⓘ, the line when the
 *  chosen camera went away, and the four steps in the ⓘ. The scanner's own dropdown and strip, never a second set. */
import { Camera, ChevronDown, TriangleAlert } from 'lucide-react';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { PickSheetContext } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu-place';
import type { CameraChoice } from './use-camera-choice';
import { serviceSheet } from './scan-sheet';

export function CameraPick({ choice }: { choice: CameraChoice }) {
  if (choice.cameras.length === 0) return null;
  const now = choice.cameras.find((c) => c.id === choice.current);
  return (
    <PickSheetContext.Provider value={serviceSheet}>
      <PickMenu
        label="Camera"
        value={choice.current}
        options={choice.cameras.map((c) => ({ key: c.id, label: c.label }))}
        onPick={choice.pick}
        dataAttr="data-supplier-scan-camera-pick"
        className="pc-chal pc-campick"
        menuMinWidth={240}
        trigger={
          <i>
            <Camera aria-hidden strokeWidth={2} />
            <span className="pc-lbl">
              <b>{now?.label ?? 'Camera'}</b>
            </span>
            <span className="pc-dd" aria-hidden>
              <ChevronDown strokeWidth={2.4} />
            </span>
          </i>
        }
      />
    </PickSheetContext.Provider>
  );
}

export function CameraGone({ choice }: { choice: CameraChoice }) {
  if (!choice.gone) return null;
  return (
    <div className="pc-plug" data-tone="warn" role="status" data-supplier-scan-camera-gone="">
      <TriangleAlert aria-hidden strokeWidth={2} />
      <p>
        <b>{choice.gone.title}</b>
        <span>{choice.gone.line}</span>
      </p>
    </div>
  );
}

export function IphoneAsCamera({ choice }: { choice: CameraChoice }) {
  if (!choice.mac) return null;
  return (
    <section data-supplier-scan-iphone-camera="">
      <h4 className="mb-2 mt-4 text-sn-lg font-bold text-ink">Use your iPhone as the camera</h4>
      <ol className="list-decimal space-y-2 pl-5 text-sn-base leading-relaxed text-ink-soft">
        <li>Sign in to the same Apple account on both.</li>
        <li>Turn on Wi-Fi and Bluetooth on both.</li>
        <li>Lock the iPhone and stand it near the Mac, back camera facing the guests.</li>
        <li>Pick your iPhone at the top. It shows under the phone’s own name.</li>
      </ol>
    </section>
  );
}
