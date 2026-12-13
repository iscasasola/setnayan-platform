'use client';

/**
 * ⚙ CAMERA SETTINGS — the sheet behind the top bar's settings button (owner 2026-12-05, approved prototype
 * `papic_challenges_fun_2026-12-05_fable.html` v10, state "Settings"):
 *   · Grid — the rule-of-thirds lines, remembered on this device (it moved here from the viewfinder);
 *   · Flash — Auto · On · Off, drawn only where the camera can light (a rear camera that reports a torch; iPhone
 *     browsers report none, so there the row is not drawn — never a control that does nothing);
 *   · Featuring your shots — the guest's SAVED answer (asked once before the camera, owner 5 Dec 2026,
 *     `papic_share_permission_first_2026-12-05_fable.html` "Change it"), changed here. Not on a seat camera: a seat's
 *     shots are the event's own, and its record step takes no such consent.
 *
 * The house Sheet (opens at half on a phone); the switches are the one switch drawing; Flash is the house dropdown.
 */

import { useId } from 'react';
import { X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { FeaturingControls } from './share-ask';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';

export type FlashSetting = 'auto' | 'on' | 'off';
const FLASH_WORDS: Record<FlashSetting, string> = { auto: 'Auto', on: 'On', off: 'Off' };

export function CameraSettingsSheet({
  open,
  onClose,
  grid,
  onGrid,
  flash,
  onFlash,
  feature,
}: {
  open: boolean;
  onClose: () => void;
  grid: boolean;
  onGrid: () => void;
  /** Null where the camera cannot light: the row is not drawn. */
  flash: FlashSetting | null;
  onFlash: (f: FlashSetting) => void;
  /** The guest's saved answer to "Can the hosts feature your shots?" — null on a seat camera: not drawn. */
  feature: { hosts: string; share: boolean; unread: boolean; onSaved: (share: boolean) => void } | null;
}) {
  const titleId = useId();
  const gridId = useId();
  // The card's rows; on a guest camera "Featuring your shots" joins them as the last row (FeaturingControls).
  const settingsRows = (
    <>
      <div className="pc-srow">
        <span className="pc-l">
          <b id={gridId}>Grid</b>
        </span>
        <button type="button" role="switch" aria-checked={grid} aria-labelledby={gridId} className={SWITCH_BUTTON} onClick={onGrid}>
          <SwitchTrack on={grid} />
        </button>
      </div>
      {flash ? (
        <div className="pc-srow" data-camera-flash="">
          <span className="pc-l">
            <b>Flash</b>
          </span>
          <PickMenu
            label="Flash"
            value={flash}
            options={(Object.keys(FLASH_WORDS) as FlashSetting[]).map((k) => ({ key: k, label: FLASH_WORDS[k] }))}
            onPick={(k: string) => onFlash(k as FlashSetting)}
            buttonText={FLASH_WORDS[flash]}
            compact
          />
        </div>
      ) : null}
    </>
  );
  return (
    <Sheet
      open={open}
      onClose={onClose}
      labelledById={titleId}
      head={
        <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-1">
          <h2 id={titleId} className="font-serif text-sn-3xl font-medium leading-tight text-ink">
            Camera settings
          </h2>
          <button type="button" className="pc-close pc-board" aria-label="Close and go back to the camera" onClick={onClose}>
            <i>
              <X aria-hidden strokeWidth={2.4} />
            </i>
          </button>
        </div>
      }
      foot={
        <div className="pc-bfoot pc-board">
          <button type="button" className="pc-btn" data-tone="main" onClick={onClose}>
            Done
          </button>
        </div>
      }
    >
      <div className="pc-board pb-2" data-camera-settings="">
        {feature ? (
          <FeaturingControls
            hosts={feature.hosts}
            share={feature.share}
            unread={feature.unread}
            onSaved={feature.onSaved}
            rows={settingsRows}
          />
        ) : (
          <div className="pc-rows">{settingsRows}</div>
        )}
      </div>
    </Sheet>
  );
}
